# Dashboard Tahu Bakso Paang (Campur Sari)

Dashboard admin **tanpa login** untuk warung Tahu Bakso Paang — langsung terbuka
ke dashboard, tidak ada layar login sama sekali.

**MENGGANTIKAN aplikasi toko merah "Tahu Bakso Paang"** di repo
`ngguyou/gudang-obat` + proyek Vercel `gudangalfian`
(https://gudangalfian.vercel.app/) — bukan aplikasi terpisah.

## Gaya

Hijau Gojek `#00AA13` seperti aplikasi Lek Supi (bukan merah seperti toko lama):
header hijau gradien, kartu statistik, carousel ringkasan, menu cepat,
kartu putih, bottom nav, animasi masuk yang halus, PWA.

## Data

Baca real-time (`onSnapshot`) dari Firestore proyek **gudang-obat1** — data
yang SAMA dengan aplikasi toko/jualan:

- Koleksi `pesanan` — order toko (nomor `TB-YYYYMMDD-xxx`, pelanggan, items,
  total, status Diproses/Selesai/Dibatalkan)
- Koleksi `menu` — 5 menu Tahu Bakso (4 taso @ Rp2.000/pcs + Frozen
  Rp20.000/pack) dengan stok
- Koleksi `pengaturan` doc `utama` — nama toko, WA admin, alamat warung

Tidak ada localStorage untuk data pesanan/menu.

## Fitur

- **Beranda:** 4 kartu statistik (Pesanan hari ini, Omzet hari ini tanpa yang
  dibatalkan, Perlu diproses, Stok menipis < 10), carousel ringkasan, menu
  cepat, 5 pesanan terbaru.
- **Pesanan:** semua pesanan + filter tanggal dan filter status; tombol
  Selesai / Batalkan (batalkan mengembalikan stok, pola `writeBatch` yang sama
  seperti aplikasi toko).
- **Stok:** 5 menu dengan stok saat ini + tambah stok cepat (+10 / +50) dan
  input manual + Simpan.
- **Pengaturan:** ubah nama toko, nomor WA admin, alamat warung (simpan ke
  `pengaturan/utama`). Tidak ada pengaturan login/password.
- **PWA:** manifest "Dashboard Tahu Bakso Paang", theme `#00AA13`, service
  worker network-first untuk halaman (cache `dashboard-tahu-bakso-v1`).

## Perhatian — tanpa login

Siapa pun yang memegang link dashboard ini bisa melihat pesanan dan mengubah
status. Jangan sebarkan link sembarangan. (Keputusan user: tanpa login.)

## Build

```bash
npm install
npm run build   # Next.js 14.2.35, React 18.3.1, output: 'export'
```

## Catatan penggantian toko merah

- Dashboard TIDAK memakai foto-foto toko merah (`public/menu/*.jpg`,
  `public/poster-tahu-bakso-paang.jpg`) — satu-satunya aset yang dipakai ulang
  adalah logo Campur Sari (`public/logo-campur-sari.png`).
- File toko merah yang harus DIHAPUS dari repo saat push: 5 foto di
  `public/menu/` + `public/poster-tahu-bakso-paang.jpg`.
- Pengguna yang sudah install PWA toko merah akan menerima dashboard saat
  update (manifest + service worker diganti di URL yang sama).
- Tombol "Buka Toko" di Menu Cepat masih mengarah ke
  https://gudangalfian.vercel.app/ — setelah penggantian, URL itu adalah
  dashboard itu sendiri; sebaiknya tombol itu dihapus/diganti pada edit
  berikutnya.
