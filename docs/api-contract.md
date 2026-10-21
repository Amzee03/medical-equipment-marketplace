# API Contract — Medical Equipment Marketplace

> **Sumber kebenaran untuk bentuk (shape) response API.** Isi di bawah ini **wajib** diambil langsung dari kode `Resource` class / `Controller` yang sungguhan — bukan dari asumsi, dokumentasi lain, atau skema database. Dibuat untuk mencegah mismatch field name antara frontend & backend (lihat insiden Tahap 8.2: `token` vs `access_token`, `id_token` vs `credential`).

**Status:** ✅ Auth, Category, Product, Cart, Address, Checkout & Order — sudah diisi dari source code aktual (Tahap 8.5 closing).

---

## Cara Menjaga Dokumen Ini Tetap Akurat

- Setiap kali sebuah `Resource` class dibuat/diubah, **update bagian terkait di file ini di commit yang sama**.
- Isi harus **field name persis** seperti yang benar-benar dikembalikan (cek method `toArray()` di tiap Resource), bukan nama kolom database mentah kalau Resource me-rename/transform.
- Sertakan: method HTTP + path, auth yang dibutuhkan (publik/`auth:sanctum`/admin), contoh shape response sukses, dan field request (body) yang diharapkan untuk endpoint POST/PATCH/PUT.

---

## Auth (Tahap 7.1)

> Source: `app/Http/Controllers/Auth/AuthController.php` + `app/Http/Resources/UserResource.php`

### `UserResource` — shape dipakai di semua endpoint auth

**Skenario A — user tanpa Google:**
```json
{
  "id": 1,
  "name": "Budi Santoso",
  "email": "budi@example.com",
  "email_verified_at": "2026-09-22T03:32:04+00:00",
  "phone": null,
  "phone_verified_at": null,
  "role": "user",
  "has_google_linked": false,
  "ktp_status": null,
  "ktp_submitted_at": null,
  "created_at": "2026-09-22T03:32:04+00:00"
}
```

**Skenario B — user dengan Google linked:**
```json
{
  "id": 2,
  "name": "Budi Santoso",
  "email": "budi@gmail.com",
  "email_verified_at": "2026-09-22T03:32:04+00:00",
  "phone": null,
  "phone_verified_at": null,
  "role": "user",
  "google_id": true,
  "has_google_linked": true,
  "ktp_status": null,
  "ktp_submitted_at": null,
  "created_at": "2026-09-22T03:32:04+00:00"
}
```

> **`has_google_linked`**: selalu hadir, boolean `true`/`false`.  
> **`google_id`**: key ini **absen sama sekali** untuk user tanpa Google (bukan `null` — benar-benar tidak ada di response karena `$this->when(...)`). Ketika ada (user Google), nilainya `true` (bool cast dari ID string) — bukan ID aslinya. **Gunakan `has_google_linked` saja** di frontend untuk cek status Google linkage.  
> **`ktp_rejection_reason`**: key ini **hanya muncul** jika `ktp_status === "rejected"` (conditional via `$this->when(...)`).

---

### POST `/api/auth/register`

**Auth:** Publik  
**Request body:**
```json
{
  "name": "Budi Santoso",
  "email": "budi@example.com",
  "password": "password123",
  "password_confirmation": "password123"
}
```

**Response 201 (sukses):**
```json
{
  "message": "Registrasi berhasil. Silakan cek email Anda untuk mendapatkan kode OTP."
}
```

> Tidak ada `token` atau `user` di response ini. Token diterbitkan setelah verifikasi OTP.

---

### POST `/api/auth/verify-email-otp`

**Auth:** Publik  
**Request body:**
```json
{
  "email": "budi@example.com",
  "otp": "123456"
}
```

**Response 200 (sukses):**
```json
{
  "message": "Email berhasil diverifikasi.",
  "token": "1|xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "user": { "...UserResource..." }
}
```

> ⚠️ Field token adalah **`token`**, bukan `access_token`. (Dikonfirmasi dari insiden Tahap 8.2.)

**Response 422 — OTP kedaluwarsa:**
```json
{ "message": "Kode OTP sudah kedaluwarsa atau tidak ditemukan. Silakan daftar ulang." }
```

