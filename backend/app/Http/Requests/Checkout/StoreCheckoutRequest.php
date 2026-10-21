<?php

namespace App\Http\Requests\Checkout;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'address_id' => [
                'required',
                'integer',
                Rule::exists('addresses', 'id')->where(function ($query) {
                    return $query->where('user_id', $this->user()->id);
                }),
            ],
            'shipping_method' => [
                'required',
                'string',
                Rule::in(['owner_delivery', 'express', 'regular', 'pickup']),
            ],
            'rental_agreement_accepted' => [
                'sometimes', // we will check it manually if rental items exist
                'boolean'
            ],
        ];
    }

    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            $user = $this->user();
            if (!$user) return;
            
            $cart = $user->cart()->with('items.product')->first();
            if (!$cart || $cart->items->isEmpty()) return;

            $method = $this->input('shipping_method');
            if (!$method) return;

            $columnMap = [
                'owner_delivery' => 'shipping_owner_delivery',
                'express' => 'shipping_express',
                'regular' => 'shipping_regular',
                'pickup' => 'shipping_pickup',
            ];

            $column = $columnMap[$method] ?? null;
            if (!$column) return;

            foreach ($cart->items as $item) {
                if (!$item->product->{$column}) {
                    $validator->errors()->add(
                        'shipping_method',
                        "Produk {$item->product->name} tidak mendukung metode pengiriman yang dipilih."
                    );
                    break;
                }
            }
        });
    }
}
