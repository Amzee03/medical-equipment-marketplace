import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { addToCart, type AddToCartParams } from "@/lib/api/cart";
import { fetchCart, updateCartItem, removeCartItem } from "@/lib/api/checkout";

export function useAddToCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: AddToCartParams) => addToCart(data),
    onSuccess: () => {
      // Invalidate the cart query so it refetches next time it's needed (Tahap 8.5)
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useCart() {
  return useQuery({
    queryKey: ["cart"],
    queryFn: fetchCart,
  });
}

export function useUpdateCartItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateCartItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useRemoveCartItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: removeCartItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}
