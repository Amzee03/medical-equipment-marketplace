import { useQuery } from "@tanstack/react-query";
import { fetchProductAvailability, type ProductAvailabilityResponse } from "@/lib/api/products";

export function useProductAvailability(productId: number | undefined, startDate: string | null, endDate: string | null) {
  return useQuery<ProductAvailabilityResponse, Error>({
    queryKey: ["productAvailability", productId, startDate, endDate],
    queryFn: () => {
      if (!productId || !startDate || !endDate) {
        return Promise.reject(new Error("Missing parameters"));
      }
      return fetchProductAvailability(productId, startDate, endDate);
    },
    // Only enable the query when we have valid inputs
    enabled: !!productId && !!startDate && !!endDate,
    // Don't refetch on window focus since this is availability data that they just checked
    refetchOnWindowFocus: false,
    retry: false,
  });
}
