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
     * Skenario 3: Reject KTP -> order batal, unit bisa dibooking lagi, refund record terbuat.
     */
    public function test_reject_ktp_cancels_order_frees_unit_and_creates_refund(): void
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
        $order->update(['status' => 'awaiting_ktp_verification']);

        $rentalService = app(RentalAvailabilityService::class);
        $availBefore = $rentalService->checkAvailability($this->product->id, $startDate, $endDate);
        $this->assertFalse($availBefore['available']);

        // Admin rejects KTP
        $response = $this->actingAs($this->admin, 'sanctum')->postJson("/api/admin/users/{$this->userPending->id}/ktp/reject", [
            'rejection_reason' => 'Foto KTP buram dan tidak terbaca',
        ]);
        $response->assertStatus(200);

        // 1. User status rejected
        $this->assertEquals('rejected', $this->userPending->fresh()->ktp_status);

        // 2. Order cancelled
        $this->assertEquals('cancelled', $order->fresh()->status);

        // 3. Unit is freed up and available to book again
        $availAfter = $rentalService->checkAvailability($this->product->id, $startDate, $endDate);
        $this->assertTrue($availAfter['available']);
        $this->assertEquals(1, $availAfter['available_units_count']);

        // 4. Refund record created
        $refund = Refund::where('order_id', $order->id)->first();
        $this->assertNotNull($refund);
        $this->assertEquals('user_cancellation', $refund->category);
        $this->assertEquals($order->total, $refund->amount);
        $this->assertStringContainsString('KTP ditolak: Foto KTP buram dan tidak terbaca', $refund->reason);
    }
}
