import { apiClient } from "@/lib/api-client";

export type AddToCartParams = {
  product_id: number;
  type: "purchase" | "rental";
  quantity: number;
  rental_start_date?: string | null;
  rental_end_date?: string | null;
};

export async function addToCart(data: AddToCartParams): Promise<{ message: string }> {
  const res = await apiClient.post<{ message: string }>("/api/cart/items", data);
  return res.data;
}
