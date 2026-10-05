import { useMutation, useQueryClient } from "@tanstack/react-query";
import { submitCheckout } from "@/lib/api/checkout";

export function useCheckout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: submitCheckout,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}
