# Tahu Bakso Paang

Aplikasi jual Tahu Bakso Paang, merek Campur Sari (Next.js 14 + PWA, static export).
Pelanggan pesan tahu bakso per pcs dari katalog; admin warung mengelola menu,
pesanan, stok, dan rekap Excel. Data bersama (menu, akun, pesanan, pengaturan)
tersimpan di Firestore (proyek gudang-obat1, terpisah dari Absensi) supaya
pesanan dari HP mana pun langsung terlihat admin. Keranjang, favorit, dan sesi
login tetap di localStorage per perangkat.

> Dulu aplikasi ini adalah Gudang Obat (82 chemical). Data chemical lama sudah
> di-backup ke `~/workspace/backups/gudang-obat-chemicals-2026-12-03.json`.

## Harga & menu

- **Rp2.000/pcs** untuk keempat taso (Keju, Jamur, Mercon, Sosis — isi 4 per
  porsi). Bisa **Satuan** atau **Kemasan Vakum (Frozen)**, harga per pcs tetap.
- **Tahu Bakso Frozen (Kemasan Vakum, isi 10 pcs) — Rp20.000/pack.**
  ⚠️ Harga frozen ini ASUMSI (10 × Rp2.000), perlu konfirmasi user.
- Stok awal 100 per item (placeholder, admin bisa ubah di Kelola Menu).
- WA penjual: **6282220753165**. Alamat warung placeholder:
  "Purworejo, Jawa Tengah (alamat lengkap menyusul)".

## Fitur

- **Login 2 peran** — Admin (`admin` / `admin123`, bisa diganti di Pengaturan) dan
  Pelanggan (daftar akun sendiri di aplikasi). Tanpa login tidak bisa checkout.
- **Beranda pelanggan** — Hero banner promo, banner poster asli, chip kategori
  (Semua, Populer, Baru, Taso, Frozen Food), kartu menu 2 kolom dengan foto asli
  + tombol + bundar. Klik kartu membuka **halaman detail**: foto besar, pilih
  kemasan (Satuan / Kemasan Vakum), jumlah pcs, total harga, tombol
  "Tambah ke Keranjang" + favorit (hati).
- **Keranjang & checkout** — nama penerima, nomor HP, alamat pengiriman,
  pembayaran Tunai / Transfer / QRIS, nomor order `TB-YYYYMMDD-001`,
  konfirmasi via WhatsApp penjual. Pesanan langsung **Diproses** + stok
  berkurang otomatis dalam satu batch.
- **Riwayat pesanan pelanggan** — status Diproses → Selesai / Dibatalkan;
  batalkan mengembalikan stok.
- **Dashboard admin** — statistik pesanan & pemasukan hari ini, daftar pesanan
  terbaru (Selesai / Batalkan).
- **Kelola menu** — tambah/edit/hapus menu, ubah harga & stok, stok masuk.
- **Rekap Excel (admin)** — filter per tanggal + ekspor CSV (pemisah `;`, UTF-8
  BOM, langsung bisa dibuka di Excel). Kolom: Nama Item | Akun Pemesanan |
  Jumlah (qty + satuan + kemasan + subtotal).
- **Popup Informasi (⋮)** — deskripsi aplikasi, alamat, dan WhatsApp penjual.
- **PWA** — manifest + service worker `tahu-bakso-v1` (network-first untuk
  halaman), ikon logo Campur Sari.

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
