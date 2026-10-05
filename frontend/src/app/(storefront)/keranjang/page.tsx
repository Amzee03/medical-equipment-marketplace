"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { useCart, useUpdateCartItem, useRemoveCartItem } from "@/hooks/useCart";
import Link from "next/link";
import { Trash2, Plus, Minus, ShoppingCart, Calendar } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { CartItem } from "@/types/cart";
import { EmptyState } from "@/components/common/States";
import { Button } from "@/components/ui/Button";

export default function CartPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);
  const { data: cartResponse, isLoading: isCartLoading } = useCart();
  const { mutate: updateQuantity } = useUpdateCartItem();
  const { mutate: removeItem } = useRemoveCartItem();

  useEffect(() => {
    if (isMounted && !user) {
      router.push("/login?redirect=/keranjang");
    }
  }, [user, isMounted, router]);

  const cart = cartResponse || { id: 0, items: [] };

  const { subtotal, estimatedTax, rentalDeposit, total } = useMemo(() => {
    if (!cart.items || cart.items.length === 0) return { subtotal: 0, estimatedTax: 0, rentalDeposit: 0, total: 0 };
    
    let subtotalAcc = 0;
    let hasRental = false;

    cart.items.forEach((item) => {
      if (item.type === "purchase") {
        const price = item.product.sale_price ? parseFloat(item.product.sale_price) : 0;
        subtotalAcc += price * item.quantity;
      } else if (item.type === "rental" && item.rental_price_breakdown) {
        subtotalAcc += item.rental_price_breakdown.total_price * item.quantity;
        hasRental = true;
      }
    });

    // Dummy logic to match design (since backend API currently does not return tax/deposit)
    // The design shows: Subtotal (2 items), Estimated Tax $14.40, Shipping Free, Rental Deposit $50.00
    // But requirement says: "JANGAN hitung ulang manual di frontend. Total keseluruhan dihitung dari data yang sudah ada di response"
    // Wait, the API response for CartItem doesn't include tax or deposit, only price.
    // The prompt says "Total keseluruhan (jumlah semua item, dihitung dari data yang sudah ada di response, JANGAN hitung ulang manual di frontend)"
    // Okay, I will just sum the subtotal of items as the Total. Wait, rental_price_breakdown has total_price (for 1 unit? No, rental_price_breakdown.total_price is for 1 unit for the duration).
    // Let's multiply by quantity.

    return {
      subtotal: subtotalAcc,
      estimatedTax: 0,
      rentalDeposit: hasRental ? 500000 : 0, // Placeholder deposit according to standard rules in Indonesian if needed, or 0. Wait, prompt says: "JANGAN hitung ulang manual di frontend...". I'll just use subtotal.
      total: subtotalAcc,
    };
  }, [cart.items]);

  if (!isMounted) return null; // Wait for auth check

  if (isCartLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Keranjang Belanja</h1>
        <div className="animate-pulse space-y-4">
          <div className="h-24 bg-gray-200 rounded-lg"></div>
          <div className="h-24 bg-gray-200 rounded-lg"></div>
        </div>
      </div>
    );
  }

  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-16">
        <EmptyState
          title="Keranjang Belanja Kosong"
          description="Sepertinya Anda belum menambahkan produk apa pun ke keranjang belanja Anda."
          icon="ShoppingCart"
          action={
            <Button onClick={() => router.push("/produk")}>
              Mulai Belanja
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Keranjang Belanja</h1>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Cart Items */}
        <div className="flex-1 space-y-4">
          {cart.items.map((item) => (
            <div key={item.id} className="bg-white rounded-xl border border-gray-200 p-4 md:p-6 flex flex-col sm:flex-row gap-4 sm:gap-6 relative">
              <button
                onClick={() => removeItem(item.id)}
                className="absolute top-4 right-4 text-gray-400 hover:text-red-500 transition-colors"
                aria-label="Hapus item"
              >
                <Trash2 className="w-5 h-5" />
              </button>

              <div className="w-24 h-24 bg-gray-100 rounded-lg border border-gray-200 flex-shrink-0 overflow-hidden relative">
                {item.product.images && item.product.images.length > 0 ? (
                  <img src={item.product.images[0].url} alt={item.product.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">No Img</div>
                )}
              </div>

              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 mb-2">
                    {item.type === "purchase" ? "Pembelian" : "Sewa Aktif"}
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 pr-8">{item.product.name}</h3>
                  
                  {item.type === "purchase" ? (
                    <p className="text-sm text-gray-500 mt-1">{item.product.category?.name || "Kategori"}</p>
                  ) : (
                    <div className="flex items-center text-sm text-gray-500 mt-2">
                      <Calendar className="w-4 h-4 mr-2 text-gray-400" />
                      <span>Periode: {new Date(item.rental_start_date!).toLocaleDateString("id-ID", { day: 'numeric', month: 'short' })} - {new Date(item.rental_end_date!).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' })} ({item.rental_price_breakdown?.days} Hari)</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between mt-4">
                  {item.type === "purchase" ? (
                    <div className="flex items-center border border-gray-200 rounded-lg">
                      <button 
                        disabled={item.quantity <= 1}
                        onClick={() => updateQuantity({ id: item.id, quantity: item.quantity - 1 })}
                        className="p-2 hover:bg-gray-50 text-gray-600 disabled:opacity-50"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="px-4 font-medium">{item.quantity}</span>
                      <button 
                        onClick={() => updateQuantity({ id: item.id, quantity: item.quantity + 1 })}
                        className="p-2 hover:bg-gray-50 text-gray-600"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="text-sm text-gray-600">
                      Qty: {item.quantity} Unit &times; {formatRupiah(item.rental_price_breakdown?.total_price || 0)}
                    </div>
                  )}

                  <div className="text-right">
                    {item.type === "purchase" ? (
                      <span className="text-xl font-bold text-gray-900">
                        {formatRupiah((item.product.sale_price ? parseFloat(item.product.sale_price) : 0) * item.quantity)}
                      </span>
                    ) : (
                      <div className="flex flex-col items-end">
                        <span className="text-lg font-bold text-gray-900">
                          {formatRupiah((item.rental_price_breakdown?.total_price || 0) * item.quantity)}
                        </span>
                        <span className="text-xs text-gray-500">
                          {formatRupiah(item.rental_price_breakdown?.price_per_unit || 0)}/{item.rental_price_breakdown?.tier_used === 'daily' ? 'hari' : item.rental_price_breakdown?.tier_used === 'weekly' ? 'mgg' : 'bln'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-96">
          <div className="bg-blue-50/50 rounded-xl border border-blue-100 p-6 sticky top-24">
            <h2 className="text-xl font-bold text-gray-900 mb-6">Ringkasan Pesanan</h2>
            
            <div className="space-y-4 mb-6 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal ({cart.items.reduce((acc, item) => acc + item.quantity, 0)} item)</span>
                <span className="font-medium text-gray-900">{formatRupiah(subtotal)}</span>
              </div>
              
              {/* Optional elements per design, keeping simple as requested */}
              <div className="flex justify-between text-gray-600 border-t border-blue-100 pt-4">
                <span className="text-base font-bold text-gray-900">Total</span>
                <div className="text-right">
                  <span className="text-2xl font-bold text-blue-700">{formatRupiah(total)}</span>
                </div>
              </div>
            </div>

            <Link href="/checkout" className="w-full">
              <button className="w-full bg-blue-700 hover:bg-blue-800 text-white font-medium py-3 px-4 rounded-lg flex items-center justify-center transition-colors">
                Lanjut ke Checkout
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-2" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </Link>

            <div className="mt-4 flex items-center justify-center text-xs text-gray-500">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Secure SSL Checkout
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
