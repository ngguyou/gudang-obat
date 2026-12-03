'use client';
import { useEffect, useRef, useState } from 'react';
import { getDb } from '../lib/firebase';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  increment,
  writeBatch,
} from 'firebase/firestore';

/* ================= Kunci localStorage (hanya yang per perangkat) =================
   Data bersama (obat, akun, pesanan, pengaturan) kini di Firestore proyek
   "Gudang Obat" (gudang-obat1) supaya pesanan dari HP mana pun terlihat admin.
   Yang tetap di localStorage: keranjang, favorit, dan sesi login. */
const LS = {
  keranjang: 'gudang-obat-keranjang',
  favorit: 'gudang-obat-favorit',
  sesi: 'gudang-obat-sesi',
};

const KATEGORI = ['CHEMICAL'];
const SATUAN = ['strip', 'botol', 'box'];
const PEMBAYARAN = ['Tunai', 'Transfer', 'QRIS'];
const STOK_TIPIS = 10; // stok <= 10 dianggap menipis

/* ================= DATA CONTOH — bisa diubah admin lewat Kelola Obat ================= */
const OBAT_CONTOH = [
  { id: 'chem-01', nama: 'ACETONE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-02', nama: 'ACE FILLER', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-03', nama: 'ASAM CUKA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-04', nama: 'ASAM CUKA (GLACIAL)-DK', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-05', nama: 'BELSOFT 200', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-06', nama: 'BIOPERSOL KP', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-07', nama: 'BIOMEGAPAL PS 70', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-08', nama: 'BINDER PP', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-09', nama: 'CEROFIL KX-18', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-10', nama: 'CITRIT ACID', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-11', nama: 'CUSO4', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-12', nama: 'DEFOAMER PHD', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-13', nama: 'DEMINOL FEOK CONC', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-14', nama: 'DEMULGEN SA-LT', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-15', nama: 'DEXTROSE MONOHYDRATE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-16', nama: 'DYEFIX NCC NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-17', nama: 'ESKALET DA-FD', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-18', nama: 'ESKAPOL SN-FA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-19', nama: 'ESKASOFT AMZ-SP', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-20', nama: 'ESKAZYME DA CONC', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-21', nama: 'ESKAWET WN-LF', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-22', nama: 'ESKAWET WA-M 50', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-23', nama: 'ETHYL ACETAT', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-24', nama: 'FISSAT HP CONC I', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-25', nama: 'FIX 65 A', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-26', nama: 'FRONTAGE FB-3100', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-27', nama: 'GLISERIN', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-28', nama: 'H2O2 50%', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-29', nama: 'HYBLANCO BBU NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-30', nama: 'HYBRON ABC CONC', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-31', nama: 'HYBRON ODS POWDER', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-32', nama: 'LEUCHOPOR BAPB', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-33', nama: 'LIPOTOL SK-150', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-34', nama: 'LOCANIT WG', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-35', nama: 'LUXACID', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-36', nama: 'OXALIC ACID', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-37', nama: 'PERNAMUL 855 NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-38', nama: 'PRIMASTIFF MP', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-39', nama: 'PRIMABRITE PMS A1-R', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-40', nama: 'PVA 2488', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-41', nama: 'REMOVER GM', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-42', nama: 'RH-NB 685B-2C', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-43', nama: 'RUCOGEN SOP 200 NEW - ID', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-44', nama: 'RUCOGEN WBL', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-45', nama: 'RUCOGUARD AFR NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-46', nama: 'RUCOLASE HCC', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-47', nama: 'RUCOLIN CSM 500', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-48', nama: 'RUCO-PLAST HHL', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-49', nama: 'RUCORIT GUR NEW-ID', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-50', nama: 'RUCOSTAB OKN', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-51', nama: 'RUCOWET RDX 50', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-52', nama: 'RUCOWET VGO 50', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-53', nama: 'SERA QUEST C-BAM', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-54', nama: 'SILICONE AMZ-10', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-55', nama: 'SKY VDN NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-56', nama: 'SODA ASH', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-57', nama: 'SODIUM BIKARBONAT', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-58', nama: 'SODIUM HYDROSULFITE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-59', nama: 'SODIUM HYDROSULFITE HANSOL', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-60', nama: 'SODIUM NITRIT', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-61', nama: 'SODIUM SULPHATE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-62', nama: 'SOFNOL PE200W', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-63', nama: 'SOFTENER FLAKE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-64', nama: 'SOLIDOKOLL FC AM', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-65', nama: 'SOLUSOFT NUP LIQ', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-66', nama: 'STABIROL CPN', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-67', nama: 'STARBLITZ CA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-68', nama: 'STOCK WHITE 2 BV', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-69', nama: 'STOCK WHITE OL', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-70', nama: 'SUNSOLT LM-7', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-71', nama: 'SUNSOLT YKDB', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-72', nama: 'SUNVAC 05XT', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-73', nama: 'TERAPRINT AP', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-74', nama: 'TERAPRINT PN', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-75', nama: 'TERAPRINT RTA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-76', nama: 'TEXPORT D-580', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-77', nama: 'THICKENER MG-20', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-78', nama: 'TRIHAND NPE', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-79', nama: 'UREA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-80', nama: 'VEROLAN NBA', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-81', nama: 'VEROLAN NEW', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'chem-82', nama: 'ZDR 811', kategori: 'CHEMICAL', harga: 0, stok: 0, satuan: 'KG', deskripsi: '', populer: false, baru: false, rating: 0, ulasan: 0 },
];

const PENGATURAN_AWAL = {
  adminUser: 'admin',
  adminPass: 'admin123',
  namaToko: 'Gudang Obat',
  waAdmin: '6281234567890',
};

/* ================= Helper ================= */
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function saveJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}
function hariIni() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
function jamSekarang() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function rupiah(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
}
function fmtTanggal(iso) {
  if (!iso) return '-';
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}
function csvEscape(v) {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function unduhCSV(namaFile, isi) {
  const blob = new Blob(['\uFEFF' + isi], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const BADGE_STATUS = {
  Menunggu: 'badge-menunggu',
  Diproses: 'badge-diproses',
  Selesai: 'badge-selesai',
  Dibatalkan: 'badge-batal',
};

/* Pilihan kemasan per obat (seperti pilih ukuran): tiap kemasan punya harga
   sendiri dan "kali" = berapa unit stok yang dipakai per kemasan. */
function kemasanOptions(o) {
  if (!o) return [];
  if (o.satuan === 'KG')
    return [{ label: 'KG', kali: 1, harga: o.harga }];
  if (o.satuan === 'strip')
    return [
      { label: '1 strip', kali: 1, harga: o.harga },
      { label: '1 box (10 strip)', kali: 10, harga: o.harga * 9 },
    ];
  if (o.satuan === 'botol')
    return [
      { label: '1 botol', kali: 1, harga: o.harga },
      { label: '3 botol', kali: 3, harga: Math.round(o.harga * 2.8) },
    ];
  return [
    { label: '1 box', kali: 1, harga: o.harga },
    { label: '3 box', kali: 3, harga: Math.round(o.harga * 2.8) },
  ];
}

/* Ikon obat sederhana (kapsul) untuk gambar produk */
function IkonObat() {
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <g transform="rotate(-38 60 60)">
        <rect x="28" y="46" width="64" height="28" rx="14" fill="#ffffff" />
        <path d="M60 46h18a14 14 0 0 1 0 28H60z" fill="#16a34a" />
        <rect x="28" y="46" width="64" height="28" rx="14" stroke="#0b3d2e" strokeWidth="4" />
      </g>
      <circle cx="88" cy="30" r="10" fill="#ffffff" stroke="#0b3d2e" strokeWidth="3" />
      <circle cx="34" cy="88" r="7" fill="#ffffff" stroke="#0b3d2e" strokeWidth="3" />
    </svg>
  );
}

function bintang(rating) {
  const penuh = Math.round(rating || 0);
  return '★'.repeat(penuh) + '☆'.repeat(Math.max(0, 5 - penuh));
}

export default function Home() {
  const [ready, setReady] = useState(false);
  const [errFb, setErrFb] = useState(''); // pesan bila Firebase tidak bisa dijangkau
  const seedObatRef = useRef(false); // cegah seed obat contoh berulang
  const [user, setUser] = useState(null); // { username, nama, peran: 'admin' | 'pelanggan' }
  const [obat, setObat] = useState([]);
  const [akun, setAkun] = useState([]);
  const [pesanan, setPesanan] = useState([]);
  const [keranjang, setKeranjang] = useState([]); // [{ id, kemasanIdx, qty }]
  const [favorit, setFavorit] = useState([]); // [obatId]
  const [pengaturan, setPengaturan] = useState(PENGATURAN_AWAL);

  // Detail obat (halaman detail saat kartu diklik)
  const [detailId, setDetailId] = useState(null);
  const [detailKemasan, setDetailKemasan] = useState(0);
  const [detailQty, setDetailQty] = useState(1);

  // Tab: pelanggan = katalog | keranjang | pesanan ; admin = dashboard | pesanan | obat | rekap | pengaturan
  const [tab, setTab] = useState('katalog');

  // Auth
  const [modeAuth, setModeAuth] = useState('login'); // login | daftar
  const [peranLogin, setPeranLogin] = useState('pelanggan'); // pelanggan | admin
  const [fNama, setFNama] = useState('');
  const [fUser, setFUser] = useState('');
  const [fPass, setFPass] = useState('');
  const [errAuth, setErrAuth] = useState('');

  // Katalog
  const [cari, setCari] = useState('');
  const [katAktif, setKatAktif] = useState('Semua');

  // Checkout
  const [coNama, setCoNama] = useState('');
  const [coHp, setCoHp] = useState('');
  const [coAlamat, setCoAlamat] = useState('');
  const [coBayar, setCoBayar] = useState('Tunai');
  const [errCo, setErrCo] = useState('');
  const [orderSukses, setOrderSukses] = useState(null);

  // Kelola obat
  const [formObat, setFormObat] = useState(null); // null = form tertutup; { ... } = tambah/edit
  const [stokMasuk, setStokMasuk] = useState({}); // { obatId: jumlah }
  const [pesanObat, setPesanObat] = useState('');

  // Rekap
  const [tglRekap, setTglRekap] = useState(hariIni());
  const [rekapSemua, setRekapSemua] = useState(false);

  // Pengaturan admin
  const [setNamaToko, setSetNamaToko] = useState('');
  const [setWa, setSetWa] = useState('');
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [passKonfirm, setPassKonfirm] = useState('');
  const [pesanPengaturan, setPesanPengaturan] = useState('');

  /* ---------- Muat data dari Firestore (real-time) + seed bila kosong ---------- */
  useEffect(() => {
    // Yang per perangkat tetap dari localStorage.
    setKeranjang(loadJSON(LS.keranjang, []));
    setFavorit(loadJSON(LS.favorit, []));
    const sesi = loadJSON(LS.sesi, null);
    if (sesi && sesi.username) {
      setUser(sesi);
      setTab(sesi.peran === 'admin' ? 'dashboard' : 'katalog');
    }

    const db = getDb();
    if (!db) {
      setErrFb('Firebase belum tersambung. Periksa koneksi internet lalu buka ulang aplikasi.');
      setReady(true);
      return;
    }

    // Obat: dengarkan real-time, urut sesuai daftar contoh; seed bila koleksi kosong.
    const unsubObat = onSnapshot(
      query(collection(db, 'obat'), orderBy('urutan')),
      (snap) => {
        if (snap.empty && !seedObatRef.current) {
          seedObatRef.current = true;
          const batch = writeBatch(db);
          OBAT_CONTOH.forEach((o, i) => {
            batch.set(doc(db, 'obat', o.id), { ...o, urutan: i, dibuatPada: serverTimestamp() });
          });
          batch.commit().catch(() => {});
          return;
        }
        setObat(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setReady(true);
      },
      () => {
        setErrFb('Tidak bisa memuat data obat dari server. Periksa koneksi internet lalu buka ulang aplikasi.');
        setReady(true);
      }
    );

    // Pesanan: dengarkan real-time (terbaru dulu) supaya pesanan baru langsung muncul di admin.
    const unsubPesanan = onSnapshot(
      query(collection(db, 'pesanan'), orderBy('dibuatPada', 'desc')),
      (snap) => {
        setPesanan(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    // Akun pelanggan: dengarkan real-time (dipakai login & cek duplikat saat daftar).
    const unsubAkun = onSnapshot(
      collection(db, 'pengguna'),
      (snap) => {
        setAkun(snap.docs.map((d) => ({ username: d.id, ...d.data() })));
      },
      () => {}
    );

    // Pengaturan: dengarkan doc utama; seed admin/admin123 bila belum ada.
    const unsubPengaturan = onSnapshot(
      doc(db, 'pengaturan', 'utama'),
      (snap) => {
        if (!snap.exists()) {
          setDoc(doc(db, 'pengaturan', 'utama'), PENGATURAN_AWAL).catch(() => {});
          setPengaturan(PENGATURAN_AWAL);
          return;
        }
        setPengaturan({ ...PENGATURAN_AWAL, ...snap.data() });
      },
      () => {}
    );

    return () => {
      unsubObat();
      unsubPesanan();
      unsubAkun();
      unsubPengaturan();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Penyimpan ----------
     Obat, akun, pesanan, dan pengaturan ditulis ke Firestore (state lokal
     ikut berubah sendiri lewat onSnapshot). Keranjang & favorit tetap
     di localStorage karena memang per perangkat. */
  function simpanKeranjang(list) {
    setKeranjang(list);
    saveJSON(LS.keranjang, list);
  }
  function simpanFavorit(list) {
    setFavorit(list);
    saveJSON(LS.favorit, list);
  }
  function toggleFavorit(id) {
    const baru = favorit.includes(id) ? favorit.filter((x) => x !== id) : [...favorit, id];
    simpanFavorit(baru);
  }
  async function tulisPengaturan(p) {
    const db = getDb();
    if (!db) return;
    try {
      await setDoc(doc(db, 'pengaturan', 'utama'), p, { merge: true });
    } catch {}
  }

  /* ---------- Auth ---------- */
  function masuk(u) {
    setUser(u);
    saveJSON(LS.sesi, u);
    setTab(u.peran === 'admin' ? 'dashboard' : 'katalog');
    setErrAuth('');
  }
  function keluar() {
    setUser(null);
    try {
      localStorage.removeItem(LS.sesi);
    } catch {}
    setTab('katalog');
    setFUser('');
    setFPass('');
    setFNama('');
    setModeAuth('login');
  }
  function handleLogin(e) {
    e.preventDefault();
    setErrAuth('');
    const username = fUser.trim();
    if (!username || !fPass) {
      setErrAuth('Isi username dan password.');
      return;
    }
    if (peranLogin === 'admin') {
      if (username === 'admin' && fPass === pengaturan.adminPass) {
        masuk({ username: 'admin', nama: 'Admin Gudang', peran: 'admin' });
      } else {
        setErrAuth('Username atau password admin salah.');
      }
      return;
    }
    const a = akun.find((x) => x.username === username);
    if (!a || a.password !== fPass) {
      setErrAuth('Username atau password salah. Belum punya akun? Daftar dulu.');
      return;
    }
    masuk({ username: a.username, nama: a.nama, peran: 'pelanggan' });
  }
  async function handleDaftar(e) {
    e.preventDefault();
    setErrAuth('');
    const nama = fNama.trim();
    const username = fUser.trim();
    if (!nama || !username || !fPass) {
      setErrAuth('Isi nama, username, dan password.');
      return;
    }
    if (username.toLowerCase() === 'admin') {
      setErrAuth('Username "admin" dipakai untuk admin gudang.');
      return;
    }
    if (fPass.length < 4) {
      setErrAuth('Password minimal 4 karakter.');
      return;
    }
    if (akun.some((x) => x.username.toLowerCase() === username.toLowerCase())) {
      setErrAuth('Username sudah dipakai, pilih username lain.');
      return;
    }
    const db = getDb();
    if (!db) {
      setErrAuth('Tidak tersambung ke server. Periksa koneksi lalu coba lagi.');
      return;
    }
    const baru = { nama, username, password: fPass, dibuat: hariIni() };
    try {
      await setDoc(doc(db, 'pengguna', username), baru);
    } catch {
      setErrAuth('Gagal mendaftar. Periksa koneksi lalu coba lagi.');
      return;
    }
    masuk({ username, nama, peran: 'pelanggan' });
  }

  /* ---------- Keranjang (per item keranjang: id obat + pilihan kemasan + jumlah) ---------- */
  function cariObat(id) {
    return obat.find((o) => o.id === id);
  }
  function hargaKemasan(o, idx) {
    const opts = kemasanOptions(o);
    return opts[idx] || opts[0];
  }
  function tambahKeranjang(id, kemasanIdx, qty) {
    const o = cariObat(id);
    if (!o || o.stok <= 0) return;
    const idx = kemasanIdx || 0;
    const k = hargaKemasan(o, idx);
    const jumlah = Math.max(1, qty || 1);
    const ada = keranjang.find((x) => x.id === id && x.kemasanIdx === idx);
    const sudahUnit = keranjang
      .filter((x) => x.id === id)
      .reduce((s, x) => s + hargaKemasan(o, x.kemasanIdx).kali * x.qty, 0);
    if (sudahUnit + k.kali * jumlah > o.stok) {
      alert(`Stok ${o.nama} hanya ${o.stok} ${o.satuan}.`);
      return;
    }
    if (o.satuan === 'KG' && sudahUnit + k.kali * jumlah > 5000) {
      alert('Maksimal pembelian 5 ton (5000 KG) per item.');
      return;
    }
    const baru = ada
      ? keranjang.map((x) =>
          x.id === id && x.kemasanIdx === idx ? { ...x, qty: x.qty + jumlah } : x
        )
      : [...keranjang, { id, kemasanIdx: idx, qty: jumlah }];
    simpanKeranjang(baru);
  }
  function ubahQtyKeranjang(id, kemasanIdx, qtyBaru) {
    const o = cariObat(id);
    if (!o) return;
    if (qtyBaru <= 0) {
      simpanKeranjang(keranjang.filter((x) => !(x.id === id && x.kemasanIdx === kemasanIdx)));
      return;
    }
    const unitLain = keranjang
      .filter((x) => x.id === id && x.kemasanIdx !== kemasanIdx)
      .reduce((s, x) => s + hargaKemasan(o, x.kemasanIdx).kali * x.qty, 0);
    const k = hargaKemasan(o, kemasanIdx);
    if (unitLain + k.kali * qtyBaru > o.stok) {
      alert(`Stok ${o.nama} hanya ${o.stok} ${o.satuan}.`);
      return;
    }
    if (o.satuan === 'KG' && unitLain + k.kali * qtyBaru > 5000) {
      alert('Maksimal pembelian 5 ton (5000 KG) per item.');
      return;
    }
    simpanKeranjang(
      keranjang.map((x) => (x.id === id && x.kemasanIdx === kemasanIdx ? { ...x, qty: qtyBaru } : x))
    );
  }
  function totalKeranjang() {
    return keranjang.reduce((s, k) => {
      const o = cariObat(k.id);
      return s + (o ? hargaKemasan(o, k.kemasanIdx).harga * k.qty : 0);
    }, 0);
  }
  function jumlahKeranjang() {
    return keranjang.reduce((s, k) => s + k.qty, 0);
  }

  /* ---------- Checkout ---------- */
  async function handleCheckout(e) {
    e.preventDefault();
    setErrCo('');
    if (!user || user.peran !== 'pelanggan') {
      setErrCo('Silakan login sebagai pelanggan dulu.');
      return;
    }
    if (!keranjang.length) {
      setErrCo('Keranjang masih kosong.');
      return;
    }
    const nama = coNama.trim();
    const hp = coHp.trim();
    if (!nama || !hp || !coAlamat.trim()) {
      setErrCo('Isi nama, nomor HP, dan alamat/catatan.');
      return;
    }
    // Cek stok masih cukup (dihitung per unit stok)
    for (const k of keranjang) {
      const o = cariObat(k.id);
      const kem = hargaKemasan(o, k.kemasanIdx);
      if (!o || o.stok < kem.kali * k.qty) {
        setErrCo(`Stok ${o ? o.nama : 'obat'} tidak mencukupi.`);
        return;
      }
    }
    const tgl = hariIni();
    const urutan = pesanan.filter((p) => p.tanggal === tgl).length + 1;
    const nomor = `GO-${tgl.replace(/-/g, '')}-${String(urutan).padStart(3, '0')}`;
    const items = keranjang.map((k) => {
      const o = cariObat(k.id);
      const kem = hargaKemasan(o, k.kemasanIdx);
      return {
        id: o.id,
        nama: o.nama,
        harga: kem.harga,
        qty: k.qty,
        satuan: kem.label,
        units: kem.kali * k.qty,
      };
    });
    const total = items.reduce((s, it) => s + it.harga * it.qty, 0);
    const order = {
      id: nomor,
      nomor,
      tanggal: tgl,
      jam: jamSekarang(),
      username: user.username,
      pelanggan: nama,
      hp,
      alamat: coAlamat.trim(),
      pembayaran: coBayar,
      items,
      total,
      status: 'Menunggu',
      dibuatPada: serverTimestamp(),
    };
    const db = getDb();
    if (!db) {
      setErrCo('Tidak tersambung ke server. Periksa koneksi lalu coba lagi.');
      return;
    }
    try {
      await setDoc(doc(db, 'pesanan', nomor), order);
    } catch {
      setErrCo('Gagal membuat pesanan. Periksa koneksi lalu coba lagi.');
      return;
    }
    simpanKeranjang([]);
    setCoHp('');
    setCoAlamat('');
    setOrderSukses(order);
    setTab('pesanan');
  }

  /* ---------- Pesanan: ubah status (admin) & batalkan (pelanggan) ---------- */
  async function ubahStatus(order, statusBaru) {
    if (order.status === 'Selesai' || order.status === 'Dibatalkan') return;
    const db = getDb();
    if (!db) {
      alert('Tidak tersambung ke server.');
      return;
    }
    // Konfirmasi (Menunggu -> Diproses): stok berkurang otomatis (per unit stok)
    if (order.status === 'Menunggu' && statusBaru === 'Diproses') {
      for (const it of order.items) {
        const o = obat.find((x) => x.id === it.id);
        const butuh = it.units || it.qty;
        if (!o || o.stok < butuh) {
          alert(`Stok ${it.nama} tidak mencukupi untuk konfirmasi pesanan ini.`);
          return;
        }
      }
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'pesanan', order.id), { status: statusBaru });
      if (order.status === 'Menunggu' && statusBaru === 'Diproses') {
        for (const it of order.items) {
          batch.update(doc(db, 'obat', it.id), { stok: increment(-(it.units || it.qty)) });
        }
      }
      // Batalkan pesanan yang sudah dikonfirmasi: stok dikembalikan
      if (statusBaru === 'Dibatalkan' && order.status === 'Diproses') {
        for (const it of order.items) {
          batch.update(doc(db, 'obat', it.id), { stok: increment(it.units || it.qty) });
        }
      }
      await batch.commit();
    } catch {
      alert('Gagal mengubah status pesanan. Periksa koneksi lalu coba lagi.');
    }
  }
  async function batalkanPesananSaya(order) {
    if (order.status !== 'Menunggu') return;
    if (!window.confirm(`Batalkan pesanan ${order.nomor}?`)) return;
    const db = getDb();
    if (!db) return;
    try {
      await updateDoc(doc(db, 'pesanan', order.id), { status: 'Dibatalkan' });
    } catch {
      alert('Gagal membatalkan pesanan. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Kelola obat (admin) ---------- */
  function bukaFormObat(item) {
    setPesanObat('');
    setFormObat(
      item
        ? { ...item }
        : { id: '', nama: '', kategori: KATEGORI[0], harga: '', stok: '', satuan: 'KG', deskripsi: '' }
    );
  }
  async function simpanFormObat(e) {
    e.preventDefault();
    const f = formObat;
    const nama = (f.nama || '').trim();
    const harga = Number(f.harga);
    const stok = Number(f.stok);
    if (!nama || !f.kategori || !f.satuan || !(harga > 0) || !(stok >= 0)) {
      setPesanObat('Isi nama, kategori, satuan, harga (> 0), dan stok (>= 0) dengan benar.');
      return;
    }
    const db = getDb();
    if (!db) {
      setPesanObat('Tidak tersambung ke server.');
      return;
    }
    const data = {
      nama,
      kategori: f.kategori,
      harga,
      stok,
      satuan: f.satuan,
      deskripsi: (f.deskripsi || '').trim(),
      populer: !!f.populer,
      baru: !!f.baru,
      rating: Number(f.rating) || 0,
      ulasan: Number(f.ulasan) || 0,
    };
    try {
      if (f.id) {
        await updateDoc(doc(db, 'obat', f.id), data);
        setPesanObat('Obat berhasil diubah.');
      } else {
        const idBaru = 'chem-' + Date.now();
        await setDoc(doc(db, 'obat', idBaru), { ...data, urutan: obat.length, dibuatPada: serverTimestamp() });
        setPesanObat('Obat baru berhasil ditambahkan.');
      }
    } catch {
      setPesanObat('Gagal menyimpan obat. Periksa koneksi lalu coba lagi.');
      return;
    }
    setFormObat(null);
  }
  async function hapusObat(id) {
    const o = cariObat(id);
    if (!o) return;
    if (!window.confirm(`Hapus obat "${o.nama}" dari katalog?`)) return;
    const db = getDb();
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'obat', id));
    } catch {
      alert('Gagal menghapus obat. Periksa koneksi lalu coba lagi.');
    }
  }
  async function tambahStok(id) {
    const jml = Number(stokMasuk[id] || 0);
    if (!(jml > 0)) {
      alert('Isi jumlah stok masuk (lebih dari 0).');
      return;
    }
    const db = getDb();
    if (!db) return;
    try {
      await updateDoc(doc(db, 'obat', id), { stok: increment(jml) });
      setStokMasuk({ ...stokMasuk, [id]: '' });
    } catch {
      alert('Gagal menambah stok. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Pengaturan (admin) ---------- */
  function bukaPengaturan() {
    setSetNamaToko(pengaturan.namaToko);
    setSetWa(pengaturan.waAdmin);
    setPassLama('');
    setPassBaru('');
    setPassKonfirm('');
    setPesanPengaturan('');
  }
  function simpanPengaturanUmum(e) {
    e.preventDefault();
    const namaToko = setNamaToko.trim();
    const wa = setWa.replace(/[^0-9]/g, '');
    if (!namaToko) {
      setPesanPengaturan('Nama toko tidak boleh kosong.');
      return;
    }
    if (!wa) {
      setPesanPengaturan('Nomor WhatsApp admin tidak boleh kosong.');
      return;
    }
    setPengaturan({ ...pengaturan, namaToko, waAdmin: wa });
    tulisPengaturan({ namaToko, waAdmin: wa });
    setPesanPengaturan('Pengaturan toko berhasil disimpan.');
  }
  function gantiPasswordAdmin(e) {
    e.preventDefault();
    if (passLama !== pengaturan.adminPass) {
      setPesanPengaturan('Password lama salah.');
      return;
    }
    if (passBaru.length < 4) {
      setPesanPengaturan('Password baru minimal 4 karakter.');
      return;
    }
    if (passBaru !== passKonfirm) {
      setPesanPengaturan('Konfirmasi password baru tidak cocok.');
      return;
    }
    setPengaturan({ ...pengaturan, adminPass: passBaru });
    tulisPengaturan({ adminPass: passBaru });
    setPassLama('');
    setPassBaru('');
    setPassKonfirm('');
    setPesanPengaturan('Password admin berhasil diganti.');
  }

  /* ---------- Rekap Excel (admin) ---------- */
  function pesananRekap() {
    const list = [...pesanan].sort((a, b) =>
      (b.tanggal + ' ' + b.jam).localeCompare(a.tanggal + ' ' + a.jam)
    );
    return rekapSemua ? list : list.filter((p) => p.tanggal === tglRekap);
  }
  function eksporCSV() {
    const list = pesananRekap();
    if (!list.length) {
      alert('Tidak ada pesanan untuk diekspor.');
      return;
    }
    const header = ['Tanggal', 'Nomor Order', 'Pelanggan', 'Daftar Item', 'Total', 'Pembayaran', 'Status'];
    const baris = list.map((p) => {
      const items = p.items.map((it) => `${it.nama} (${it.satuan}) x${it.qty}`).join(' + ');
      return [fmtTanggal(p.tanggal), p.nomor, `${p.pelanggan} (${p.username})`, items, p.total, p.pembayaran, p.status]
        .map(csvEscape)
        .join(';');
    });
    const isi = [header.map(csvEscape).join(';'), ...baris].join('\r\n');
    const namaFile = rekapSemua
      ? 'rekap-gudang-obat-semua.csv'
      : `rekap-gudang-obat-${tglRekap}.csv`;
    unduhCSV(namaFile, isi);
  }

  /* ---------- Turunan data ---------- */
  const obatTampil = obat.filter((o) => {
    let cocokKat = true;
    if (katAktif === 'Populer') cocokKat = !!o.populer;
    else if (katAktif === 'Baru') cocokKat = !!o.baru;
    else if (katAktif !== 'Semua') cocokKat = o.kategori === katAktif;
    const cocokCari = o.nama.toLowerCase().includes(cari.trim().toLowerCase());
    return cocokKat && cocokCari;
  });
  const pesananSaya = pesanan.filter((p) => user && p.username === user.username);
  const pesananHariIni = pesanan.filter((p) => p.tanggal === hariIni());
  const pemasukanHariIni = pesananHariIni
    .filter((p) => p.status !== 'Dibatalkan')
    .reduce((s, p) => s + p.total, 0);
  const stokTipis = obat.filter((o) => o.stok <= STOK_TIPIS);

  useEffect(() => {
    if (user && user.peran === 'admin' && tab === 'pengaturan') bukaPengaturan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (user && user.peran === 'pelanggan') {
      setCoNama(user.nama || '');
    }
  }, [user]);

  if (!ready) {
    return (
      <div className="wrap">
        <p className="muted center" style={{ marginTop: 60 }}>
          Memuat Gudang Obat...
        </p>
      </div>
    );
  }

  /* ================= LAYAR LOGIN ================= */
  if (!user) {
    return (
      <div className="login-box">
        <div className="login-logo">
          <div className="logo-mark">+</div>
          <h1>Gudang Obat</h1>
          <p>Belanja obat per item, mudah dan cepat.</p>
        </div>
        <div className="card">
          <div className="tabs">
            <button
              type="button"
              className={peranLogin === 'pelanggan' ? 'active' : ''}
              onClick={() => {
                setPeranLogin('pelanggan');
                setErrAuth('');
              }}
            >
              Pelanggan
            </button>
            <button
              type="button"
              className={peranLogin === 'admin' ? 'active' : ''}
              onClick={() => {
                setPeranLogin('admin');
                setErrAuth('');
              }}
            >
              Admin Gudang
            </button>
          </div>

          {peranLogin === 'admin' ? (
            <form onSubmit={handleLogin}>
              {errAuth && <div className="error">{errAuth}</div>}
              <div className="field">
                <label>Username Admin</label>
                <input value={fUser} onChange={(e) => setFUser(e.target.value)} placeholder="admin" autoComplete="username" />
              </div>
              <div className="field">
                <label>Password</label>
                <input
                  type="password"
                  value={fPass}
                  onChange={(e) => setFPass(e.target.value)}
                  placeholder="Password admin"
                  autoComplete="current-password"
                />
              </div>
              <button className="btn btn-primary" type="submit">
                Masuk sebagai Admin
              </button>
              <p className="muted center mt">Akun awal: admin / admin123 (bisa diganti di Pengaturan).</p>
            </form>
          ) : modeAuth === 'login' ? (
            <form onSubmit={handleLogin}>
              {errAuth && <div className="error">{errAuth}</div>}
              <div className="field">
                <label>Username</label>
                <input value={fUser} onChange={(e) => setFUser(e.target.value)} placeholder="Username kamu" autoComplete="username" />
              </div>
              <div className="field">
                <label>Password</label>
                <input
                  type="password"
                  value={fPass}
                  onChange={(e) => setFPass(e.target.value)}
                  placeholder="Password kamu"
                  autoComplete="current-password"
                />
              </div>
              <button className="btn btn-primary" type="submit">
                Masuk
              </button>
              <p className="center mt">
                Belum punya akun?{' '}
                <button
                  type="button"
                  className="linklike"
                  onClick={() => {
                    setModeAuth('daftar');
                    setErrAuth('');
                  }}
                >
                  Daftar di sini
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleDaftar}>
              {errAuth && <div className="error">{errAuth}</div>}
              <div className="field">
                <label>Nama Lengkap</label>
                <input value={fNama} onChange={(e) => setFNama(e.target.value)} placeholder="Nama kamu" autoComplete="name" />
              </div>
              <div className="field">
                <label>Username</label>
                <input value={fUser} onChange={(e) => setFUser(e.target.value)} placeholder="Pilih username" autoComplete="username" />
              </div>
              <div className="field">
                <label>Password (min. 4 karakter)</label>
                <input
                  type="password"
                  value={fPass}
                  onChange={(e) => setFPass(e.target.value)}
                  placeholder="Buat password"
                  autoComplete="new-password"
                />
              </div>
              <button className="btn btn-primary" type="submit">
                Daftar &amp; Masuk
              </button>
              <p className="center mt">
                Sudah punya akun?{' '}
                <button
                  type="button"
                  className="linklike"
                  onClick={() => {
                    setModeAuth('login');
                    setErrAuth('');
                  }}
                >
                  Masuk di sini
                </button>
              </p>
            </form>
          )}
        </div>
        <p className="footer-note">Data tersimpan di server Firebase — pesanan dari HP mana pun langsung terlihat admin.</p>
      </div>
    );
  }

  /* ---------- Pembantu tampilan ---------- */
  const CHIPS = ['Semua', 'Populer', 'Baru', ...KATEGORI];

  function bukaDetail(id) {
    setDetailId(id);
    setDetailKemasan(0);
    setDetailQty(1);
    setTab('detail');
  }

  function kartuObat(o) {
    const fav = favorit.includes(o.id);
    return (
      <div key={o.id} className="obat-card" onClick={() => bukaDetail(o.id)}>
        <div className="obat-img">
          <IkonObat />
          <button
            type="button"
            className="fav-badge"
            aria-label="Favorit"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorit(o.id);
            }}
          >
            {fav ? '♥' : '♡'}
          </button>
        </div>
        <span className="obat-cat">{o.kategori}</span>
        <h4>{o.nama}</h4>
        <p className="obat-desc">{o.deskripsi}</p>
        <div className="obat-foot">
          <div>
            <div className="obat-price">
              {rupiah(o.harga)}
              <small> / {o.satuan}</small>
            </div>
            <div className={`obat-stok ${o.stok <= 0 ? 'out' : o.stok <= STOK_TIPIS ? 'low' : 'ok'}`}>
              {o.stok <= 0 ? 'Stok habis' : `Stok: ${o.stok}`}
            </div>
          </div>
          <button
            type="button"
            className="btn-add-round"
            aria-label="Tambah ke keranjang"
            disabled={o.stok <= 0}
            onClick={(e) => {
              e.stopPropagation();
              tambahKeranjang(o.id, 0, 1);
            }}
          >
            +
          </button>
        </div>
      </div>
    );
  }

  function kartuPesanan(p, isAdmin) {
    return (
      <div key={p.id} className="card">
        <div className="order-head">
          <div>
            <b>{p.nomor}</b>
            <small>
              {fmtTanggal(p.tanggal)} • {p.jam} • {p.pelanggan} ({p.username})
            </small>
          </div>
          <span className={`badge ${BADGE_STATUS[p.status]}`}>{p.status}</span>
        </div>
        {p.items.map((it, i) => (
          <div key={i} className="order-item">
            <div className="order-item-info">
              <b>{it.nama}</b>
              <p>
                {it.satuan} x {it.qty} • {rupiah(it.harga)} / kemasan
              </p>
            </div>
            <div className="cart-item-right">
              <b>{rupiah(it.harga * it.qty)}</b>
            </div>
          </div>
        ))}
        <div className="cart-total">
          <span>Total</span>
          <span>{rupiah(p.total)}</span>
        </div>
        <p className="muted" style={{ margin: '4px 0 0' }}>
          {p.pembayaran} • {p.alamat}
          {p.hp ? ` • HP: ${p.hp}` : ''}
        </p>
        <div className="order-actions">
          {isAdmin && p.status === 'Menunggu' && (
            <>
              <button type="button" className="btn btn-green btn-small" onClick={() => ubahStatus(p, 'Diproses')}>
                Konfirmasi
              </button>
              <button type="button" className="btn btn-danger btn-small" onClick={() => ubahStatus(p, 'Dibatalkan')}>
                Batalkan
              </button>
            </>
          )}
          {isAdmin && p.status === 'Diproses' && (
            <>
              <button type="button" className="btn btn-green btn-small" onClick={() => ubahStatus(p, 'Selesai')}>
                Selesai
              </button>
              <button type="button" className="btn btn-danger btn-small" onClick={() => ubahStatus(p, 'Dibatalkan')}>
                Batalkan
              </button>
            </>
          )}
          {!isAdmin && p.status === 'Menunggu' && (
            <button type="button" className="btn btn-danger btn-small" onClick={() => batalkanPesananSaya(p)}>
              Batalkan Pesanan
            </button>
          )}
        </div>
      </div>
    );
  }

  function blokChips() {
    return (
      <div className="chips">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip${katAktif === c ? ' active' : ''}`}
            onClick={() => setKatAktif(c)}
          >
            {c}
          </button>
        ))}
      </div>
    );
  }

  /* ================= TAMPILAN UTAMA ================= */
  const detailObat = detailId ? cariObat(detailId) : null;

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <div className="logo-mark">+</div>
          <div className="header-title">
            <h1>{pengaturan.namaToko}</h1>
            <p>{user.peran === 'admin' ? 'Admin Gudang Obat' : `Halo, ${user.nama}`}</p>
          </div>
          <button type="button" className="btn-logout" onClick={keluar}>
            Keluar
          </button>
        </div>
      </header>

      <div className="wrap">
        {user.peran === 'pelanggan' && (
          <>
            {/* ---------- BERANDA ---------- */}
            {tab === 'katalog' && (
              <>
                <div className="hero">
                  <h2>Sehat Itu Mudah. Belanja Obat Jadi Cepat.</h2>
                  <p>Obat asli, harga jujur per item, diantar sampai rumah. Pesan sekarang, diproses hari ini juga.</p>
                  <button
                    type="button"
                    className="hero-cta"
                    onClick={() => document.getElementById('pilihan')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    Belanja Sekarang
                  </button>
                  <div className="hero-dots">
                    <i className="on" />
                    <i />
                    <i />
                  </div>
                </div>

                <input
                  className="searchbar"
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari obat, misal Paracetamol..."
                />
                {blokChips()}

                <div className="section-head" id="pilihan">
                  <h3>Pilihan Teratas</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setKatAktif('Semua');
                      setTab('cari');
                    }}
                  >
                    Lihat Semua
                  </button>
                </div>
                {obatTampil.length === 0 ? (
                  <p className="muted">Tidak ada obat yang cocok dengan pencarianmu.</p>
                ) : (
                  <div className="obat-grid">{obatTampil.map((o) => kartuObat(o))}</div>
                )}
              </>
            )}

            {/* ---------- CARI ---------- */}
            {tab === 'cari' && (
              <>
                <input
                  className="searchbar"
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari obat, misal Paracetamol..."
                  autoFocus
                />
                {blokChips()}
                <div className="section-head">
                  <h3>Hasil Pencarian</h3>
                </div>
                {obatTampil.length === 0 ? (
                  <p className="muted">Tidak ada obat yang cocok dengan pencarianmu.</p>
                ) : (
                  <div className="obat-grid">{obatTampil.map((o) => kartuObat(o))}</div>
                )}
              </>
            )}

            {/* ---------- DETAIL OBAT ---------- */}
            {tab === 'detail' && detailObat && (
              <>
                <button type="button" className="back-btn" onClick={() => setTab('katalog')}>
                  ‹ Kembali
                </button>
                <div className="detail-img">
                  <IkonObat />
                </div>
                <span className="detail-cat">{detailObat.kategori}</span>
                <h2 className="detail-name">{detailObat.nama}</h2>
                <p className="detail-sub">
                  {detailObat.stok > 0 ? `Stok tersedia: ${detailObat.stok} ${detailObat.satuan}` : 'Stok sedang habis'}
                </p>
                <div className="detail-price-row">
                  <div className="detail-price">
                    {rupiah(hargaKemasan(detailObat, detailKemasan).harga)}
                    <small> / {hargaKemasan(detailObat, detailKemasan).label}</small>
                  </div>
                  <div className="stars">
                    {bintang(detailObat.rating)} <small>({detailObat.ulasan})</small>
                  </div>
                </div>
                <p className="muted">{detailObat.deskripsi}</p>

                {kemasanOptions(detailObat).length > 1 && (
                  <>
                    <div className="detail-label">Pilih Kemasan</div>
                    <div className="kemasan-row">
                      {kemasanOptions(detailObat).map((k, i) => (
                        <button
                          key={k.label}
                          type="button"
                          className={`kemasan-chip${detailKemasan === i ? ' active' : ''}`}
                          onClick={() => setDetailKemasan(i)}
                        >
                          {k.label}
                          <small>{rupiah(k.harga)}</small>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="detail-label">Jumlah</div>
                {detailObat.satuan === 'KG' ? (
                  <div className="qty-row">
                    <input
                      type="number"
                      className="qty-input"
                      min="1"
                      max="5000"
                      inputMode="numeric"
                      value={detailQty}
                      placeholder="Ketik jumlah KG"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setDetailQty('');
                          return;
                        }
                        const v = Math.floor(Number(raw));
                        if (Number.isNaN(v)) return;
                        const maks = Math.max(1, Math.min(5000, detailObat.stok || 5000));
                        setDetailQty(Math.max(1, Math.min(maks, v)));
                      }}
                      onBlur={() => {
                        if (detailQty === '' || detailQty < 1) setDetailQty(1);
                      }}
                    />
                    <span className="muted">KG (maks 5 ton)</span>
                    <span className="muted">
                      Total: {rupiah(hargaKemasan(detailObat, detailKemasan).harga * (detailQty || 1))}
                    </span>
                  </div>
                ) : (
                  <div className="qty-row">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => setDetailQty(Math.max(1, detailQty - 1))}
                    >
                      −
                    </button>
                    <span className="qty-num">{detailQty}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => {
                        const k = hargaKemasan(detailObat, detailKemasan);
                        const maks = Math.max(1, Math.floor(detailObat.stok / k.kali));
                        setDetailQty(Math.min(maks, detailQty + 1));
                      }}
                    >
                      +
                    </button>
                    <span className="muted">
                      Total: {rupiah(hargaKemasan(detailObat, detailKemasan).harga * detailQty)}
                    </span>
                  </div>
                )}

                <div className="detail-actions">
                  <button
                    type="button"
                    className={`btn-fav${favorit.includes(detailObat.id) ? ' on' : ''}`}
                    aria-label="Favorit"
                    onClick={() => toggleFavorit(detailObat.id)}
                  >
                    {favorit.includes(detailObat.id) ? '♥' : '♡'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={detailObat.stok <= 0}
                    onClick={() => {
                      tambahKeranjang(detailObat.id, detailKemasan, detailQty);
                      setTab('keranjang');
                    }}
                  >
                    Tambah ke Keranjang
                  </button>
                </div>
              </>
            )}

            {/* ---------- KERANJANG & CHECKOUT ---------- */}
            {tab === 'keranjang' && (
              <>
                <div className="section-head">
                  <h3>Keranjang Belanja</h3>
                </div>
                {orderSukses && (
                  <div className="success">
                    Pesanan <b>{orderSukses.nomor}</b> berhasil dibuat! Status: Menunggu konfirmasi admin.
                    <a
                      className="wa-btn"
                      href={`https://wa.me/${pengaturan.waAdmin}?text=${encodeURIComponent(
                        `Halo ${pengaturan.namaToko}, saya ${orderSukses.pelanggan}. Pesanan ${orderSukses.nomor} total ${rupiah(
                          orderSukses.total
                        )} (${orderSukses.pembayaran}). Mohon diproses, terima kasih.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Konfirmasi via WhatsApp Admin
                    </a>
                  </div>
                )}
                {keranjang.length === 0 ? (
                  <div className="card">
                    <p className="muted">Keranjang masih kosong. Yuk, pilih obat di Beranda.</p>
                    <button type="button" className="btn btn-primary" onClick={() => setTab('katalog')}>
                      Belanja Obat
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="card">
                      {keranjang.map((k) => {
                        const o = cariObat(k.id);
                        if (!o) return null;
                        const kem = hargaKemasan(o, k.kemasanIdx);
                        return (
                          <div key={`${k.id}-${k.kemasanIdx}`} className="cart-item">
                            <div className="cart-item-info">
                              <b>{o.nama}</b>
                              <p>
                                {kem.label} • {rupiah(kem.harga)} / kemasan
                              </p>
                              <div className="qty-row" style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  className="qty-btn"
                                  style={{ width: 30, height: 30, fontSize: 16 }}
                                  onClick={() => ubahQtyKeranjang(k.id, k.kemasanIdx, k.qty - 1)}
                                >
                                  −
                                </button>
                                <span className="qty-num" style={{ fontSize: 14 }}>
                                  {k.qty}
                                </span>
                                <button
                                  type="button"
                                  className="qty-btn"
                                  style={{ width: 30, height: 30, fontSize: 16 }}
                                  onClick={() => ubahQtyKeranjang(k.id, k.kemasanIdx, k.qty + 1)}
                                >
                                  +
                                </button>
                              </div>
                            </div>
                            <div className="cart-item-right">
                              <b>{rupiah(kem.harga * k.qty)}</b>
                            </div>
                          </div>
                        );
                      })}
                      <div className="cart-total">
                        <span>Total Belanja</span>
                        <span>{rupiah(totalKeranjang())}</span>
                      </div>
                    </div>

                    <form className="card" onSubmit={handleCheckout}>
                      <h3>Checkout</h3>
                      {errCo && <div className="error">{errCo}</div>}
                      <div className="field">
                        <label>Nama Penerima</label>
                        <input value={coNama} onChange={(e) => setCoNama(e.target.value)} placeholder="Nama lengkap" />
                      </div>
                      <div className="field">
                        <label>Nomor HP</label>
                        <input
                          value={coHp}
                          onChange={(e) => setCoHp(e.target.value)}
                          placeholder="08xxxxxxxxxx"
                          inputMode="tel"
                        />
                      </div>
                      <div className="field">
                        <label>Alamat / Catatan</label>
                        <textarea
                          value={coAlamat}
                          onChange={(e) => setCoAlamat(e.target.value)}
                          placeholder="Alamat pengiriman atau catatan lainnya"
                          rows={3}
                        />
                      </div>
                      <div className="field">
                        <label>Pembayaran</label>
                        <select value={coBayar} onChange={(e) => setCoBayar(e.target.value)}>
                          {PEMBAYARAN.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button className="btn btn-primary" type="submit">
                        Buat Pesanan • {rupiah(totalKeranjang())}
                      </button>
                      <p className="muted center mt">Tanpa login tidak bisa checkout — kamu sudah login sebagai {user.nama}.</p>
                    </form>
                  </>
                )}
              </>
            )}

            {/* ---------- FAVORIT ---------- */}
            {tab === 'favorit' && (
              <>
                <div className="section-head">
                  <h3>Obat Favorit</h3>
                </div>
                {favorit.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada obat favorit. Ketuk ikon hati di kartu atau halaman detail obat.</p>
                  </div>
                ) : (
                  <div className="obat-grid">
                    {favorit.map((id) => {
                      const o = cariObat(id);
                      return o ? kartuObat(o) : null;
                    })}
                  </div>
                )}
              </>
            )}

            {/* ---------- PROFIL & RIWAYAT PESANAN ---------- */}
            {(tab === 'profil' || tab === 'pesanan') && (
              <>
                <div className="card">
                  <h3>{user.nama}</h3>
                  <p className="muted" style={{ margin: '0 0 4px' }}>
                    Username: {user.username} • Pelanggan {pengaturan.namaToko}
                  </p>
                  <p className="muted" style={{ margin: 0 }}>
                    Butuh bantuan? Hubungi admin:{' '}
                    <a href={`https://wa.me/${pengaturan.waAdmin}`} target="_blank" rel="noreferrer">
                      WhatsApp Admin
                    </a>
                  </p>
                </div>
                <div className="section-head">
                  <h3>Pesanan Saya</h3>
                </div>
                {pesananSaya.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada pesanan. Yuk belanja obat dulu.</p>
                    <button type="button" className="btn btn-primary" onClick={() => setTab('katalog')}>
                      Belanja Obat
                    </button>
                  </div>
                ) : (
                  pesananSaya.map((p) => kartuPesanan(p, false))
                )}
              </>
            )}
          </>
        )}

        {user.peran === 'admin' && (
          <>
            {/* ---------- DASBOR ADMIN ---------- */}
            {tab === 'dashboard' && (
              <>
                <div className="hero">
                  <h2>Dasbor {pengaturan.namaToko}</h2>
                  <p>Kelola pesanan masuk, stok obat, dan rekap penjualan harian.</p>
                </div>
                <div className="stats">
                  <div className="stat">
                    <b>{pesananHariIni.length}</b>
                    <span>Pesanan hari ini</span>
                  </div>
                  <div className="stat">
                    <b>{rupiah(pemasukanHariIni)}</b>
                    <span>Pemasukan hari ini</span>
                  </div>
                  <div className="stat">
                    <b>{stokTipis.length}</b>
                    <span>Obat stok menipis</span>
                  </div>
                </div>
                {stokTipis.length > 0 && (
                  <div className="notice">
                    Stok menipis (≤ {STOK_TIPIS}):{' '}
                    {stokTipis.map((o) => `${o.nama} (${o.stok})`).join(', ')}. Segera tambah stok di menu Obat.
                  </div>
                )}
                <div className="section-head">
                  <h3>Pesanan Terbaru</h3>
                  <button type="button" onClick={() => setTab('pesanan')}>
                    Lihat Semua
                  </button>
                </div>
                {pesanan.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada pesanan masuk.</p>
                  </div>
                ) : (
                  pesanan.slice(0, 5).map((p) => kartuPesanan(p, true))
                )}
              </>
            )}

            {/* ---------- PESANAN (ADMIN) ---------- */}
            {tab === 'pesanan' && (
              <>
                <div className="section-head">
                  <h3>Semua Pesanan</h3>
                </div>
                <p className="muted">
                  Stok berkurang otomatis saat pesanan dikonfirmasi. Kalau pesanan yang sudah dikonfirmasi
                  dibatalkan, stok dikembalikan.
                </p>
                {pesanan.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada pesanan masuk.</p>
                  </div>
                ) : (
                  pesanan.map((p) => kartuPesanan(p, true))
                )}
              </>
            )}

            {/* ---------- KELOLA OBAT (ADMIN) ---------- */}
            {tab === 'obat' && (
              <>
                <div className="section-head">
                  <h3>Kelola Obat</h3>
                  <button type="button" className="btn btn-primary btn-small" onClick={() => bukaFormObat(null)}>
                    + Tambah Obat
                  </button>
                </div>
                {pesanObat && <div className="success">{pesanObat}</div>}
                {formObat && (
                  <form className="card" onSubmit={simpanFormObat}>
                    <h3>{formObat.id ? 'Edit Obat' : 'Tambah Obat Baru'}</h3>
                    <div className="field">
                      <label>Nama Obat</label>
                      <input
                        value={formObat.nama}
                        onChange={(e) => setFormObat({ ...formObat, nama: e.target.value })}
                        placeholder="Contoh: Paracetamol 500 mg"
                      />
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label>Kategori</label>
                        <select
                          value={formObat.kategori}
                          onChange={(e) => setFormObat({ ...formObat, kategori: e.target.value })}
                        >
                          {KATEGORI.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label>Satuan</label>
                        <select
                          value={formObat.satuan}
                          onChange={(e) => setFormObat({ ...formObat, satuan: e.target.value })}
                        >
                          {SATUAN.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label>Harga per {formObat.satuan} (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          value={formObat.harga}
                          onChange={(e) => setFormObat({ ...formObat, harga: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label>Stok</label>
                        <input
                          type="number"
                          min="0"
                          value={formObat.stok}
                          onChange={(e) => setFormObat({ ...formObat, stok: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label>Deskripsi Singkat</label>
                      <textarea
                        value={formObat.deskripsi || ''}
                        onChange={(e) => setFormObat({ ...formObat, deskripsi: e.target.value })}
                        rows={2}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-primary" type="submit" style={{ flex: 1 }}>
                        Simpan
                      </button>
                      <button type="button" className="btn btn-outline" onClick={() => setFormObat(null)}>
                        Batal
                      </button>
                    </div>
                  </form>
                )}
                <div className="card">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Obat</th>
                          <th className="num">Harga</th>
                          <th className="num">Stok</th>
                          <th>Stok Masuk</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {obat.map((o) => (
                          <tr key={o.id}>
                            <td>
                              <b>{o.nama}</b>
                              <br />
                              <span className="muted">{o.kategori}</span>
                            </td>
                            <td className="num">{rupiah(o.harga)}</td>
                            <td className="num">
                              <b style={{ color: o.stok <= STOK_TIPIS ? 'var(--red)' : 'inherit' }}>{o.stok}</b>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 4 }}>
                                <input
                                  type="number"
                                  min="0"
                                  value={stokMasuk[o.id] || ''}
                                  onChange={(e) => setStokMasuk({ ...stokMasuk, [o.id]: e.target.value })}
                                  placeholder="+0"
                                  style={{ width: 64, padding: '6px 8px', border: '1.5px solid var(--line)', borderRadius: 8 }}
                                />
                                <button type="button" className="btn btn-green btn-small" onClick={() => tambahStok(o.id)}>
                                  + Stok
                                </button>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button type="button" className="btn btn-outline btn-small" onClick={() => bukaFormObat(o)}>
                                  Edit
                                </button>
                                <button type="button" className="btn btn-danger btn-small" onClick={() => hapusObat(o.id)}>
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ---------- REKAP EXCEL (ADMIN) ---------- */}
            {tab === 'rekap' && (
              <>
                <div className="section-head">
                  <h3>Rekap Pesanan</h3>
                </div>
                <div className="card">
                  <div className="field-row" style={{ alignItems: 'flex-end' }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Tanggal</label>
                      <input
                        type="date"
                        value={tglRekap}
                        disabled={rekapSemua}
                        onChange={(e) => setTglRekap(e.target.value)}
                      />
                    </div>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13.5, fontWeight: 700, paddingBottom: 10 }}>
                      <input
                        type="checkbox"
                        checked={rekapSemua}
                        onChange={(e) => setRekapSemua(e.target.checked)}
                      />
                      Semua tanggal
                    </label>
                  </div>
                  <div className="mt">
                    <button type="button" className="btn btn-primary btn-block" onClick={eksporCSV}>
                      Ekspor Rekap ke Excel (CSV)
                    </button>
                    <p className="muted center mt">
                      File CSV (pemisah titik koma, UTF-8 BOM) — bisa langsung dibuka di Excel.
                    </p>
                  </div>
                </div>
                <div className="card">
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Nomor</th>
                          <th>Pelanggan</th>
                          <th>Item</th>
                          <th className="num">Total</th>
                          <th>Bayar</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pesananRekap().length === 0 && (
                          <tr>
                            <td colSpan={7} className="muted">
                              Tidak ada pesanan pada filter ini.
                            </td>
                          </tr>
                        )}
                        {pesananRekap().map((p) => (
                          <tr key={p.id}>
                            <td>{fmtTanggal(p.tanggal)}</td>
                            <td>{p.nomor}</td>
                            <td>
                              {p.pelanggan}
                              <br />
                              <span className="muted">{p.username}</span>
                            </td>
                            <td>{p.items.map((it) => `${it.nama} (${it.satuan}) x${it.qty}`).join(', ')}</td>
                            <td className="num">{rupiah(p.total)}</td>
                            <td>{p.pembayaran}</td>
                            <td>
                              <span className={`badge ${BADGE_STATUS[p.status]}`}>{p.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ---------- PENGATURAN (ADMIN) ---------- */}
            {tab === 'pengaturan' && (
              <>
                <div className="section-head">
                  <h3>Pengaturan Toko</h3>
                </div>
                {pesanPengaturan && <div className="success">{pesanPengaturan}</div>}
                <form className="card" onSubmit={simpanPengaturanUmum}>
                  <h3>Info Toko</h3>
                  <div className="field">
                    <label>Nama Toko</label>
                    <input value={setNamaToko} onChange={(e) => setSetNamaToko(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Nomor WhatsApp Admin</label>
                    <input
                      value={setWa}
                      onChange={(e) => setSetWa(e.target.value)}
                      placeholder="628xxxxxxxxxx"
                      inputMode="tel"
                    />
                  </div>
                  <button className="btn btn-primary" type="submit">
                    Simpan Info Toko
                  </button>
                </form>
                <form className="card" onSubmit={gantiPasswordAdmin}>
                  <h3>Ganti Password Admin</h3>
                  <div className="field">
                    <label>Password Lama</label>
                    <input type="password" value={passLama} onChange={(e) => setPassLama(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Password Baru (min. 4 karakter)</label>
                    <input type="password" value={passBaru} onChange={(e) => setPassBaru(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Konfirmasi Password Baru</label>
                    <input type="password" value={passKonfirm} onChange={(e) => setPassKonfirm(e.target.value)} />
                  </div>
                  <button className="btn btn-primary" type="submit">
                    Ganti Password
                  </button>
                </form>
                <div className="card">
                  <h3>Akun Pelanggan Terdaftar</h3>
                  {akun.length === 0 ? (
                    <p className="muted">Belum ada pelanggan yang mendaftar.</p>
                  ) : (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Nama</th>
                            <th>Username</th>
                            <th>Terdaftar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {akun.map((a) => (
                            <tr key={a.username}>
                              <td>{a.nama}</td>
                              <td>{a.username}</td>
                              <td>{a.dibuat ? fmtTanggal(a.dibuat) : '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* ---------- Navigasi bawah gelap membulat ---------- */}
      <nav className="bottomnav">
        {user.peran === 'pelanggan' ? (
          <>
            <button type="button" className={tab === 'katalog' ? 'active' : ''} onClick={() => setTab('katalog')}>
              <span className="ico">⌂</span>Beranda
            </button>
            <button type="button" className={tab === 'cari' ? 'active' : ''} onClick={() => setTab('cari')}>
              <span className="ico">⌕</span>Cari
            </button>
            <div className="nav-center">
              <button
                type="button"
                className={`nav-center-btn${tab === 'keranjang' ? ' active' : ''}`}
                aria-label="Keranjang"
                onClick={() => setTab('keranjang')}
              >
                ▣
                {jumlahKeranjang() > 0 && <span className="cart-count">{jumlahKeranjang()}</span>}
              </button>
            </div>
            <button type="button" className={tab === 'favorit' ? 'active' : ''} onClick={() => setTab('favorit')}>
              <span className="ico">♥</span>Favorit
            </button>
            <button
              type="button"
              className={tab === 'profil' || tab === 'pesanan' ? 'active' : ''}
              onClick={() => setTab('profil')}
            >
              <span className="ico">◉</span>Profil
            </button>
          </>
        ) : (
          <>
            <button type="button" className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}>
              <span className="ico">▦</span>Dasbor
            </button>
            <button type="button" className={tab === 'pesanan' ? 'active' : ''} onClick={() => setTab('pesanan')}>
              <span className="ico">☰</span>Pesanan
            </button>
            <button type="button" className={tab === 'obat' ? 'active' : ''} onClick={() => setTab('obat')}>
              <span className="ico">✚</span>Obat
            </button>
            <button type="button" className={tab === 'rekap' ? 'active' : ''} onClick={() => setTab('rekap')}>
              <span className="ico">▤</span>Rekap
            </button>
            <button type="button" className={tab === 'pengaturan' ? 'active' : ''} onClick={() => setTab('pengaturan')}>
              <span className="ico">⚙</span>Pengaturan
            </button>
          </>
        )}
      </nav>
    </>
  );
}
