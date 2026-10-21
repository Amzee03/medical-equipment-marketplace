<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Category;
use App\Models\EquipmentUnit;
use App\Models\Cart;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ManualCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        
        // 1. Setup Category
        $category = Category::create([
            'name' => 'Alat Bantu Napas',
            'slug' => 'alat-bantu-napas',
            'description' => 'Test',
        ]);

        // 2. Setup Products
        $this->product = Product::create([
            'name' => 'Race Product 1',
            'slug' => 'race-product-1',
            'sku' => 'SKU-RACE-1',
            'description' => 'Race Condition test',
            'category_id' => $category->id,
            'brand' => 'TestBrand',
            'model' => 'M1',
            'condition' => 'bekas_baik',
            'weight_gram' => 5000,
            'purchase_available' => false,
            'rental_available' => true,
            'rental_price_daily' => 50000,
            'sale_price' => 0,
            'stock_purchase' => 1,
            'shipping_owner_delivery' => true,
        ]);

        $this->productPurchase = Product::create([
            'name' => 'Purchase Product',
            'slug' => 'purchase-product',
            'sku' => 'SKU-PUR-1',
            'description' => 'Purchase test',
            'category_id' => $category->id,
            'brand' => 'TestBrand',
            'model' => 'M1',
            'condition' => 'baru',
            'weight_gram' => 1000,
            'purchase_available' => true,
            'rental_available' => false,
            'sale_price' => 100000,
            'stock_purchase' => 2,
            'shipping_regular' => true,
        ]);

        $this->productMixed = Product::create([
            'name' => 'Mixed Product',
            'slug' => 'mixed-product',
            'sku' => 'SKU-MIX-1',
            'description' => 'Mixed test',
            'category_id' => $category->id,
            'brand' => 'TestBrand',
            'model' => 'M1',
            'condition' => 'baru',
            'weight_gram' => 1000,
            'purchase_available' => true,
            'rental_available' => true,
            'sale_price' => 100000,
            'rental_price_daily' => 5000,
            'stock_purchase' => 10,
            'shipping_express' => true,
        ]);

        EquipmentUnit::create([
            'product_id' => $this->productMixed->id,
            'status' => 'available',
            'unit_code' => 'TEST-MIX-001',
        ]);

        // 3. Setup Units
        EquipmentUnit::create([
            'product_id' => $this->product->id,
            'status' => 'available',
            'unit_code' => 'TEST-001',
        ]);

        // 4. Setup Users
        $this->userB = clone User::factory()->create([
            'email' => 'user_b@test.com',
            'ktp_status' => 'not_submitted',
        ]);

        $this->userA = clone User::factory()->create([
            'email' => 'user_a@test.com',
            'ktp_status' => 'approved',
        ]);
    }

    public function test_rental_ktp_approved_confirmed()
    {
        $response = $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->product->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => now()->addDays(10)->toDateString(),
            'rental_end_date' => now()->addDays(15)->toDateString(),
        ]);
        $response->assertStatus(200);

        $addressA = \App\Models\Address::create([
            'user_id' => $this->userA->id,
            'label' => 'Rumah',
            'recipient_name' => 'User A',
            'phone' => '12345',
            'full_address' => 'Jl. A',
            'city' => 'Jakarta',
            'province' => 'DKI Jakarta',
            'postal_code' => '10000',
            'is_primary' => true
        ]);
        
        $response2 = $this->actingAs($this->userA)->postJson('/api/checkout', [
            'address_id' => $addressA->id,
            'shipping_method' => 'owner_delivery',
            'rental_agreement_accepted' => true
        ]);
        $response2->assertStatus(201);
        
        $order = \App\Models\Order::where('user_id', $this->userA->id)->latest()->first();
        $rentalItem = \App\Models\RentalItem::whereIn('order_item_id', $order->orderItems->pluck('id'))->first();
        $this->assertEquals('confirmed', $rentalItem->rental_status);
    }

    public function test_checkout_purchase_insufficient_stock()
    {
        // 1. Add 3 quantity to cart (stock is only 2)
        $response = $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->productPurchase->id,
            'type' => 'purchase',
            'quantity' => 3,
        ]);
        
        // Fails at cart add
        $response->assertStatus(422);

        // Or we force add 2, then update it, or we add 2, then someone else buys 2.
        // Let's manually inject 3 into cart to bypass frontend validation.
        $cart = Cart::firstOrCreate(['user_id' => $this->userA->id]);
        $cart->items()->create([
            'product_id' => $this->productPurchase->id,
            'type' => 'purchase',
            'quantity' => 3,
            'sale_price' => 100000,
        ]);

        $addressA = \App\Models\Address::create([
            'user_id' => $this->userA->id,
            'label' => 'Rumah',
            'recipient_name' => 'User A',
            'phone' => '12345',
            'full_address' => 'Jl. A',
            'city' => 'Jakarta',
            'province' => 'DKI Jakarta',
            'postal_code' => '10000',
            'is_primary' => true
        ]);

        $response2 = $this->actingAs($this->userA)->postJson('/api/checkout', [
            'address_id' => $addressA->id,
            'shipping_method' => 'regular',
        ]);
        $response2->assertStatus(422);
    }

    public function test_checkout_mixed_purchase_and_rental()
    {
        // Add 1 rental of mixed product
        $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->productMixed->id,
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => now()->addDays(10)->toDateString(),
            'rental_end_date' => now()->addDays(15)->toDateString(),
        ]);

        // Add 1 purchase of mixed product
        $response1 = $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->productMixed->id,
            'type' => 'purchase',
            'quantity' => 1,
        ]);
        if ($response1->getStatusCode() !== 200) dd($response1->getContent());

        $addressA = \App\Models\Address::create([
            'user_id' => $this->userA->id,
            'label' => 'Rumah',
            'recipient_name' => 'User A',
            'phone' => '12345',
            'full_address' => 'Jl. A',
            'city' => 'Jakarta',
            'province' => 'DKI Jakarta',
            'postal_code' => '10000',
            'is_primary' => true
        ]);

        $response2 = $this->actingAs($this->userA)->postJson('/api/checkout', [
            'address_id' => $addressA->id,
            'shipping_method' => 'express',
            'rental_agreement_accepted' => true
        ]);
        if ($response2->getStatusCode() !== 201) dd($response2->getContent());
        $response2->assertStatus(201);
        
        $orders = \App\Models\Order::where('user_id', $this->userA->id)->get();
        $this->assertCount(2, $orders);
    }

    public function test_checkout_shipping_overlap_validation()
    {
        $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->product->id, // owner_delivery only
            'type' => 'rental',
            'quantity' => 1,
            'rental_start_date' => now()->addDays(10)->toDateString(),
            'rental_end_date' => now()->addDays(15)->toDateString(),
        ]);

        $this->actingAs($this->userA)->postJson('/api/cart/items', [
            'product_id' => $this->productPurchase->id, // regular only
            'type' => 'purchase',
            'quantity' => 1,
        ]);

        $addressA = \App\Models\Address::create([
            'user_id' => $this->userA->id,
            'label' => 'Rumah',
            'recipient_name' => 'User A',
            'phone' => '12345',
            'full_address' => 'Jl. A',
            'city' => 'Jakarta',
            'province' => 'DKI Jakarta',
            'postal_code' => '10000',
            'is_primary' => true
        ]);

        // Attempt checkout with 'regular' -> should fail because 'product' only supports owner_delivery
        $response = $this->actingAs($this->userA)->postJson('/api/checkout', [
            'address_id' => $addressA->id,
            'shipping_method' => 'regular',
            'rental_agreement_accepted' => true
        ]);
        
        $response->assertStatus(422);
        $response->assertJsonValidationErrors('shipping_method');
    }
}
