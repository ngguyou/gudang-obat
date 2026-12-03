# Gudang Obat

Toko gudang obat (Next.js 14 + PWA, static export). Pelanggan belanja obat per item
dari dashboard; admin gudang mengelola pesanan, stok obat, dan rekap Excel.
Semua data tersimpan di localStorage (tanpa Firebase).

## Fitur

- **Login 2 peran** — Admin (`admin` / `admin123`, bisa diganti di Pengaturan) dan
  Pelanggan (daftar akun sendiri di aplikasi). Tanpa login tidak bisa checkout.
- **Dashboard pelanggan** — Hero banner promo, chip kategori (Populer, Baru, Demam &
  Nyeri, Antibiotik, Vitamin, Batuk & Flu, Pencernaan, Lainnya), kartu obat 2 kolom
  dengan tombol + bundar. Klik kartu membuka **halaman detail obat**: harga besar,
  rating bintang, deskripsi, pilih kemasan (strip/botol/box), jumlah, tombol
  "Tambah ke Keranjang" + favorit (hati).
- **Keranjang & checkout** — nama, nomor HP, alamat/catatan, pembayaran
  Tunai / Transfer / QRIS, nomor order, konfirmasi via WhatsApp admin.
- **Riwayat pesanan pelanggan** — status Menunggu → Diproses → Selesai / Dibatalkan;
  pelanggan bisa membatalkan pesanan yang masih Menunggu.
- **Dashboard admin** — statistik pesanan & pemasukan hari ini, obat stok menipis;
  ubah status pesanan (stok berkurang otomatis saat dikonfirmasi, dikembalikan
  kalau pesanan yang sudah dikonfirmasi dibatalkan).
- **Kelola obat** — tambah/edit/hapus obat, ubah harga & stok, stok masuk.
- **Rekap Excel (admin)** — filter per tanggal + ekspor CSV (pemisah `;`, UTF-8 BOM,
  langsung bisa dibuka di Excel).
- **PWA** — manifest + service worker (network-first untuk halaman), ikon SVG.

## Data contoh

14 obat Indonesia dengan harga wajar (Paracetamol, Amoxicillin, Vitamin C, OBH,
Antasida, dll.) sudah terisi sebagai data contoh — tandai di `app/page.jsx`
(`OBAT_CONTOH`) dan bisa diubah admin lewat menu Kelola Obat. Semua data di
localStorage dengan key berawalan `gudang-obat-`.

## Menjalankan lokal

```bash
cd ~/workspace/nextjs-gudang-obat
npm install
npm run dev        # buka http://localhost:3000
npm run build      # hasil static di out/
```

Untuk melihat hasil build statis:

```bash
npx serve out/    # lalu buka alamat yang ditampilkan
```

Catatan: service worker hanya aktif lewat HTTP(S), bukan `file://`.