**Response 422 — OTP salah:**
```json
{
  "message": "Kode OTP tidak valid.",
  "errors": { "otp": ["Kode OTP yang Anda masukkan salah."] }
}
```

---

### POST `/api/auth/login`

**Auth:** Publik  
**Request body:**
```json
{
  "email": "budi@example.com",
  "password": "password123"
}
```

**Response 200 (sukses):**
```json
{
  "message": "Login berhasil.",
  "token": "1|xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "user": { "...UserResource..." }
}
```

> ⚠️ Field token adalah **`token`**, bukan `access_token`.

**Response 401 — email/password salah:**
```json
{ "message": "Email atau password salah." }
```

**Response 401 — akun Google (tidak punya password):**
```json
{ "message": "Akun ini terdaftar via Google. Silakan login menggunakan Google." }
```

**Response 403 — email belum diverifikasi:**
```json
{ "message": "Email Anda belum diverifikasi. Silakan cek email untuk kode OTP." }
```

---

### POST `/api/auth/google`

**Auth:** Publik  
**Request body:**
```json
{
  "id_token": "<Google ID token dari GSI callback>"
}
```

> ⚠️ Field request adalah **`id_token`**, bukan `credential`. (Dikonfirmasi dari insiden Tahap 8.2.)

**Response 200 (sukses):**
```json
{
  "message": "Login dengan Google berhasil.",
  "token": "1|xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "user": { "...UserResource..." }
}
```

**Response 401 — token Google tidak valid/kedaluwarsa:**
```json
{ "message": "Token Google tidak valid atau sudah kedaluwarsa." }
```

**Response 401 — audience tidak cocok dengan GOOGLE_CLIENT_ID:**
```json
{ "message": "Token Google tidak ditujukan untuk aplikasi ini." }
```

**Response 401 — email Google belum terverifikasi:**
```json
{ "message": "Email Google Anda belum terverifikasi." }
```

---

### POST `/api/auth/logout`

**Auth:** `auth:sanctum` (Bearer token wajib)  
**Response 200:**
```json
{ "message": "Logout berhasil." }
```

---

### GET `/api/auth/me`

**Auth:** `auth:sanctum` (Bearer token wajib)  
**Response 200:**
```json
{
  "user": { "...UserResource..." }
}
```

---

## Category (Tahap 7.2)

> Source: `app/Http/Controllers/Api/CategoryController.php` + `app/Http/Resources/CategoryResource.php`

### `CategoryResource` — shape

```json
{
  "id": 1,
  "name": "Alat Diagnostik",
  "slug": "alat-diagnostik",
  "description": "Peralatan untuk keperluan diagnosis medis.",
  "status": "active",
  "created_at": "2026-09-22T03:32:04+00:00",
  "updated_at": "2026-09-22T03:32:04+00:00"
}
```

---

### GET `/api/categories`

**Auth:** Publik  
**Keterangan:** Hanya mengembalikan kategori dengan `status = "active"`, diurutkan by `name` ASC. Tidak dipaginasi.

**Response 200:**
```json
{
  "data": [
    { "...CategoryResource..." },
    { "...CategoryResource..." }
  ]
}
```

> Response adalah **flat array** di key `data` — tidak ada `meta` atau `links`.

---

## Product (Tahap 7.2)

> Source: `app/Http/Controllers/Api/ProductController.php` + `app/Http/Resources/ProductResource.php` + `app/Http/Resources/ProductImageResource.php`

### `ProductImageResource` — shape

```json
{
  "id": 1,
  "product_id": 10,
  "url": "http://localhost:8000/storage/products/image.jpg",
  "path": "products/image.jpg",
  "is_primary": true,
  "sort_order": 1
}
```

> **`url`**: dihasilkan dari `Storage::disk('public')->url($this->path)` — bukan path mentah.

---

### `ProductResource` — shape lengkap

