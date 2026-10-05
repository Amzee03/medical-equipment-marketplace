"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { useCart } from "@/hooks/useCart";
import { useAddresses, useCreateAddress } from "@/hooks/useAddresses";
import { useCheckout } from "@/hooks/useCheckout";
import { formatRupiah } from "@/lib/format";
import { Plus, Check, AlertCircle, Info, Shield, CheckCircle } from "lucide-react";
import { isAxiosError } from "axios";
import Link from "next/link";
import { AddressFormData } from "@/lib/api/addresses";

export default function CheckoutPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);
  const { data: cartResponse, isLoading: isCartLoading } = useCart();
  const { data: addresses, isLoading: isAddressesLoading } = useAddresses();
  const { mutate: createAddress, isPending: isCreatingAddress } = useCreateAddress();
  const { mutateAsync: submitCheckout, isPending: isSubmitting } = useCheckout();

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [selectedShipping, setSelectedShipping] = useState<string>("");
  const [isAgreementChecked, setIsAgreementChecked] = useState(false);
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<any>(null);

  const [newAddress, setNewAddress] = useState<AddressFormData>({
    label: "",
    recipient_name: "",
    phone: "",
    full_address: "",
    city: "",
    province: "",
    postal_code: "",
    is_default: false,
  });

  const cart = cartResponse || { id: 0, items: [] };
  const hasItems = cart.items && cart.items.length > 0;
  const hasRental = hasItems && cart.items.some((item) => item.type === "rental");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted && !user) {
      router.push("/login?redirect=/checkout");
    }
  }, [user, isMounted, router]);

  useEffect(() => {
    if (!isCartLoading && !hasItems && !successData) {
      router.push("/keranjang");
    }
  }, [isCartLoading, hasItems, router, successData]);

  // Set default address
  useEffect(() => {
    if (addresses && addresses.length > 0 && !selectedAddressId) {
      const defaultAddr = addresses.find((a) => a.is_default) || addresses[0];
      setSelectedAddressId(defaultAddr.id);
    }
  }, [addresses, selectedAddressId]);

  // Calculate intersection of shipping methods
  const availableShipping = useMemo(() => {
    if (!hasItems) return [];
    let methods = ["owner_delivery", "express", "regular", "pickup"];
    cart.items.forEach((item) => {
      const p = item.product;
      const supported: string[] = [];
      if (p.shipping_owner_delivery) supported.push("owner_delivery");
      if (p.shipping_express) supported.push("express");
      if (p.shipping_regular) supported.push("regular");
      if (p.shipping_pickup) supported.push("pickup");
      methods = methods.filter((m) => supported.includes(m));
    });
    return methods;
  }, [cart.items, hasItems]);

  useEffect(() => {
    if (availableShipping.length > 0 && !availableShipping.includes(selectedShipping)) {
      setSelectedShipping(availableShipping[0]);
    }
  }, [availableShipping, selectedShipping]);

  // Calculate Subtotal
  const subtotal = useMemo(() => {
    if (!hasItems) return 0;
    return cart.items.reduce((acc, item) => {
      if (item.type === "purchase") {
        return acc + (item.product.sale_price ? parseFloat(item.product.sale_price) : 0) * item.quantity;
      } else if (item.type === "rental" && item.rental_price_breakdown) {
        return acc + item.rental_price_breakdown.total_price * item.quantity;
      }
      return acc;
    }, 0);
  }, [cart.items, hasItems]);

  const total = subtotal; // Shipping is 0 for now

  if (!isMounted || isCartLoading || isAddressesLoading) {
    return <div className="container mx-auto px-4 py-8 text-center text-gray-500">Loading...</div>;
  }

  if (successData) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-2xl text-center">
        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-4">Checkout Berhasil!</h1>
        <p className="text-gray-600 mb-8">
          Pesanan Anda telah berhasil dibuat. Silakan selesaikan pembayaran Anda.
        </p>
        <div className="bg-gray-50 p-6 rounded-lg mb-8 text-left inline-block w-full max-w-md border border-gray-200">
          <p className="text-sm text-gray-500 mb-1">Total Pembayaran</p>
          <p className="text-2xl font-bold text-gray-900 mb-4">{formatRupiah(successData.payment.amount)}</p>
          <p className="text-sm text-gray-500 mb-1">Token Pembayaran (Midtrans Stub)</p>
          <code className="block bg-gray-100 p-2 rounded text-sm text-gray-800 break-all border border-gray-200">
            {successData.payment.snap_token}
          </code>
        </div>
        <div>
          <Link href="/pesanan">
            <button className="bg-blue-700 hover:bg-blue-800 text-white px-6 py-2 rounded-lg font-medium">
              Lihat Pesanan Saya
            </button>
          </Link>
        </div>
      </div>
    );
  }

  if (!hasItems) return null; // Redirected

  const handleCreateAddress = (e: React.FormEvent) => {
    e.preventDefault();
    createAddress(newAddress, {
      onSuccess: () => {
        setShowNewAddressForm(false);
        setNewAddress({ label: "", recipient_name: "", phone: "", full_address: "", city: "", province: "", postal_code: "", is_default: false });
      },
    });
  };

  const handleCheckout = async () => {
    setCheckoutError(null);
    if (!selectedAddressId) {
      setCheckoutError("Silakan pilih atau tambah alamat pengiriman.");
      return;
    }
    if (availableShipping.length === 0) {
      setCheckoutError("Produk-produk ini tidak bisa dikirim dengan metode yang sama. Silakan checkout terpisah.");
      return;
    }
    if (hasRental && !isAgreementChecked) {
      setCheckoutError("Persetujuan sewa wajib dicentang.");
      return;
    }

    try {
      const data = await submitCheckout({
        address_id: selectedAddressId,
        shipping_method: selectedShipping,
        ...(hasRental && { rental_agreement_accepted: isAgreementChecked })
      });
      setSuccessData(data);
    } catch (error: any) {
      if (isAxiosError(error) && error.response?.data?.message) {
        setCheckoutError(error.response.data.message);
      } else {
        setCheckoutError("Terjadi kesalahan yang tidak terduga.");
      }
    }
  };

  const shippingLabels: Record<string, string> = {
    owner_delivery: "Kurir Medis Khusus SariGuntur (Cold-Chain & Steril)",
    express: "Kargo Alat Kesehatan Prioritas (Instan / Same-Day)",
    regular: "Reguler",
    pickup: "Ambil Mandiri di Hub Gudang Farmasi Pusat SariGuntur"
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Checkout & Penyelesaian Pesanan</h1>
      
      {checkoutError && (
        <div className="mb-8 p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start">
          <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5" />
          <p>{checkoutError}</p>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 space-y-8">
          
          {/* Section 1: Alamat */}
          <section className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold flex items-center">
                <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center mr-3 text-sm">1</span>
                Alamat Pengiriman Faskes
              </h2>
              <button 
                onClick={() => setShowNewAddressForm(!showNewAddressForm)}
                className="text-sm font-medium text-blue-700 hover:text-blue-800 flex items-center"
              >
                <Plus className="w-4 h-4 mr-1" /> Tambah Alamat Baru
              </button>
            </div>

            {showNewAddressForm && (
              <form onSubmit={handleCreateAddress} className="mb-6 bg-gray-50 p-4 rounded-lg border border-gray-200 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Label Alamat (Contoh: Klinik, Rumah)</label>
                  <input required value={newAddress.label} onChange={e => setNewAddress({...newAddress, label: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Nama Penerima</label>
                  <input required value={newAddress.recipient_name} onChange={e => setNewAddress({...newAddress, recipient_name: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">No. HP</label>
                  <input required value={newAddress.phone} onChange={e => setNewAddress({...newAddress, phone: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium mb-1">Alamat Lengkap</label>
                  <textarea required value={newAddress.full_address} onChange={e => setNewAddress({...newAddress, full_address: e.target.value})} className="w-full border-gray-300 rounded p-2 border" rows={3}></textarea>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Kota</label>
                  <input required value={newAddress.city} onChange={e => setNewAddress({...newAddress, city: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Provinsi</label>
                  <input required value={newAddress.province} onChange={e => setNewAddress({...newAddress, province: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Kode Pos</label>
                  <input required value={newAddress.postal_code} onChange={e => setNewAddress({...newAddress, postal_code: e.target.value})} className="w-full border-gray-300 rounded p-2 border" />
                </div>
                <div className="md:col-span-2 flex items-center mt-2">
                  <input type="checkbox" id="is_default" checked={newAddress.is_default} onChange={e => setNewAddress({...newAddress, is_default: e.target.checked})} className="mr-2" />
                  <label htmlFor="is_default" className="text-sm">Jadikan Alamat Utama</label>
                </div>
                <div className="md:col-span-2 mt-2">
                  <button type="submit" disabled={isCreatingAddress} className="bg-blue-700 text-white px-4 py-2 rounded font-medium disabled:opacity-50">
                    {isCreatingAddress ? "Menyimpan..." : "Simpan Alamat"}
                  </button>
                  <button type="button" onClick={() => setShowNewAddressForm(false)} className="ml-4 text-gray-500 hover:text-gray-700 text-sm font-medium">Batal</button>
                </div>
              </form>
            )}

            {addresses && addresses.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map(addr => (
                  <div 
                    key={addr.id} 
                    onClick={() => setSelectedAddressId(addr.id)}
                    className={`border rounded-lg p-4 cursor-pointer transition-colors ${selectedAddressId === addr.id ? 'border-blue-500 bg-blue-50/50' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedAddressId === addr.id ? 'border-blue-600' : 'border-gray-400'}`}>
                          {selectedAddressId === addr.id && <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                        </div>
                        <span className="font-bold text-gray-900">{addr.label}</span>
                      </div>
                      {addr.is_default && <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded uppercase tracking-wider">Utama</span>}
                    </div>
                    <p className="text-sm font-medium text-gray-900 mt-3">{addr.recipient_name} ({addr.phone})</p>
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">{addr.full_address}, {addr.city}, {addr.province} {addr.postal_code}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-gray-500 border border-dashed border-gray-300 rounded-lg">
                Belum ada alamat tersimpan. Silakan tambah alamat baru.
              </div>
            )}
          </section>

          {/* Section 2: Metode Pengiriman */}
          <section className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="text-xl font-bold flex items-center mb-2">
              <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center mr-3 text-sm">2</span>
              Pilih Metode Pengiriman Terakreditasi
            </h2>
            <p className="text-sm text-gray-500 mb-6 pl-11">Armada dilengkapi sistem stabilisasi getaran dan standar penanganan instrumen presisi.</p>
            
            {availableShipping.length > 0 ? (
              <div className="space-y-3 pl-11">
                {availableShipping.map(method => (
                  <label key={method} onClick={() => setSelectedShipping(method)} className={`flex items-center justify-between p-4 border rounded-lg cursor-pointer ${selectedShipping === method ? 'border-blue-500 bg-blue-50/50' : 'border-gray-200 hover:border-gray-300'}`}>
                    <div className="flex items-center">
                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center mr-3 ${selectedShipping === method ? 'border-blue-600' : 'border-gray-400'}`}>
                        {selectedShipping === method && <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                      </div>
                      <span className="font-medium text-gray-900">{shippingLabels[method] || method}</span>
                    </div>
                    <span className="font-bold text-green-600">Gratis (Rp 0)</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="pl-11 p-4 bg-red-50 text-red-700 rounded border border-red-200">
                Produk-produk ini tidak bisa dikirim dengan metode yang sama. Silakan checkout terpisah.
              </div>
            )}
          </section>

          {/* Section 3: Rental Agreement (jika ada) */}
          {hasRental && (
            <section className="bg-white rounded-xl border border-blue-200 p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 px-3 py-1 bg-red-100 text-red-700 text-[10px] font-bold uppercase tracking-wider rounded-bl-lg">Wajib Disetujui</div>
              <h2 className="text-xl font-bold flex items-center mb-2">
                <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center mr-3 text-sm">3</span>
                Perjanjian Sewa Alat Medis
              </h2>
              <p className="text-sm text-gray-500 mb-6 pl-11">Sesuai Peraturan Menkes RI mengenai Tata Kelola Pinjam Pakai & Sewa Peralatan Kesehatan.</p>

              <div className="pl-11">
                <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-4 flex items-start">
                  <Info className="w-5 h-5 text-blue-500 mt-0.5 mr-3 flex-shrink-0" />
                  <p className="text-sm text-blue-900">
                    Terdapat <strong>item alat medis</strong> dalam mode rental pada pesanan Anda. Mohon konfirmasi kepatuhan standar penggunaan klinis.
                  </p>
                </div>

                <div className="mb-4">
                  <button 
                    type="button"
                    onClick={() => setShowAgreementModal(!showAgreementModal)}
                    className="text-sm font-medium text-blue-700 hover:underline flex items-center"
                  >
                    <Shield className="w-4 h-4 mr-1" /> Baca Selengkapnya Persyaratan Sewa
                  </button>
                  
                  {showAgreementModal && (
                    <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded text-xs text-gray-600 space-y-2 h-40 overflow-y-auto">
                      <p><strong>1. Penggunaan:</strong> Alat hanya boleh digunakan oleh tenaga kesehatan profesional yang memiliki izin resmi.</p>
                      <p><strong>2. Pemeliharaan:</strong> Penyewa wajib menjaga kebersihan dan sterilitas alat sesuai standar PPI rumah sakit.</p>
                      <p><strong>3. Kerusakan:</strong> Kerusakan akibat kelalaian (jatuh, tumpahan cairan, fluktuasi listrik tanpa UPS) menjadi tanggung jawab penuh penyewa. Klaim perbaikan akan ditagihkan terpisah dari biaya sewa.</p>
                      <p><strong>4. Keterlambatan:</strong> Keterlambatan pengembalian melewati batas periode sewa akan dikenakan denda harian sebesar tarif sewa harian berjalan + 10%.</p>
                    </div>
                  )}
                </div>

                <label className="flex items-start cursor-pointer group">
                  <div className="mt-0.5 mr-3 flex-shrink-0">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                      checked={isAgreementChecked}
                      onChange={(e) => setIsAgreementChecked(e.target.checked)}
                    />
                  </div>
                  <span className="text-sm text-gray-700 font-medium group-hover:text-gray-900">
                    Saya telah membaca, memahami, dan menyetujui seluruh klausul <strong className="text-gray-900">Perjanjian Sewa Alat Medis</strong>, Ketentuan Pengembalian Deposit, dan menjamin operasional unit dilakukan oleh tenaga terlatih/berwenang.
                  </span>
                </label>
              </div>
            </section>
          )}

        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-96">
          <div className="bg-white rounded-xl border border-gray-200 p-6 sticky top-24 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4 pb-4 border-b border-gray-100">Ringkasan Pesanan</h2>
            
            <div className="space-y-3 mb-4 max-h-60 overflow-y-auto pr-2">
              {cart.items.map(item => (
                <div key={item.id} className="flex justify-between items-start text-sm">
                  <div className="flex-1 pr-4">
                    <p className="font-medium text-gray-900 line-clamp-2">{item.product.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {item.type === "rental" ? "Sewa Aktif" : "Beli Baru"} &times; {item.quantity}
                    </p>
                  </div>
                  <p className="font-medium text-gray-900 whitespace-nowrap">
                    {item.type === "purchase" ? formatRupiah(parseFloat(item.product.sale_price || "0") * item.quantity) : formatRupiah((item.rental_price_breakdown?.total_price || 0) * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-3 py-4 border-y border-gray-100 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal Item</span>
                <span className="font-medium text-gray-900">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Ongkos Kirim</span>
                <span className="font-medium text-green-600">Rp 0</span>
              </div>
            </div>

            <div className="pt-4 flex justify-between items-center mb-6">
              <div>
                <span className="block text-xs text-gray-500 uppercase tracking-wider font-bold mb-1">Total Pembayaran</span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold text-blue-700">{formatRupiah(total)}</span>
              </div>
            </div>

            <button 
              onClick={handleCheckout}
              disabled={isSubmitting || (hasRental && !isAgreementChecked) || availableShipping.length === 0}
              className="w-full bg-blue-900 hover:bg-blue-950 text-white font-bold py-3.5 px-4 rounded-lg flex items-center justify-center transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Memproses..." : `Bayar Sekarang (${formatRupiah(total)})`}
            </button>
            <p className="text-[10px] text-gray-400 text-center mt-3 leading-relaxed">
              Dengan menekan Bayar Sekarang, transaksi faskes Anda diproses melalui gateway perbankan terakreditasi Bank Indonesia dan tunduk pada pakta integritas alkes SariGuntur Medical.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
