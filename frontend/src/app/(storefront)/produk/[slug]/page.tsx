"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { fetchProductBySlug } from "@/lib/api/products";
import { useProductAvailability } from "@/hooks/useProductAvailability";
import { useAddToCart } from "@/hooks/useCart";
import { useAuthStore } from "@/store/authStore";
import { formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ErrorState, EmptyState, ProductGridSkeleton } from "@/components/common/States";
import { isAxiosError } from "axios";


export default function ProductDetailPage() {
  const { slug } = useParams() as { slug: string };
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const { data: product, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["product", slug],
    queryFn: () => fetchProductBySlug(slug),
    retry: 1,
  });

  const addToCartMutation = useAddToCart();

  // State
  const [activeTab, setActiveTab] = useState<"purchase" | "rental">("purchase");
  const [purchaseQty, setPurchaseQty] = useState(1);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [infoTab, setInfoTab] = useState<"description" | "specifications">("description");
  
  // Toasts
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (product) {
      if (product.purchase_available) setActiveTab("purchase");
      else if (product.rental_available) setActiveTab("rental");
    }
  }, [product]);

  // Handle toast timeout
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const { data: availabilityData, isFetching: isCheckingAvailability, error: availabilityError } = useProductAvailability(
    product?.id,
    startDate || null,
    endDate || null
  );

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <ProductGridSkeleton count={1} />
      </div>
    );
  }

  if (isError || !product) {
    const is404 = isAxiosError(error) && error.response?.status === 404;
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {is404 ? (
          <EmptyState
            icon="SearchX"
            title="Produk Tidak Ditemukan"
            description="Produk yang Anda cari tidak ada atau tidak aktif."
          />
        ) : (
          <ErrorState
            message="Gagal memuat detail produk."
            onRetry={() => refetch()}
          />
        )}
      </div>
    );
  }

  const primaryImage = product.images?.length ? product.images[activeImageIndex].url : null;
  const isAvailable = product.purchase_available || product.rental_available;

  // Rental Calculation
  let rentalDays = 0;
  if (startDate && endDate) {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(0, 0, 0, 0);
    const diffTime = end.getTime() - start.getTime();
    rentalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }

  let estimatedRentalPrice = 0;
  if (rentalDays > 0) {
    // Basic frontend estimation based on daily rate (backend does complex logic)
    estimatedRentalPrice = rentalDays * parseFloat(product.rental_price_daily || "0");
  }

  // Determine Rental Constraints
  const minDays = product.min_rental_days || 1;
  const maxDays = product.max_rental_days || 365;
  const isRentalDaysValid = rentalDays >= minDays && rentalDays <= maxDays;
  const todayStr = new Date().toISOString().split("T")[0];

  const handleAddToCart = () => {
    if (!isAuthenticated) {
      router.push("/login"); // or router.push(`/login?redirect=/produk/${slug}`)
      return;
    }

    setToastMessage(null);

    const payload: any = {
      product_id: product.id,
      type: activeTab,
      quantity: 1, // Default 1 for rental, modified below for purchase
    };

    if (activeTab === "purchase") {
      payload.quantity = purchaseQty;
    } else {
      payload.rental_start_date = startDate;
      payload.rental_end_date = endDate;
    }

    addToCartMutation.mutate(payload, {
      onSuccess: () => {
        setToastMessage({ type: "success", text: "Item berhasil ditambahkan ke keranjang!" });
      },
      onError: (err) => {
        let msg = "Terjadi kesalahan sistem.";
        if (isAxiosError(err) && err.response?.data?.message) {
          msg = err.response.data.message;
        }
        setToastMessage({ type: "error", text: msg });
      },
    });
  };

  return (
    <div className="bg-surface min-h-screen pb-16">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-24 right-4 z-50 animate-in fade-in slide-in-from-top-5">
          <div className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-white ${toastMessage.type === "success" ? "bg-green-600" : "bg-error"}`}>
            <Icon name={toastMessage.type === "success" ? "CircleCheck" : "CircleAlert"} size="sm" variant="inherit" />
            <p className="text-sm font-medium">{toastMessage.text}</p>
            <button onClick={() => setToastMessage(null)} className="ml-4 hover:opacity-80">
              <Icon name="X" size="sm" variant="inherit" />
            </button>
          </div>
        </div>
      )}

      {/* Breadcrumbs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex items-center gap-2 text-sm text-on-surface-variant">
          <Link href="/" className="hover:text-primary">Beranda</Link>
          <Icon name="ChevronRight" size="sm" variant="inherit" className="w-4 h-4" />
          <Link href={`/kategori/${product.category?.slug}`} className="hover:text-primary">{product.category?.name}</Link>
          <Icon name="ChevronRight" size="sm" variant="inherit" className="w-4 h-4" />
          <span className="font-semibold text-on-surface truncate">{product.name}</span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Left: Image Gallery */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-outline-variant/30 rounded-2xl overflow-hidden aspect-square flex items-center justify-center p-4">
              {primaryImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={primaryImage} alt={product.name} className="w-full h-full object-contain" />
              ) : (
                <div className="text-on-surface-variant/40 flex flex-col items-center">
                  <Icon name="Image" size="xl" variant="inherit" className="w-16 h-16 mb-2" />
                  <span className="text-sm font-medium">Belum ada foto</span>
                </div>
              )}
            </div>
            
            {product.images && product.images.length > 1 && (
              <div className="flex gap-4 overflow-x-auto pb-2">
                {product.images.map((img, idx) => (
                  <button 
                    key={img.id}
                    onClick={() => setActiveImageIndex(idx)}
                    className={`shrink-0 w-20 h-20 bg-white border-2 rounded-xl overflow-hidden p-1 transition-all ${activeImageIndex === idx ? 'border-primary' : 'border-outline-variant/30 hover:border-primary/50'}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt={`${product.name} ${idx+1}`} className="w-full h-full object-cover rounded-lg" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Product Info & Actions */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="mb-6">
              <div className="flex gap-2 mb-3">
                <span className="bg-primary/10 text-primary text-xs font-bold px-2 py-1 rounded uppercase tracking-wider">
                  {product.category?.name}
                </span>
                <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded uppercase tracking-wider">
                  {product.condition.replace('_', ' ')}
                </span>
              </div>
              <h1 className="text-3xl lg:text-4xl font-bold text-on-surface mb-2">{product.name}</h1>
              <p className="text-on-surface-variant text-sm">Brand: <span className="font-semibold text-on-surface">{product.brand || '-'}</span> • Model: <span className="font-semibold text-on-surface">{product.model || '-'}</span></p>
            </div>

            <div className="flex flex-col gap-1 mb-8">
              {product.purchase_available && (
                <div className="flex items-end gap-2">
                  <span className="text-2xl font-bold text-on-surface">{formatRupiah(parseFloat(product.sale_price || "0"))}</span>
                  <span className="text-sm text-on-surface-variant font-medium pb-1">Beli</span>
                </div>
              )}
              {product.rental_available && (
                <div className="flex items-end gap-2 mt-1">
                  <span className="text-xl font-bold text-green-700">{formatRupiah(parseFloat(product.rental_price_daily || "0"))}</span>
                  <span className="text-sm text-on-surface-variant font-medium pb-0.5">/ hari (Sewa)</span>
                </div>
              )}
            </div>

            {/* Action Box */}
            <div className="bg-white border border-outline-variant/40 rounded-2xl p-6 shadow-sm mb-8">
              {!isAvailable ? (
                <div className="text-center py-6">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-error/10 text-error mb-3">
                    <Icon name="CircleX" size="md" variant="inherit" />
                  </div>
                  <h3 className="font-bold text-lg text-on-surface">Produk Tidak Tersedia</h3>
                  <p className="text-sm text-on-surface-variant">Produk ini tidak tersedia untuk disewa maupun dibeli saat ini.</p>
                </div>
              ) : (
                <>
                  {/* Tabs */}
                  {(product.purchase_available && product.rental_available) && (
                    <div className="flex border-b border-outline-variant/30 mb-6">
                      <button
                        className={`flex-1 pb-3 text-center font-bold text-sm transition-all ${activeTab === 'purchase' ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
                        onClick={() => setActiveTab('purchase')}
                      >
                        Beli Produk
                      </button>
                      <button
                        className={`flex-1 pb-3 text-center font-bold text-sm transition-all ${activeTab === 'rental' ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
                        onClick={() => setActiveTab('rental')}
                      >
                        Sewa Produk
                      </button>
                    </div>
                  )}

                  {/* Purchase Panel */}
                  {activeTab === 'purchase' && (
                    <div className="animate-in fade-in duration-300">
                      <div className="mb-6">
                        <label className="block text-sm font-semibold text-on-surface mb-2">Jumlah</label>
                        <div className="flex items-center gap-4">
                          <div className="flex items-center border border-outline-variant/50 rounded-lg overflow-hidden h-10 w-32">
                            <button 
                              type="button"
                              className="w-10 h-full flex items-center justify-center bg-surface hover:bg-surface-dim transition-colors text-on-surface font-medium disabled:opacity-50"
                              onClick={() => setPurchaseQty(Math.max(1, purchaseQty - 1))}
                              disabled={purchaseQty <= 1}
                            >
                              -
                            </button>
                            <input 
                              type="number" 
                              className="flex-1 w-full h-full text-center border-x border-outline-variant/50 focus:outline-none focus:ring-1 focus:ring-primary text-sm font-semibold"
                              value={purchaseQty}
                              onChange={(e) => setPurchaseQty(Math.min(product.stock_purchase || 0, Math.max(1, parseInt(e.target.value) || 1)))}
                              min={1}
                              max={product.stock_purchase || 1}
                            />
                            <button 
                              type="button"
                              className="w-10 h-full flex items-center justify-center bg-surface hover:bg-surface-dim transition-colors text-on-surface font-medium disabled:opacity-50"
                              onClick={() => setPurchaseQty(Math.min(product.stock_purchase || 0, purchaseQty + 1))}
                              disabled={purchaseQty >= (product.stock_purchase || 0)}
                            >
                              +
                            </button>
                          </div>
                          <span className="text-sm text-on-surface-variant font-medium">
                            Tersedia: {product.stock_purchase || 0} unit
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3">
                        <Button 
                          variant="primary" 
                          size="lg" 
                          className="w-full text-sm"
                          disabled={!product.stock_purchase || product.stock_purchase === 0 || addToCartMutation.isPending}
                          onClick={handleAddToCart}
                        >
                          {addToCartMutation.isPending ? "Memproses..." : "Tambah ke Keranjang"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Rental Panel */}
                  {activeTab === 'rental' && (
                    <div className="animate-in fade-in duration-300">
                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1.5">Tanggal Mulai</label>
                          <input 
                            type="date"
                            min={todayStr}
                            value={startDate}
                            onChange={(e) => {
                              setStartDate(e.target.value);
                              // Auto adjust end date if needed
                              if (endDate && e.target.value > endDate) setEndDate("");
                            }}
                            className="w-full border border-outline-variant/50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-on-surface mb-1.5">Tanggal Selesai</label>
                          <input 
                            type="date"
                            min={startDate || todayStr}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            disabled={!startDate}
                            className="w-full border border-outline-variant/50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface disabled:opacity-70"
                          />
                        </div>
                      </div>

                      <div className="bg-surface rounded-lg p-3 mb-6 flex flex-col gap-1">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-on-surface-variant">Durasi Sewa:</span>
                          <span className="font-semibold">{rentalDays > 0 ? `${rentalDays} hari` : "-"}</span>
                        </div>
                        {rentalDays > 0 && !isRentalDaysValid && (
                          <div className="text-xs text-error mt-1 flex items-start gap-1">
                            <Icon name="CircleAlert" size="sm" variant="inherit" className="w-4 h-4 shrink-0" />
                            <span>Durasi sewa tidak valid. Minimal {minDays} hari, maksimal {maxDays} hari.</span>
                          </div>
                        )}
                        {rentalDays > 0 && isRentalDaysValid && (
                          <div className="flex justify-between items-center text-sm pt-2 mt-1 border-t border-outline-variant/30">
                            <span className="text-on-surface-variant">Estimasi Biaya:</span>
                            <span className="font-bold text-green-700">{formatRupiah(estimatedRentalPrice)}</span>
                          </div>
                        )}
                        <p className="text-[10px] text-on-surface-variant mt-1 text-right italic">*Harga final dihitung saat checkout</p>
                      </div>

                      {/* Availability Status */}
                      {startDate && endDate && isRentalDaysValid && (
                        <div className={`mb-6 p-3 rounded-lg flex items-center gap-3 text-sm font-medium ${isCheckingAvailability ? 'bg-blue-50 text-blue-700' : availabilityData?.available ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                          {isCheckingAvailability ? (
                            <>
                              <Icon name="Loader" size="sm" variant="inherit" className="animate-spin" />
                              <span>Mengecek ketersediaan unit...</span>
                            </>
                          ) : availabilityData?.available ? (
                            <>
                              <Icon name="CircleCheck" size="sm" variant="inherit" />
                              <span>Tersedia {availabilityData.available_units_count} unit untuk periode ini.</span>
                            </>
                          ) : (
                            <>
                              <Icon name="CircleX" size="sm" variant="inherit" />
                              <span>{isAxiosError(availabilityError) ? availabilityError.response?.data?.message || 'Unit tidak tersedia.' : 'Unit tidak tersedia untuk periode ini.'}</span>
                            </>
                          )}
                        </div>
                      )}

                      <Button 
                        variant="primary" 
                        size="lg" 
                        className="w-full text-sm"
                        disabled={!startDate || !endDate || !isRentalDaysValid || !availabilityData?.available || addToCartMutation.isPending}
                        onClick={handleAddToCart}
                      >
                        {addToCartMutation.isPending ? "Memproses..." : "Tambah ke Keranjang"}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Delivery Info Badges */}
            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-md text-xs font-medium text-on-surface-variant border border-outline-variant/30">
                <Icon name="ShieldCheck" size="sm" variant="inherit" className="w-4 h-4 text-secondary" />
                Jaminan Kualitas
              </div>
              {(product.shipping_express || product.shipping_regular) && (
                <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-md text-xs font-medium text-on-surface-variant border border-outline-variant/30">
                  <Icon name="Truck" size="sm" variant="inherit" className="w-4 h-4 text-primary" />
                  Pengiriman Kurir
                </div>
              )}
              {product.shipping_owner_delivery && (
                <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-md text-xs font-medium text-on-surface-variant border border-outline-variant/30">
                  <Icon name="Car" size="sm" variant="inherit" className="w-4 h-4 text-primary" />
                  Diantar Teknisi
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Tabs for Description & Specifications */}
        <div className="mt-16">
          <div className="flex border-b border-outline-variant/30">
            <button
              className={`px-6 py-3 font-semibold text-sm transition-colors ${infoTab === 'description' ? 'text-primary border-b-2 border-primary bg-primary/5' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface'}`}
              onClick={() => setInfoTab('description')}
            >
              Deskripsi Produk
            </button>
            <button
              className={`px-6 py-3 font-semibold text-sm transition-colors ${infoTab === 'specifications' ? 'text-primary border-b-2 border-primary bg-primary/5' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface'}`}
              onClick={() => setInfoTab('specifications')}
            >
              Spesifikasi
            </button>
          </div>
          
          <div className="p-6 bg-white border border-t-0 border-outline-variant/30 rounded-b-2xl shadow-sm min-h-[300px]">
            {infoTab === 'description' && (
              <div className="prose prose-sm sm:prose-base text-on-surface max-w-none">
                <p className="whitespace-pre-line text-justify leading-relaxed">{product.description || "Tidak ada deskripsi."}</p>
                {product.function && (
                  <>
                    <h4 className="mt-6 font-bold text-primary">Fungsi Utama:</h4>
                    <p className="whitespace-pre-line leading-relaxed">{product.function}</p>
                  </>
                )}
              </div>
            )}
            
            {infoTab === 'specifications' && (
              <div className="space-y-4">
                {product.specifications && Object.keys(product.specifications).length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.entries(product.specifications).map(([key, value]) => (
                      <div key={key} className="flex border-b border-outline-variant/20 pb-2">
                        <span className="w-1/3 font-semibold text-on-surface-variant capitalize">{key.replace(/_/g, ' ')}</span>
                        <span className="w-2/3 text-on-surface">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-on-surface-variant italic">Spesifikasi tidak tersedia untuk produk ini.</p>
                )}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