```json
{
  "id": 10,
  "category_id": 1,
  "category": { "...CategoryResource..." },
  "name": "Ventilator ICU Pro",
  "slug": "ventilator-icu-pro",
  "sku": "VNT-ICU-001",
  "description": "Ventilator untuk pasien ICU.",
  "function": "Membantu pernapasan pasien kritis.",
  "brand": "Philips",
  "model": "V60",
  "specifications": { "berat": "12kg", "dimensi": "40x30x50cm" },
  "condition": "baru",
  "purchase_available": true,
  "sale_price": "45000000.00",
  "stock_purchase": 5,
  "rental_available": true,
  "rental_price_daily": "500000.00",
  "rental_price_weekly": "3000000.00",
  "rental_price_monthly": "10000000.00",
  "min_rental_days": 1,
  "max_rental_days": 365,
  "shipping_owner_delivery": true,
  "shipping_express": true,
  "shipping_regular": true,
  "shipping_pickup": false,
  "status": "active",
  "available_units_count": 3,
  "images": [
    { "...ProductImageResource..." }
  ],
  "created_at": "2026-09-22T03:32:04+00:00",
  "updated_at": "2026-09-22T03:32:04+00:00"
}
```

> **`category`**: hanya muncul jika relasi di-eager load (`with('category')`). Di endpoint list & show publik, selalu ada.  
> **`available_units_count`**: hanya muncul jika relasi `equipmentUnits` di-eager load. Di endpoint `GET /api/products/{slug}` (show) selalu ada; di `GET /api/products` (index) **tidak ada**.  
> **`images`**: hanya muncul jika relasi `images` di-eager load. Di list & show publik, selalu ada.  
> **`condition`**: enum — nilai valid: `"baru"` | `"bekas_baik"` | `"perlu_pemeriksaan"`. Default DB: `"baru"`. (Dikonfirmasi dari migration & tinker audit Tahap 8.2.)  
> **`specifications`**: tipe JSON/object (JSONB di PostgreSQL), bisa `null`. Shape bergantung pada data masing-masing produk.  
> **`sale_price`**, **`stock_purchase`**, **`rental_price_*`**, **`min/max_rental_days`**: semua nullable di DB — bisa `null` jika produk tidak mendukung mode tersebut.

---

### GET `/api/products`

**Auth:** Publik  
**Query params:**

| Param | Tipe | Keterangan |
|---|---|---|
| `category_id` | integer | Filter by kategori |
| `q` | string | Full-text search ILIKE ke `name`, `description`, `function`, `brand`, `model` |
| `min_price` | numeric | Harga minimum (`sale_price` OR `rental_price_daily`) |
| `max_price` | numeric | Harga maksimum (`sale_price` OR `rental_price_daily`) |
| `purchase_available` | boolean | Jika `true`, filter hanya produk bisa dibeli |
| `rental_available` | boolean | Jika `true`, filter hanya produk bisa disewa |
| `sort` | string | `name_asc` \| `name_desc` \| `price_asc` \| `price_desc` \| `newest` (default: `newest`) |

**Response 200:**
```json
{
  "data": [
    { "...ProductResource (tanpa available_units_count)..." }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 5,
    "per_page": 15,
    "total": 72
  }
}
```

> Paginasi: **15 item per halaman**. Tidak ada key `links` — hanya `meta`.  
> `available_units_count` **tidak ada** di response list (relasi `equipmentUnits` tidak di-load di `index()`).

---

### GET `/api/products/{slug}`

**Auth:** Publik  
**Param route:** `slug` (string) — bukan `id` integer.

**Response 200:**
```json
{
  "data": { "...ProductResource lengkap (termasuk available_units_count & images)..." }
}
```

> Eager loads: `category`, `images` (sorted: `is_primary DESC`, `sort_order ASC`), `equipmentUnits` (untuk `available_units_count`).  
> **Response 404** jika slug tidak ditemukan atau `status` bukan `active`.

---

### GET `/api/products/{id}/availability`

**Auth:** Publik  
**Param route:** `id` (integer)  
**Query params (semua wajib):**

| Param | Format | Validasi |
|---|---|---|
| `start_date` | `Y-m-d` | `required`, `after_or_equal:today` |
| `end_date` | `Y-m-d` | `required`, `after_or_equal:start_date` |

**Response 200 (sukses):**
```json
{
  "data": {
    "available": true,
    "available_units_count": 3
  }
}
```

> **`available`**: boolean — `true` jika ada ≥ 1 unit yang tidak konflik di periode tersebut.  
> **`available_units_count`**: jumlah unit tersedia di periode tersebut (dari `RentalAvailabilityService::checkAvailability()`).  
> **Response 422** jika `rental_available = false`: `{ "message": "Produk tidak tersedia untuk disewa." }`

