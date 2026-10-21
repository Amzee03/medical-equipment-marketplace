<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Category;
use App\Models\EquipmentUnit;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Refund;
use App\Models\RentalItem;
use App\Models\User;
use App\Services\RentalAvailabilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class KtpRentalVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected User $admin;
    protected User $userPending;
    protected User $userApproved;
    protected Product $product;
    protected EquipmentUnit $unit;
    protected Address $addressPending;
    protected Address $addressApproved;

    protected function setUp(): void
    {
        parent::setUp();

        // 1. Admin
        $this->admin = User::factory()->create([
            'role' => 'admin',
        ]);

        // 2. User with KTP pending review / not approved
        $this->userPending = User::factory()->create([
            'email' => 'pending@test.com',
            'ktp_status' => 'pending_review',
        ]);

        // 3. User with KTP approved
        $this->userApproved = User::factory()->create([
            'email' => 'approved@test.com',
            'ktp_status' => 'approved',
        ]);

        // 4. Category & Product with 1 unit
        $category = Category::create([
            'name' => 'Alat Oksigen',
            'slug' => 'alat-oksigen',
            'description' => 'Kategori test',
        ]);

        $this->product = Product::create([
            'name' => 'Konsentrator Oksigen',
            'slug' => 'konsentrator-oksigen',
            'sku' => 'SKU-OXY-01',
            'category_id' => $category->id,
            'brand' => 'Philips',
            'model' => 'EverFlo',
            'condition' => 'baru',
            'weight_gram' => 14000,
            'purchase_available' => false,
            'rental_available' => true,
            'rental_price_daily' => 50000,
            'sale_price' => 0,
            'stock_purchase' => 0,
            'shipping_regular' => true,
            'shipping_owner_delivery' => true,
        ]);

        // Only ONE unit available
        $this->unit = EquipmentUnit::create([
            'product_id' => $this->product->id,
            'unit_code' => 'OXY-001',
            'status' => 'available',
            'condition' => 'baik',
        ]);

        // 5. Addresses
        $this->addressPending = Address::create([
            'user_id' => $this->userPending->id,
            'label' => 'Rumah Pending',
            'recipient_name' => 'User Pending',
            'phone' => '0811111111',
            'full_address' => 'Jl. Pending No. 1',
            'city' => 'Jakarta Selatan',
            'province' => 'DKI Jakarta',
            'postal_code' => '12000',
            'is_primary' => true,
        ]);

        $this->addressApproved = Address::create([
            'user_id' => $this->userApproved->id,
            'label' => 'Rumah Approved',
            'recipient_name' => 'User Approved',
            'phone' => '0822222222',
            'full_address' => 'Jl. Approved No. 2',
            'city' => 'Jakarta Pusat',
            'province' => 'DKI Jakarta',
            'postal_code' => '10110',
            'is_primary' => true,
        ]);
    }

    /**
     * Skenario 4: Checkout rental oleh user KTP belum approved -> rental_status = awaiting_ktp_verification.
     */
    public function test_checkout_rental_by_unapproved_user_creates_awaiting_ktp_verification(): void
    {
        $startDate = now()->addDays(5)->toDateString();
        $endDate = now()->addDays(10)->toDateString();

        $cartResponse = $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ]);
        $cartResponse->assertStatus(200);

        $checkoutResponse = $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ]);
        $checkoutResponse->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        $this->assertNotNull($order);

        $rentalItem = RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();
        $this->assertNotNull($rentalItem);
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->rental_status);
        $this->assertEquals($this->unit->id, $rentalItem->equipment_unit_id);
    }

    /**
     * Skenario 1: User KTP belum approved booking unit X -> user KTP approved booking unit X di tanggal overlap -> harus ditolak 422.
     */
    public function test_unapproved_user_booking_blocks_overlapping_booking_by_approved_user(): void
    {
        $startDatePending = now()->addDays(5)->toDateString();
        $endDatePending = now()->addDays(10)->toDateString();

        // 1. User pending bookings the only available unit
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDatePending,
            'rental_end_date' => $endDatePending,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        // 2. Overlapping dates (day 7 to day 12)
        $startDateApproved = now()->addDays(7)->toDateString();
        $endDateApproved = now()->addDays(12)->toDateString();

        // Adding to cart or checkout should fail with 422
        $cartResponse = $this->actingAs($this->userApproved)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDateApproved,
            'rental_end_date' => $endDateApproved,
        ]);

        $cartResponse->assertStatus(422);
        $cartResponse->assertJsonFragment([
            'message' => 'Unit tidak mencukupi untuk periode yang dipilih.',
        ]);

        // Even if injected into cart, checkout directly must also fail with 422
        $cart = \App\Models\Cart::firstOrCreate(['user_id' => $this->userApproved->id]);
        $cart->items()->create([
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDateApproved,
            'rental_end_date' => $endDateApproved,
        ]);

        $checkoutResponse = $this->actingAs($this->userApproved)->postJson('/api/checkout', [
            'address_id' => $this->addressApproved->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ]);

        $checkoutResponse->assertStatus(422);
    }

    /**
     * Skenario 2: Approve KTP -> rental_items jadi confirmed.
     */
    public function test_approve_ktp_updates_rental_items_status_to_confirmed(): void
    {
        $startDate = now()->addDays(3)->toDateString();
        $endDate = now()->addDays(8)->toDateString();

        // User pending checkouts rental
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        // Also simulate order status having transitioned to awaiting_ktp_verification
        $order->update(['status' => 'awaiting_ktp_verification']);

        $rentalItem = RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->rental_status);

        // Admin approves KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/approve");
        $response->assertStatus(200);

        $this->assertEquals('approved', $this->userPending->fresh()->ktp_status);
        $this->assertEquals('confirmed', $order->fresh()->status);
        $this->assertEquals('confirmed', $rentalItem->fresh()->rental_status);
    }

    /**
     * Skenario 3a: reject KTP pada order BELUM dibayar -> order batal, TIDAK ada refund
     */
    public function test_reject_ktp_unpaid_order_cancels_without_refund(): void
    {
        $startDate = now()->addDays(4)->toDateString();
        $endDate = now()->addDays(9)->toDateString();

        // User pending checkouts rental (payment defaults to status 'pending')
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        $this->assertEquals('pending', $order->payment->status);

        // Admin rejects KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/reject", [
            'rejection_reason' => 'Foto KTP buram',
        ]);
        $response->assertStatus(200);

        // Assert user rejected, order cancelled, unit freed
        $this->assertEquals('rejected', $this->userPending->fresh()->ktp_status);
        $this->assertEquals('cancelled', $order->fresh()->status);

        $rentalService = app(RentalAvailabilityService::class);
        $availAfter = $rentalService->checkAvailability($this->product->id, $startDate, $endDate);
        $this->assertTrue($availAfter['available']);

        // Assert TIDAK ada refund karena belum dibayar
        $this->assertFalse(Refund::where('order_id', $order->id)->exists());
    }

    /**
     * Skenario 3b: reject KTP pada order SUDAH dibayar (payment paid) -> order batal, refund pending sebesar total order
     */
    public function test_reject_ktp_paid_order_cancels_order_and_creates_pending_refund(): void
    {
        $startDate = now()->addDays(4)->toDateString();
        $endDate = now()->addDays(9)->toDateString();

        // User pending checkouts rental
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        // Set payment status to paid
        $order->payment->update(['status' => 'paid']);

        // Admin rejects KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/reject", [
            'rejection_reason' => 'Foto KTP buram dan tidak terbaca',
        ]);
        $response->assertStatus(200);

        // 1. User status rejected
        $this->assertEquals('rejected', $this->userPending->fresh()->ktp_status);

        // 2. Order cancelled
        $this->assertEquals('cancelled', $order->fresh()->status);

        // 3. Unit is freed up
        $rentalService = app(RentalAvailabilityService::class);
        $availAfter = $rentalService->checkAvailability($this->product->id, $startDate, $endDate);
        $this->assertTrue($availAfter['available']);

        // 4. Refund record created with pending status and exact amount
        $refund = Refund::where('order_id', $order->id)->first();
        $this->assertNotNull($refund);
        $this->assertEquals('user_cancellation', $refund->category);
        $this->assertEquals('pending', $refund->status);
        $this->assertEquals($order->total, $refund->amount);
        $this->assertStringContainsString('KTP ditolak: Foto KTP buram dan tidak terbaca', $refund->reason);
    }

    /**
     * Skenario 3c: reject -> user submit ulang -> approve: rental_items milik order cancelled TIDAK berubah menjadi confirmed
     */
    public function test_resubmit_and_approve_ktp_does_not_confirm_cancelled_rental_items(): void
    {
        $startDate = now()->addDays(5)->toDateString();
        $endDate = now()->addDays(10)->toDateString();

        // 1. User checkout rental
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        $rentalItem = RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();

        // 2. Admin rejects KTP -> order cancelled
        $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/reject", [
            'rejection_reason' => 'KTP buram',
        ])->assertStatus(200);

        $this->assertEquals('cancelled', $order->fresh()->status);
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->fresh()->rental_status);

        // 3. User resubmits KTP (status -> pending_review)
        User::where('id', $this->userPending->id)->update([
            'ktp_status' => 'pending_review',
            'ktp_rejection_reason' => null,
        ]);

        // 4. Admin approves KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/approve");
        $response->assertStatus(200);

        $this->assertEquals('approved', $this->userPending->fresh()->ktp_status);
        $this->assertEquals('cancelled', $order->fresh()->status);
        // rental_items milik order cancelled TIDAK berubah menjadi confirmed!
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->fresh()->rental_status);
    }

    /**
     * Skenario 3d: UpdateOverdueRentals tidak menandai overdue rental_items milik order cancelled
     */
    public function test_update_overdue_rentals_does_not_mark_cancelled_order_rental_items(): void
    {
        // 1. Order yang sudah dibatalkan
        $cancelledOrder = Order::create([
            'user_id' => $this->userApproved->id,
            'order_number' => 'ORD-CANCELLED-1',
            'order_type' => 'rental',
            'status' => 'cancelled',
            'subtotal' => 100000,
            'shipping_cost' => 0,
            'total' => 100000,
            'shipping_method' => 'regular',
            'shipping_recipient_name' => 'User',
            'shipping_phone' => '0812345',
            'shipping_full_address' => 'Jl. Test',
            'shipping_city' => 'Jakarta',
            'shipping_province' => 'DKI',
            'shipping_postal_code' => '10000',
        ]);

        $cancelledOrderItem = OrderItem::create([
            'order_id' => $cancelledOrder->id,
            'product_id' => $this->product->id,
            'quantity' => 1,
            'unit_price' => 100000,
            'subtotal' => 100000,
        ]);

        $cancelledRentalItem = RentalItem::create([
            'order_item_id' => $cancelledOrderItem->id,
            'equipment_unit_id' => $this->unit->id,
            'start_date' => now()->subDays(10)->toDateString(),
            'end_date' => now()->subDays(2)->toDateString(),
            'rental_due_date' => now()->subDays(2)->toDateString(),
            'rental_status' => 'confirmed',
        ]);

        // 2. Order yang masih aktif (confirmed) dan sudah lewat jatuh tempo
        $activeOrder = Order::create([
            'user_id' => $this->userApproved->id,
            'order_number' => 'ORD-ACTIVE-1',
            'order_type' => 'rental',
            'status' => 'confirmed',
            'subtotal' => 100000,
            'shipping_cost' => 0,
            'total' => 100000,
            'shipping_method' => 'regular',
            'shipping_recipient_name' => 'User',
            'shipping_phone' => '0812345',
            'shipping_full_address' => 'Jl. Test',
            'shipping_city' => 'Jakarta',
            'shipping_province' => 'DKI',
            'shipping_postal_code' => '10000',
        ]);

        $activeOrderItem = OrderItem::create([
            'order_id' => $activeOrder->id,
            'product_id' => $this->product->id,
            'quantity' => 1,
            'unit_price' => 100000,
            'subtotal' => 100000,
        ]);

        $activeRentalItem = RentalItem::create([
            'order_item_id' => $activeOrderItem->id,
            'equipment_unit_id' => $this->unit->id,
            'start_date' => now()->subDays(10)->toDateString(),
            'end_date' => now()->subDays(2)->toDateString(),
            'rental_due_date' => now()->subDays(2)->toDateString(),
            'rental_status' => 'confirmed',
        ]);

        // 3. Jalankan scheduler command
        \Illuminate\Support\Facades\Artisan::call('rentals:update-overdue');

        // 4. Assert: rental_item milik order cancelled TETAP 'confirmed' (tidak disentuh)
        $this->assertEquals('confirmed', $cancelledRentalItem->fresh()->rental_status);

        // 5. Assert: rental_item milik order aktif BERUBAH menjadi 'overdue'
        $this->assertEquals('overdue', $activeRentalItem->fresh()->rental_status);
    }

    /**
     * Skenario Produksi: reject KTP pada order alami (orders.status = pending_payment, tanpa update status manual)
     * -> order batal, unit lepas, tanpa refund (belum dibayar)
     */
    public function test_production_flow_reject_unpaid_order_cancels_and_frees_unit_without_refund(): void
    {
        $startDate = now()->addDays(5)->toDateString();
        $endDate = now()->addDays(10)->toDateString();

        // 1. Checkout oleh user dengan status KTP pending_review
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        $rentalItem = RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();

        // Verifikasi kondisi alami checkout tanpa update manual
        $this->assertEquals('pending_payment', $order->status);
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->rental_status);

        // 2. Admin me-reject KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/reject", [
            'rejection_reason' => 'Dokumen tidak valid',
        ]);
        $response->assertStatus(200);

        // Assert: order batal
        $this->assertEquals('cancelled', $order->fresh()->status);

        // Assert: unit lepas (tersedia kembali)
        $rentalService = app(RentalAvailabilityService::class);
        $avail = $rentalService->checkAvailability($this->product->id, $startDate, $endDate);
        $this->assertTrue($avail['available']);
        $this->assertEquals(1, $avail['available_units_count']);

        // Assert: tanpa refund karena belum dibayar
        $this->assertFalse(Refund::where('order_id', $order->id)->exists());
    }

    /**
     * Skenario Produksi: approve KTP pada order alami (orders.status = pending_payment, tanpa update status manual)
     * -> rental_items -> 'confirmed', orders.status TETAP 'pending_payment'
     */
    public function test_production_flow_approve_confirms_rental_items_while_order_remains_pending_payment(): void
    {
        $startDate = now()->addDays(6)->toDateString();
        $endDate = now()->addDays(11)->toDateString();

        // 1. Checkout oleh user dengan status KTP pending_review
        $this->actingAs($this->userPending)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => $startDate,
            'rental_end_date' => $endDate,
        ])->assertStatus(200);

        $this->actingAs($this->userPending)->postJson('/api/checkout', [
            'address_id' => $this->addressPending->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true,
        ])->assertStatus(201);

        $order = Order::where('user_id', $this->userPending->id)->latest()->first();
        $rentalItem = RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();

        // Verifikasi kondisi alami checkout tanpa update manual
        $this->assertEquals('pending_payment', $order->status);
        $this->assertEquals('awaiting_ktp_verification', $rentalItem->rental_status);

        // 2. Admin me-approve KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/approve");
        $response->assertStatus(200);

        // Assert: status KTP user disetujui
        $this->assertEquals('approved', $this->userPending->fresh()->ktp_status);

        // Assert: rental_items berubah menjadi confirmed
        $this->assertEquals('confirmed', $rentalItem->fresh()->rental_status);

        // Assert: orders.status TETAP pending_payment karena user belum melakukan pembayaran
        $this->assertEquals('pending_payment', $order->fresh()->status);
    }
}
