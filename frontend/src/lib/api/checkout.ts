import { apiClient } from "../api-client";
import { CartItem } from "@/types/cart";

export interface CartResponse {
  id: number;
  items: CartItem[];
}

export interface CheckoutRequest {
  address_id: number;
  shipping_method: string;
  rental_agreement_accepted?: boolean;
}

export interface CheckoutResponse {
  message: string;
  payment: {
    id: number;
    amount: number;
    snap_token: string;
    redirect_url: string;
  };
  orders: any[];
}

export const fetchCart = async (): Promise<CartResponse> => {
  const response = await apiClient.get<{ data: CartResponse }>("/api/cart");
  return response.data.data;
};

export const updateCartItem = async ({ id, quantity }: { id: number; quantity: number }): Promise<void> => {
  await apiClient.patch(`/api/cart/items/${id}`, { quantity });
};

export const removeCartItem = async (id: number): Promise<void> => {
  await apiClient.delete(`/api/cart/items/${id}`);
};

export const submitCheckout = async (data: CheckoutRequest): Promise<CheckoutResponse> => {
  const response = await apiClient.post<CheckoutResponse>("/api/checkout", data);
  return response.data;
};