---

## Cart (Tahap 7.3)

> Source: `app/Http/Controllers/Api/CartController.php` + `app/Http/Resources/CartResource.php` + `app/Http/Resources/CartItemResource.php`

### `CartItemResource` — shape

```json
{
  "id": 1,
  "cart_id": 1,
  "product": { "...ProductResource..." },
  "type": "rental",
  "quantity": 1,
  "rental_start_date": "2026-10-12",
  "rental_end_date": "2026-10-19",
  "rental_pricing_tier": "weekly",
  "rental_price_breakdown": {
    "tier_used": "weekly",
    "price_per_unit": 3000000,
    "days": 8,
    "total_price": 3000000
  },
  "available_units_count": 5
}
```
> **`rental_start_date`**, **`rental_end_date`**, **`rental_pricing_tier`**: format `Y-m-d` atau string enum, nilainya `null` jika `type === 'purchase'`.
> **`rental_price_breakdown`**, **`available_units_count`**: hanya dikembalikan jika `type === 'rental'`, dihitung secara real-time. Jika `purchase`, key ini absen.

---

### GET `/api/cart`

**Auth:** `auth:sanctum` (Bearer token wajib)
**Response 200:**
```json
{
  "data": {
    "id": 1,
    "items": [
      { "...CartItemResource..." }
    ]
  }
}
```

---

### POST `/api/cart/items`

**Auth:** `auth:sanctum` (Bearer token wajib)
**Request body:**
```json
{
  "product_id": 10,
  "type": "rental",
  "quantity": 1,
  "rental_start_date": "2026-10-12",
  "rental_end_date": "2026-10-19"
}
```
> `rental_start_date` dan `rental_end_date` (format `Y-m-d`) wajib jika `type` adalah `"rental"`. Jika `"purchase"`, abaikan atau set `null`.

**Response 200 (sukses):**
```json
{
  "message": "Item berhasil ditambahkan ke keranjang."
}
```

**Response 422 — type purchase:**
- `{"message": "Produk tidak tersedia untuk dibeli."}`
- `{"message": "Stok pembelian tidak mencukupi."}`
- `{"message": "Total kuantitas di keranjang melebihi stok yang ada."}`

**Response 422 — type rental:**
- `{"message": "Produk tidak tersedia untuk disewa."}`
- `{"message": "Durasi sewa minimal adalah {min} hari."}`
- `{"message": "Durasi sewa maksimal adalah {max} hari."}`
- `{"message": "Unit tidak mencukupi untuk periode yang dipilih."}` (Exception dari check availability)

---

## Checkout & Order (Tahap 7.4)

### GET `/api/addresses`
**Auth:** `auth:sanctum` (Bearer token wajib)
**Response 200:**
```json
{
  "data": [
    {
      "id": 1,
      "label": "Rumah",
      "recipient_name": "Budi",
      "phone": "08123456789",
      "full_address": "Jl. Kemerdekaan No 45",
      "city": "Jakarta Pusat",
      "province": "DKI Jakarta",
      "postal_code": "10110",
      "is_default": true,
      "created_at": "2026-10-05T00:00:00.000000Z",
      "updated_at": "2026-10-05T00:00:00.000000Z"
    }
  ]
}
```

### POST `/api/addresses`
**Auth:** `auth:sanctum`
**Request body:**
```json
{
  "label": "Rumah",
  "recipient_name": "Budi",
  "phone": "08123456789",
  "full_address": "Jl. Kemerdekaan No 45",
  "city": "Jakarta Pusat",
  "province": "DKI Jakarta",
  "postal_code": "10110",
  "is_default": true
}
```
**Response 201:**
```json
{
  "message": "Alamat berhasil ditambahkan.",
  "data": { "...AddressResource..." }
}
```

### PATCH `/api/addresses/{id}`
**Auth:** `auth:sanctum`
**Request body:** sama dengan POST (`is_default` opsional boolean).
**Response 200:**
```json
{
  "message": "Alamat berhasil diperbarui.",
  "data": { "...AddressResource..." }
}
```

