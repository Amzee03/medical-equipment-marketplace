import { Product } from "./product";

export interface RentalPriceBreakdown {
  tier_used: string;
  price_per_unit: number;
  days: number;
  total_price: number;
}

export interface CartItem {
  id: number;
  cart_id: number;
  product: Product;
  type: "purchase" | "rental";
  quantity: number;
  rental_start_date: string | null;
  rental_end_date: string | null;
  rental_pricing_tier: string | null;
  rental_price_breakdown?: RentalPriceBreakdown;
  available_units_count?: number;
}
