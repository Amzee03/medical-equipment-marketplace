<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    /**
     * Get user's orders.
     */
    public function index(Request $request)
    {
        $query = $request->user()->orders()->with(['orderItems.product']);

        if ($request->filled('order_type')) {
            $query->where('order_type', $request->order_type);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $orders = $query->latest()->paginate(15);
        return OrderResource::collection($orders);
    }

    /**
     * Get order details.
     */
    public function show(Request $request, $id)
    {
        $order = Order::with(['orderItems.product', 'orderItems.rentalItem.equipmentUnit', 'payment'])->findOrFail($id);
        
        if ($order->user_id !== $request->user()->id) {
            abort(403, 'Anda tidak memiliki akses ke pesanan ini.');
        }

        return new OrderResource($order);
    }

    /**
     * Cancel an order.
     */
    public function cancel(Request $request, $id, \App\Services\OrderCancellationService $cancellationService)
    {
        $request->validate([
            'cancellation_reason' => 'required|string',
        ]);

        $user = $request->user();
        $order = Order::findOrFail($id);

        if ($order->user_id !== $user->id) {
            abort(403, 'Anda tidak memiliki akses ke pesanan ini.');
        }

        try {
            DB::beginTransaction();

            $order = $cancellationService->cancelOrder(
                $order,
                $request->cancellation_reason,
                $user->id,
                false
            );

            DB::commit();

            return response()->json([
                'message' => 'Permintaan pembatalan berhasil diproses.',
                'data' => new OrderResource($order)
            ]);
        } catch (\App\Exceptions\OrderNotCancellableException $e) {
            DB::rollBack();
            return response()->json(['message' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            DB::rollBack();
            \Illuminate\Support\Facades\Log::error('Gagal membatalkan pesanan: ' . $e->getMessage(), [
                'order_id' => $id,
                'user_id' => $user->id,
                'exception' => $e,
            ]);
            return response()->json(['message' => 'Gagal membatalkan pesanan.'], 500);
        }
    }
}