### DELETE `/api/addresses/{id}`
**Auth:** `auth:sanctum`
**Response 200:**
```json
{
  "message": "Alamat berhasil dihapus."
}
```

---

### POST `/api/checkout`
> Source: `app/Http/Controllers/Api/CheckoutController.php` + `app/Http/Requests/Checkout/StoreCheckoutRequest.php`

**Auth:** `auth:sanctum` (Bearer token wajib)

**Request body:**
```json
{
  "address_id": 1,
  "shipping_method": "express",
  "rental_agreement_accepted": true
}
```
> **`address_id`**: integer, wajib. Harus ada di tabel `addresses` dan milik user yang sedang login (`user_id`).  
> **`shipping_method`**: string, wajib. Opsi yang didukung: `owner_delivery`, `express`, `regular`, `pickup`. Semua produk di dalam keranjang harus mendukung metode ini (`shipping_owner_delivery`, `shipping_express`, `shipping_regular`, `shipping_pickup`).  
> **`rental_agreement_accepted`**: boolean, opsional/sometimes. Wajib bernilai `true` jika di dalam keranjang terdapat minimal satu item bertipe `rental`. Jika hanya pembelian (`purchase`), boleh diabaikan atau `false`.

**Response 201 (Sukses):**
```json
{
  "message": "Checkout berhasil.",
  "payment": {
    "id": 1,
    "amount": 2500000,
    "snap_token": "dummy_snap_token_1",
    "redirect_url": "https://app.sandbox.midtrans.com/snap/v2/vtweb/dummy_snap_token_1"
  },
  "orders": [
    {
      "id": 1,
      "user_id": 1,
      "payment_id": 1,
      "order_number": "ORD-R-1729500000-123",
      "order_type": "rental",
      "status": "pending_payment",
      "subtotal": "2500000.00",
      "shipping_cost": "0.00",
      "total": "2500000.00",
      "shipping_method": "express",
      "address_id": 1,
      "shipping_recipient_name": "Budi",
      "shipping_phone": "08123456789",
      "shipping_full_address": "Jl. Kemerdekaan No 45",
      "shipping_city": "Jakarta Pusat",
      "shipping_province": "DKI Jakarta",
      "shipping_postal_code": "10110",
      "cancelled_at": null,
      "cancelled_by": null,
      "cancellation_reason": null,
      "created_at": "2026-10-21T07:53:14.000000Z",
      "updated_at": "2026-10-21T07:53:14.000000Z"
    }
  ]
}
```

**Response 422 (Error Validasi / Business Rule — pesan persis dari kode):**
- **Keranjang belanja kosong:**
  ```json
  {
    "message": "Keranjang belanja kosong."
  }
  ```
- **Persetujuan sewa belum dicentang (ada item rental):**
  ```json
  {
    "message": "Persetujuan sewa wajib dicentang.",
    "errors": {
      "rental_agreement_accepted": [
        "Persetujuan sewa wajib dicentang."
      ]
    }
  }
  ```
- **Metode pengiriman tidak didukung oleh produk di keranjang:**
  ```json
  {
    "message": "Produk {Product Name} tidak mendukung metode pengiriman yang dipilih.",
    "errors": {
      "shipping_method": [
        "Produk {Product Name} tidak mendukung metode pengiriman yang dipilih."
      ]
    }
  }
  ```
- **Stok pembelian produk tidak mencukupi:**
  ```json
  {
    "message": "Stok {Product Name} tidak mencukupi untuk pembelian."
  }
  ```
- **Unit sewa tidak tersedia / jadwal bertabrakan:**
  ```json
  {
    "message": "Gagal mengalokasikan unit spesifik untuk {Product Name} (tidak mencukupi atau sudah dipesan orang lain)."
  }
  ```
- **Alamat tidak ditemukan atau bukan milik user:**
  ```json
  {
    "message": "The selected address id is invalid.",
    "errors": {
      "address_id": [
        "The selected address id is invalid."
      ]
    }
  }
  ```
- **Metode pengiriman tidak valid:**
  ```json
  {
    "message": "The selected shipping method is invalid.",
    "errors": {
      "shipping_method": [
        "The selected shipping method is invalid."
      ]
    }
  }
  ```

---

