<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\RentalItem;
use App\Models\User;
use App\Services\OrderCancellationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class KtpReviewController extends Controller
{
    /**
     * List user dengan ktp_status = 'pending_review'.
     */
    public function pending(Request $request)
    {
        $users = User::where('ktp_status', 'pending_review')
            ->select('id', 'name', 'email', 'ktp_file_path', 'ktp_status', 'ktp_submitted_at')
            ->latest()
            ->paginate(20);

        return response()->json($users);
    }

    /**
     * Approve KTP user dan otomatis konfirmasi order awaiting_ktp_verification.
     */
    public function approve(Request $request, $userId)
    {
        $user = User::findOrFail($userId);

        if ($user->ktp_status !== 'pending_review') {
            return response()->json(['message' => 'Status KTP user tidak dalam antrian review.'], 422);
        }

        DB::transaction(function () use ($user, $request) {
            $user->ktp_status = 'approved';
            $user->ktp_reviewed_at = now();
            $user->ktp_reviewed_by = $request->user()->id;
            $user->save();

            // 1. Ubah rental_items milik user yang awaiting_ktp_verification menjadi 'confirmed' (hanya order yang tidak cancelled)
            RentalItem::whereHas('orderItem.order', function ($q) use ($user) {
                $q->where('user_id', $user->id)
                  ->where('status', '!=', 'cancelled');
            })->where('rental_status', 'awaiting_ktp_verification')
              ->update(['rental_status' => 'confirmed']);

            // 2. Sinkronkan orders.status: order yang awaiting_ktp_verification menjadi 'confirmed'
            Order::where('user_id', $user->id)
                ->where('status', 'awaiting_ktp_verification')
                ->update(['status' => 'confirmed']);
        });

        return response()->json([
            'message' => 'KTP berhasil disetujui. Order rental yang tertunda otomatis dikonfirmasi.',
        ]);
    }

    /**
     * Reject KTP user.
     */
    public function reject(Request $request, $userId, OrderCancellationService $cancellationService)
    {
        $request->validate([
            'rejection_reason' => 'required|string',
        ]);

        $user = User::findOrFail($userId);

        if ($user->ktp_status !== 'pending_review') {
            return response()->json(['message' => 'Status KTP user tidak dalam antrian review.'], 422);
        }

        DB::transaction(function () use ($user, $request, $cancellationService) {
            $user->ktp_status = 'rejected';
            $user->ktp_reviewed_at = now();
            $user->ktp_reviewed_by = $request->user()->id;
            $user->ktp_rejection_reason = $request->rejection_reason;
            $user->save();

            // Batalkan rental order user yang masih menunggu KTP, lepas unit, dan buat refund
            $ordersToCancel = Order::where('user_id', $user->id)
                ->where('order_type', 'rental')
                ->where(function ($query) {
                    $query->where('status', 'awaiting_ktp_verification')
                          ->orWhereHas('orderItems.rentalItem', function ($riQuery) {
                              $riQuery->where('rental_status', 'awaiting_ktp_verification');
                          });
                })
                ->whereNotIn('status', ['cancelled', 'completed', 'returned'])
                ->get();

            foreach ($ordersToCancel as $order) {
                $cancellationService->cancelOrder(
                    $order,
                    'KTP ditolak: ' . $request->rejection_reason,
                    $request->user()->id,
                    true
                );
            }
        });

        return response()->json(['message' => 'KTP ditolak. Order rental terkait dibatalkan dan refund diproses.']);
    }

    /**
     * Reset KTP status ke pending_review untuk re-verifikasi manual.
     */
    public function resetVerification(Request $request, $userId)
    {
        $user = User::findOrFail($userId);

        $user->ktp_status = 'pending_review';
        $user->ktp_rejection_reason = null;
        $user->ktp_reviewed_at = null;
        $user->ktp_reviewed_by = null;
        $user->save();

        return response()->json(['message' => 'Status KTP direset ke pending_review.']);
    }
}
