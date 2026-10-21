<?php

namespace App\Services;

use App\Exceptions\OrderNotCancellableException;
use App\Models\Order;
use App\Models\Refund;
use Exception;

class OrderCancellationService
{
    /**
     * Membatalkan order secara langsung (jika status memenuhi syarat: pending_payment, paid, awaiting_ktp_verification, confirmed).
     * Jika createRefund = true dan order memiliki total biaya, buat record refund.
     *
     * @param Order $order
     * @param string $reason
     * @param int|null $cancelledByUserId
     * @param bool $createRefund
     * @return Order
     * @throws OrderNotCancellableException|Exception
     */
    public function cancelOrder(Order $order, string $reason, ?int $cancelledByUserId = null, bool $createRefund = false): Order
    {
        if (in_array($order->status, ['shipped', 'active', 'completed', 'cancelled', 'awaiting_return', 'overdue', 'returned'])) {
            throw new OrderNotCancellableException('Pesanan tidak dapat dibatalkan pada tahap ini. Silakan hubungi layanan pelanggan atau ajukan komplain.');
        }

        if (in_array($order->status, ['pending_payment', 'paid', 'awaiting_ktp_verification', 'confirmed'])) {
            $order->status = 'cancelled';
            $order->cancelled_at = now();
            $order->cancelled_by = $cancelledByUserId;
            $order->cancellation_reason = $reason;
            $order->save();

            $isPaid = $order->payment && $order->payment->status === 'paid';
            if ($createRefund && $order->total > 0 && $isPaid) {
                Refund::create([
                    'order_id' => $order->id,
                    'category' => 'user_cancellation',
                    'amount' => $order->total,
                    'reason' => $reason,
                    'status' => 'pending',
                    'processed_by' => $cancelledByUserId,
                ]);
            }
        } elseif ($order->status === 'processing') {
            $order->status = 'cancellation_requested';
            $order->cancellation_reason = $reason;
            $order->save();
        } else {
            throw new OrderNotCancellableException('Status pesanan tidak valid untuk pembatalan.');
        }

        return $order;
    }
}