### GET `/api/orders`
> Source: `app/Http/Controllers/Api/OrderController.php` + `app/Http/Resources/OrderResource.php`

**Auth:** `auth:sanctum` (Bearer token wajib)

**Query Parameters (opsional):**
- `order_type`: string (`purchase` | `rental`)
- `status`: string (misal: `pending_payment`, `paid`, `active`, dll.)
- `page`: integer (paginasi: 15 item per halaman)

**Response 200 (Sukses):**
```json
{
  "data": [
    {
      "id": 1,
      "user_id": 1,
      "payment_id": 1,
      "order_number": "ORD-R-1729500000-123",
      "order_type": "rental",
      "status": "pending_payment",
      "subtotal": "2500000.00",
      "shipping_cost": "0.00",
      "total": "2500000.00",
      "shipping_method": "express",
      "address_id": 1,
      "shipping_recipient_name": "Budi",
      "shipping_phone": "08123456789",
      "shipping_full_address": "Jl. Kemerdekaan No 45",
      "shipping_city": "Jakarta Pusat",
      "shipping_province": "DKI Jakarta",
      "shipping_postal_code": "10110",
      "cancelled_at": null,
      "cancelled_by": null,
      "cancellation_reason": null,
      "created_at": "2026-10-21T07:53:14.000000Z",
      "updated_at": "2026-10-21T07:53:14.000000Z",
      "order_items": [
        {
          "id": 1,
          "order_id": 1,
          "product_id": 5,
          "quantity": 1,
          "unit_price": "2500000.00",
          "subtotal": "2500000.00",
          "created_at": "2026-10-21T07:53:14.000000Z",
          "updated_at": "2026-10-21T07:53:14.000000Z",
          "product": {
            "id": 5,
            "name": "Oxygen Concentrator 5L",
            "slug": "oxygen-concentrator-5l",
            "brand": "Philips",
            "category_id": 2,
            "sku": "OXY-001",
            "description": "Deskripsi produk...",
            "specs": "Spesifikasi produk...",
            "purchase_available": true,
            "rental_available": true,
            "sale_price": "12000000.00",
            "daily_rental_rate": "150000.00",
            "weekly_rental_rate": "900000.00",
            "monthly_rental_rate": "2500000.00",
            "stock_purchase": 5,
            "stock_rental": 3,
            "status": "active",
            "shipping_owner_delivery": true,
            "shipping_express": true,
            "shipping_regular": true,
            "shipping_pickup": true,
            "created_at": "2026-10-21T07:00:00.000000Z",
            "updated_at": "2026-10-21T07:00:00.000000Z"
          }
        }
      ]
    }
  ],
  "links": {
    "first": "http://localhost:8000/api/orders?page=1",
    "last": "http://localhost:8000/api/orders?page=1",
    "prev": null,
    "next": null
  },
  "meta": {
    "current_page": 1,
    "from": 1,
    "last_page": 1,
    "path": "http://localhost:8000/api/orders",
    "per_page": 15,
    "to": 1,
    "total": 1
  }
}
```

---

### GET `/api/orders/{id}`
> Source: `app/Http/Controllers/Api/OrderController.php` + `app/Http/Resources/OrderResource.php`

**Auth:** `auth:sanctum` (Bearer token wajib)

