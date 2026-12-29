import { useMutation, useQueryClient } from "@tanstack/react-query";
import { addToCart, type AddToCartParams } from "@/lib/api/cart";
import { isAxiosError } from "axios";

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