**Response 200 (Sukses):**
```json
{
  "data": {
    "id": 1,
    "user_id": 1,
    "payment_id": 1,
    "order_number": "ORD-R-1729500000-123",
    "order_type": "rental",
    "status": "pending_payment",
    "subtotal": "2500000.00",
    "shipping_cost": "0.00",
    "total": "2500000.00",
    "shipping_method": "express",
    "address_id": 1,
    "shipping_recipient_name": "Budi",
    "shipping_phone": "08123456789",
    "shipping_full_address": "Jl. Kemerdekaan No 45",
    "shipping_city": "Jakarta Pusat",
    "shipping_province": "DKI Jakarta",
    "shipping_postal_code": "10110",
    "cancelled_at": null,
    "cancelled_by": null,
    "cancellation_reason": null,
    "created_at": "2026-10-21T07:53:14.000000Z",
    "updated_at": "2026-10-21T07:53:14.000000Z",
    "payment": {
      "id": 1,
      "invoice_number": "INV-1729500000-1234",
      "user_id": 1,
      "payment_gateway": "midtrans",
      "gateway_transaction_id": null,
      "payment_method": null,
      "amount": "2500000.00",
      "status": "pending",
      "paid_at": null,
      "raw_response": null,
      "created_at": "2026-10-21T07:53:14.000000Z",
      "updated_at": "2026-10-21T07:53:14.000000Z"
    },
    "order_items": [
      {
        "id": 1,
        "order_id": 1,
        "product_id": 5,
        "quantity": 1,
        "unit_price": "2500000.00",
        "subtotal": "2500000.00",
        "created_at": "2026-10-21T07:53:14.000000Z",
        "updated_at": "2026-10-21T07:53:14.000000Z",
        "product": {
          "id": 5,
          "name": "Oxygen Concentrator 5L",
          "slug": "oxygen-concentrator-5l",
          "brand": "Philips",
          "category_id": 2,
          "sku": "OXY-001",
          "description": "Deskripsi produk...",
          "specs": "Spesifikasi produk...",
          "purchase_available": true,
          "rental_available": true,
          "sale_price": "12000000.00",
          "daily_rental_rate": "150000.00",
          "weekly_rental_rate": "900000.00",
          "monthly_rental_rate": "2500000.00",
          "stock_purchase": 5,
          "stock_rental": 3,
          "status": "active",
          "shipping_owner_delivery": true,
          "shipping_express": true,
          "shipping_regular": true,
          "shipping_pickup": true,
          "created_at": "2026-10-21T07:00:00.000000Z",
          "updated_at": "2026-10-21T07:00:00.000000Z"
        },
        "rental_item": {
          "id": 1,
          "order_item_id": 1,
          "equipment_unit_id": 7,
          "start_date": "2026-10-25",
          "end_date": "2026-11-25",
          "rental_due_date": "2026-11-25",
          "actual_return_date": null,
          "late_days": 0,
          "late_fee": "0.00",
          "condition_at_return": null,
          "rental_status": "awaiting_ktp_verification",
          "created_at": "2026-10-21T07:53:14.000000Z",
          "updated_at": "2026-10-21T07:53:14.000000Z",
          "equipment_unit": {
            "id": 7,
            "product_id": 5,
            "serial_number": "SN-OXY-007",
            "status": "available",
            "condition": "baik",
            "notes": null,
            "created_at": "2026-10-21T07:00:00.000000Z",
            "updated_at": "2026-10-21T07:00:00.000000Z"
          }
        }
      }
    ]
  }
}
```

**Response 403 (Bukan Milik User):**
```json
{
  "message": "Anda tidak memiliki akses ke pesanan ini."
}
```

**Response 404 (Pesanan Tidak Ditemukan):**
```json
{
  "message": "No query results for model [App\\Models\\Order] {id}"
}
```

---

### POST `/api/orders/{id}/cancel`
> Source: `app/Http/Controllers/Api/OrderController.php` + `app/Services/OrderCancellationService.php`

**Auth:** `auth:sanctum` (Bearer token wajib)

**Request body:**
```json
{
  "cancellation_reason": "Berubah pikiran"
}
```
> **`cancellation_reason`**: string, wajib.

**Response 200 (Sukses):**
```json
{
  "message": "Permintaan pembatalan berhasil diproses.",
  "data": {
    "id": 1,
    "user_id": 1,
    "payment_id": 1,
    "order_number": "ORD-R-1729500000-123",
    "order_type": "rental",
    "status": "cancelled",
    "subtotal": "2500000.00",
    "shipping_cost": "0.00",
    "total": "2500000.00",
    "shipping_method": "express",
    "address_id": 1,
    "shipping_recipient_name": "Budi",
    "shipping_phone": "08123456789",
    "shipping_full_address": "Jl. Kemerdekaan No 45",
    "shipping_city": "Jakarta Pusat",
    "shipping_province": "DKI Jakarta",
    "shipping_postal_code": "10110",
    "cancelled_at": "2026-10-21T08:00:00.000000Z",
    "cancelled_by": 1,
    "cancellation_reason": "Berubah pikiran",
    "created_at": "2026-10-21T07:53:14.000000Z",
    "updated_at": "2026-10-21T08:00:00.000000Z"
  }
}
```
> **Catatan Alur Pembatalan:**
> - Jika status order adalah `pending_payment`, `paid`, `awaiting_ktp_verification`, atau `confirmed`, status langsung berubah menjadi `cancelled`. Unit rental yang terkait langsung terlepas dan kembali `available`.
> - Jika status order adalah `processing`, status berubah menjadi `cancellation_requested` (menunggu persetujuan admin).

**Response 403 (Bukan Milik User):**
```json
{
  "message": "Anda tidak memiliki akses ke pesanan ini."
}
```

**Response 422 (Error Validasi / Business Rule):**
- **Field alasan tidak diisi:**
  ```json
  {
    "message": "The cancellation reason field is required.",
    "errors": {
      "cancellation_reason": [
        "The cancellation reason field is required."
      ]
    }
  }
  ```
- **Pesanan pada tahap yang tidak dapat dibatalkan (`shipped`, `active`, `completed`, `cancelled`, `awaiting_return`, `overdue`, `returned`):**
  ```json
  {
    "message": "Pesanan tidak dapat dibatalkan pada tahap ini. Silakan hubungi layanan pelanggan atau ajukan komplain."
  }
  ```
- **Status pesanan tidak valid untuk pembatalan:**
  ```json
  {
    "message": "Status pesanan tidak valid untuk pembatalan."
  }
  ```

**Response 500 (Server Error):**
```json
{
  "message": "Gagal membatalkan pesanan."
}
```

---

## Status Enums Reference

### `orders.status`
- **Saat Checkout Pertama Dibuat:** selalu `'pending_payment'`.
- **Nilai Status Order Tipe `purchase`:**
  - `'pending_payment'`: Menunggu pembayaran via payment gateway.
  - `'paid'`: Pembayaran berhasil diverifikasi.
  - `'processing'`: Penjual sedang menyiapkan barang.
  - `'shipped'`: Barang sedang dalam pengiriman.
  - `'completed'`: Barang telah diterima pembeli.
  - `'cancelled'`: Pesanan dibatalkan (oleh user atau admin).
  - `'cancellation_requested'`: Pembatalan diajukan oleh user saat status `processing` dan menunggu review admin.
- **Nilai Status Order Tipe `rental`:**
  - `'pending_payment'`: Menunggu pembayaran via payment gateway.
  - `'paid'`: Pembayaran berhasil diverifikasi.
  - `'awaiting_ktp_verification'`: Menunggu review verifikasi KTP penyewa oleh admin.
  - `'confirmed'`: Pesanan rental terkonfirmasi (KTP disetujui / user sudah verified).
  - `'active'`: Masa sewa sedang berlangsung (unit sudah di tangan penyewa).
  - `'awaiting_return'`: Menjelang akhir masa sewa / dalam proses pengembalian unit.
  - `'overdue'`: Masa sewa telah lewat jatuh tempo dan unit belum dikembalikan.
  - `'returned'`: Unit telah dikembalikan ke pemilik/gudang.
  - `'completed'`: Transaksi sewa selesai (unit dicek, denda/kerusakan diselesaikan).
  - `'cancelled'`: Pesanan dibatalkan (oleh user atau ditolak saat review KTP).
  - `'cancellation_requested'`: Pembatalan diajukan saat pesanan sedang diproses.

### `rental_items.rental_status`
- **Saat Checkout Pertama Dibuat:**
  - `'confirmed'` jika KTP user saat checkout sudah `'approved'`.
  - `'awaiting_ktp_verification'` jika KTP user belum `'approved'` (`null`, `'pending'`, atau `'rejected'`). Unit tetap ter-booking di periode sewa tersebut sehingga tidak dapat diambil user lain.
- **Seluruh Nilai Status yang Valid (PostgreSQL DB constraint):**
  - `'awaiting_ktp_verification'`
  - `'confirmed'`
  - `'active'`
  - `'awaiting_return'`
  - `'overdue'`
  - `'returned'`
  - `'completed'`

---

## Catatan

Dokumen ini adalah single source of truth untuk integrasi frontend dan backend. Jangan isi dari asumsi — selalu rujuk kode Resource/Controller aktual terlebih dahulu.