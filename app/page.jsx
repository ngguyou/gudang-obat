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

/* ================= Tahu Bakso Paang (merek Campur Sari) =================
   Data bersama (menu, akun, pesanan, pengaturan) di Firestore proyek
   gudang-obat1 supaya pesanan dari HP mana pun terlihat admin.
   Yang tetap di localStorage: keranjang, favorit, dan sesi login. */
const LS = {
  keranjang: 'tahu-bakso-paang-keranjang',
  favorit: 'tahu-bakso-paang-favorit',
  sesi: 'tahu-bakso-paang-sesi',
};

const KATEGORI = ['Taso', 'Frozen Food'];
const MAKS_PER_ITEM = 100; // maks 100 pcs/pack per item
const STOK_TIPIS = 10; // stok <= 10 dianggap menipis

/* Pilihan kemasan: harga per pcs TETAP, hanya beda kemasan.
   Taso: Satuan / Kemasan Vakum (Frozen). Frozen: hanya Kemasan Vakum. */
function kemasanOptions(m) {
  if (!m) return [];
  if (m.kategori === 'Taso') return [{ label: 'Satuan' }, { label: 'Kemasan Vakum (Frozen)' }];
  return [{ label: 'Kemasan Vakum' }];
}

/* ================= MENU ASLI (foto asli user, harga asli Rp2.000/pcs) =================
   Harga frozen pack Rp20.000 (isi 10 pcs) adalah asumsi — PERLU konfirmasi user.
   Stok awal 100 per item (placeholder, admin bisa ubah di Kelola Menu). */
const MENU_CONTOH = [
  { id: 'menu-01', nama: 'Taso Keju', kategori: 'Taso', harga: 2000, stok: 100, satuan: 'pcs', foto: '/menu/taso-keju.jpg', deskripsi: 'Tahu bakso isi 4 dengan topping keju, lengkap dengan saus.', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'menu-02', nama: 'Taso Jamur', kategori: 'Taso', harga: 2000, stok: 100, satuan: 'pcs', foto: '/menu/taso-jamur.jpg', deskripsi: 'Tahu bakso isi 4 dengan topping jamur, lengkap dengan saus.', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'menu-03', nama: 'Taso Mercon', kategori: 'Taso', harga: 2000, stok: 100, satuan: 'pcs', foto: '/menu/taso-mercon.jpg', deskripsi: 'Tahu bakso isi 4 dengan irisan cabai, pedas nampol, lengkap dengan saus.', populer: true, baru: false, rating: 0, ulasan: 0 },
  { id: 'menu-04', nama: 'Taso Sosis', kategori: 'Taso', harga: 2000, stok: 100, satuan: 'pcs', foto: '/menu/taso-sosis.jpg', deskripsi: 'Tahu bakso isi 4 dengan irisan sosis, lengkap dengan saus.', populer: false, baru: false, rating: 0, ulasan: 0 },
  { id: 'menu-05', nama: 'Tahu Bakso Frozen (Kemasan Vakum, isi 10 pcs)', kategori: 'Frozen Food', harga: 20000, stok: 100, satuan: 'pack', foto: '/menu/tahu-bakso-frozen.jpg', deskripsi: 'Tahu bakso kemasan vakum isi 10 pcs — awet dan praktis, tinggal kukus atau goreng di rumah.', populer: false, baru: true, rating: 0, ulasan: 0 },
];

const FOTO_MENU = MENU_CONTOH.map((m) => m.foto);

const PENGATURAN_AWAL = {
  adminUser: 'admin',
  adminPass: 'admin123',
  namaToko: 'Tahu Bakso Paang',
  waAdmin: '6282220753165',
  alamatToko: 'Purworejo, Jawa Tengah (alamat lengkap menyusul)',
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
function fmtTanggal(iso) {
  if (!iso) return '-';
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}
function rupiah(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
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

function bintang(rating) {
  const penuh = Math.round(rating || 0);
  return '★'.repeat(penuh) + '☆'.repeat(Math.max(0, 5 - penuh));
}

export default function Home() {
  const [ready, setReady] = useState(false);
  const [errFb, setErrFb] = useState(''); // pesan bila Firebase tidak bisa dijangkau
  const seedMenuRef = useRef(false); // cegah seed menu contoh berulang
  const [user, setUser] = useState(null); // { username, nama, peran: 'admin' | 'pelanggan' }
  const [menu, setMenu] = useState([]);
  const [akun, setAkun] = useState([]);
  const [pesanan, setPesanan] = useState([]);
  const [keranjang, setKeranjang] = useState([]); // [{ id, kemasanIdx, qty }]
  const [favorit, setFavorit] = useState([]); // [menuId]
  const [pengaturan, setPengaturan] = useState(PENGATURAN_AWAL);
  const [showInfo, setShowInfo] = useState(false);

  // Detail menu (halaman detail saat kartu diklik)
  const [detailId, setDetailId] = useState(null);
  const [detailKemasan, setDetailKemasan] = useState(0);
  const [detailQty, setDetailQty] = useState(1);

  // Tab: pelanggan = katalog | keranjang | pesanan ; admin = dashboard | pesanan | menu | rekap | pengaturan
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
  const [errCo, setErrCo] = useState('');
  const [orderSukses, setOrderSukses] = useState(null);
  const [coNama, setCoNama] = useState('');
  const [coHp, setCoHp] = useState('');
  const [coAlamat, setCoAlamat] = useState('');
  const [bayar, setBayar] = useState('Tunai'); // Tunai | Transfer | QRIS

  // Kelola menu
  const [formMenu, setFormMenu] = useState(null); // null = form tertutup; { ... } = tambah/edit
  const [stokMasuk, setStokMasuk] = useState({}); // { menuId: jumlah }
  const [pesanMenu, setPesanMenu] = useState('');

  // Rekap
  const [tglRekap, setTglRekap] = useState(hariIni());
  const [rekapSemua, setRekapSemua] = useState(false);

  // Pengaturan admin
  const [setNamaToko, setSetNamaToko] = useState('');
  const [setWa, setSetWa] = useState('');
  const [setAlamat, setSetAlamat] = useState('');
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

    // Menu: dengarkan real-time, urut sesuai daftar contoh; seed bila koleksi kosong.
    const unsubMenu = onSnapshot(
      query(collection(db, 'menu'), orderBy('urutan')),
      (snap) => {
        if (snap.empty && !seedMenuRef.current) {
          seedMenuRef.current = true;
          const batch = writeBatch(db);
          MENU_CONTOH.forEach((m, i) => {
            batch.set(doc(db, 'menu', m.id), { ...m, urutan: i, dibuatPada: serverTimestamp() });
          });
          batch.commit().catch(() => {});
          return;
        }
        setMenu(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setReady(true);
      },
      () => {
        setErrFb('Tidak bisa memuat data menu dari server. Periksa koneksi internet lalu buka ulang aplikasi.');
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

    // Pengaturan: dengarkan doc utama; seed bila belum ada.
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
      unsubMenu();
      unsubPesanan();
      unsubAkun();
      unsubPengaturan();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Penyimpan ----------
     Menu, akun, pesanan, dan pengaturan ditulis ke Firestore (state lokal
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
        masuk({ username: 'admin', nama: 'Admin Warung', peran: 'admin' });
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
      setErrAuth('Username "admin" dipakai untuk admin warung.');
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

  /* ---------- Keranjang (per baris: id menu + pilihan kemasan + jumlah pcs/pack) ---------- */
  function cariMenu(id) {
    return menu.find((m) => m.id === id);
  }
  function tambahKeranjang(id, kemasanIdx, qty) {
    const m = cariMenu(id);
    if (!m || m.stok <= 0) return;
    const idx = kemasanIdx || 0;
    const jumlah = Math.max(1, qty || 1);
    const sudah = keranjang.filter((x) => x.id === id).reduce((s, x) => s + x.qty, 0);
    if (sudah + jumlah > m.stok) {
      alert(`Stok ${m.nama} hanya ${m.stok} ${m.satuan}.`);
      return;
    }
    if (sudah + jumlah > MAKS_PER_ITEM) {
      alert(`Maksimal ${MAKS_PER_ITEM} ${m.satuan} per item.`);
      return;
    }
    const ada = keranjang.find((x) => x.id === id && x.kemasanIdx === idx);
    const baru = ada
      ? keranjang.map((x) =>
          x.id === id && x.kemasanIdx === idx ? { ...x, qty: x.qty + jumlah } : x
        )
      : [...keranjang, { id, kemasanIdx: idx, qty: jumlah }];
    simpanKeranjang(baru);
  }
  function ubahQtyKeranjang(id, kemasanIdx, qtyBaru) {
    const m = cariMenu(id);
    if (!m) return;
    if (qtyBaru <= 0) {
      simpanKeranjang(keranjang.filter((x) => !(x.id === id && x.kemasanIdx === kemasanIdx)));
      return;
    }
    const qtyLain = keranjang
      .filter((x) => x.id === id && x.kemasanIdx !== kemasanIdx)
      .reduce((s, x) => s + x.qty, 0);
    if (qtyLain + qtyBaru > m.stok) {
      alert(`Stok ${m.nama} hanya ${m.stok} ${m.satuan}.`);
      return;
    }
    if (qtyLain + qtyBaru > MAKS_PER_ITEM) {
      alert(`Maksimal ${MAKS_PER_ITEM} ${m.satuan} per item.`);
      return;
    }
    simpanKeranjang(
      keranjang.map((x) => (x.id === id && x.kemasanIdx === kemasanIdx ? { ...x, qty: qtyBaru } : x))
    );
  }
  function jumlahKeranjang() {
    return keranjang.reduce((s, k) => s + k.qty, 0);
  }
  function totalKeranjang() {
    return keranjang.reduce((s, k) => {
      const m = cariMenu(k.id);
      return s + (m ? m.harga * k.qty : 0);
    }, 0);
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
    const hp = coHp.replace(/[^0-9]/g, '');
    const alamat = coAlamat.trim();
    if (!nama) {
      setErrCo('Isi Nama Penerima.');
      return;
    }
    if (hp.length < 9) {
      setErrCo('Isi Nomor HP yang benar (minimal 9 digit).');
      return;
    }
    if (!alamat) {
      setErrCo('Isi Alamat Pengiriman.');
      return;
    }
    // Cek stok masih cukup
    for (const k of keranjang) {
      const m = cariMenu(k.id);
      if (!m || m.stok < k.qty) {
        setErrCo(`Stok ${m ? m.nama : 'menu'} tidak mencukupi.`);
        return;
      }
    }
    const tgl = hariIni();
    const urutan = pesanan.filter((p) => p.tanggal === tgl).length + 1;
    const nomor = `TB-${tgl.replace(/-/g, '')}-${String(urutan).padStart(3, '0')}`;
    const items = keranjang.map((k) => {
      const m = cariMenu(k.id);
      const kem = kemasanOptions(m)[k.kemasanIdx] || kemasanOptions(m)[0];
      return {
        id: m.id,
        nama: m.nama,
        qty: k.qty,
        satuan: m.satuan,
        kemasan: kem.label,
        harga: m.harga,
        subtotal: m.harga * k.qty,
      };
    });
    const total = items.reduce((s, it) => s + it.subtotal, 0);
    const order = {
      id: nomor,
      nomor,
      tanggal: tgl,
      jam: jamSekarang(),
      username: user.username,
      pelanggan: nama,
      hp,
      alamat,
      pembayaran: bayar,
      items,
      total,
      status: 'Diproses',
      dibuatPada: serverTimestamp(),
    };
    const db = getDb();
    if (!db) {
      setErrCo('Tidak tersambung ke server. Periksa koneksi lalu coba lagi.');
      return;
    }
    try {
      // Pesanan langsung terkonfirmasi: order + kurangi stok dalam satu batch
      const batch = writeBatch(db);
      batch.set(doc(db, 'pesanan', nomor), order);
      for (const it of items) {
        batch.update(doc(db, 'menu', it.id), { stok: increment(-it.qty) });
      }
      await batch.commit();
    } catch {
      setErrCo('Gagal membuat pesanan. Periksa koneksi lalu coba lagi.');
      return;
    }
    simpanKeranjang([]);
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
    // Konfirmasi (Menunggu -> Diproses): stok berkurang otomatis
    if (order.status === 'Menunggu' && statusBaru === 'Diproses') {
      for (const it of order.items) {
        const m = menu.find((x) => x.id === it.id);
        if (!m || m.stok < it.qty) {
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
          batch.update(doc(db, 'menu', it.id), { stok: increment(-it.qty) });
        }
      }
      // Batalkan pesanan yang sudah dikonfirmasi: stok dikembalikan
      if (statusBaru === 'Dibatalkan' && order.status === 'Diproses') {
        for (const it of order.items) {
          batch.update(doc(db, 'menu', it.id), { stok: increment(it.qty) });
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

  /* ---------- Kelola menu (admin) ---------- */
  function bukaFormMenu(item) {
    setPesanMenu('');
    setFormMenu(
      item
        ? { ...item }
        : { id: '', nama: '', kategori: KATEGORI[0], harga: '', stok: '', satuan: 'pcs', foto: FOTO_MENU[0], deskripsi: '', populer: false, baru: false }
    );
  }
  async function simpanFormMenu(e) {
    e.preventDefault();
    const f = formMenu;
    const nama = (f.nama || '').trim();
    const harga = Number(f.harga);
    const stok = Number(f.stok);
    if (!nama || !f.kategori || !(harga >= 0) || !(stok >= 0) || !f.satuan) {
      setPesanMenu('Isi nama, kategori, harga (>= 0), stok (>= 0), dan satuan dengan benar.');
      return;
    }
    const db = getDb();
    if (!db) {
      setPesanMenu('Tidak tersambung ke server.');
      return;
    }
    const data = {
      nama,
      kategori: f.kategori,
      harga,
      stok,
      satuan: (f.satuan || 'pcs').trim(),
      foto: (f.foto || FOTO_MENU[0]).trim(),
      deskripsi: (f.deskripsi || '').trim(),
      populer: !!f.populer,
      baru: !!f.baru,
      rating: Number(f.rating) || 0,
      ulasan: Number(f.ulasan) || 0,
    };
    try {
      if (f.id) {
        await updateDoc(doc(db, 'menu', f.id), data);
        setPesanMenu('Menu berhasil diubah.');
      } else {
        const idBaru = 'menu-' + Date.now();
        await setDoc(doc(db, 'menu', idBaru), { ...data, urutan: menu.length, dibuatPada: serverTimestamp() });
        setPesanMenu('Menu baru berhasil ditambahkan.');
      }
    } catch {
      setPesanMenu('Gagal menyimpan menu. Periksa koneksi lalu coba lagi.');
      return;
    }
    setFormMenu(null);
  }
  async function hapusMenu(id) {
    const m = cariMenu(id);
    if (!m) return;
    if (!window.confirm(`Hapus menu "${m.nama}" dari katalog?`)) return;
    const db = getDb();
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'menu', id));
    } catch {
      alert('Gagal menghapus menu. Periksa koneksi lalu coba lagi.');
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
      await updateDoc(doc(db, 'menu', id), { stok: increment(jml) });
      setStokMasuk({ ...stokMasuk, [id]: '' });
    } catch {
      alert('Gagal menambah stok. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Pengaturan (admin) ---------- */
  function bukaPengaturan() {
    setSetNamaToko(pengaturan.namaToko);
    setSetWa(pengaturan.waAdmin);
    setSetAlamat(pengaturan.alamatToko || '');
    setPassLama('');
    setPassBaru('');
    setPassKonfirm('');
    setPesanPengaturan('');
  }
  function simpanPengaturanUmum(e) {
    e.preventDefault();
    const namaToko = setNamaToko.trim();
    const wa = setWa.replace(/[^0-9]/g, '');
    const alamatToko = setAlamat.trim();
    if (!namaToko) {
      setPesanPengaturan('Nama warung tidak boleh kosong.');
      return;
    }
    if (!wa) {
      setPesanPengaturan('Nomor WhatsApp admin tidak boleh kosong.');
      return;
    }
    setPengaturan({ ...pengaturan, namaToko, waAdmin: wa, alamatToko });
    tulisPengaturan({ namaToko, waAdmin: wa, alamatToko });
    setPesanPengaturan('Pengaturan warung berhasil disimpan.');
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
    const header = ['Nama Item', 'Akun Pemesanan', 'Jumlah'];
    const baris = list.flatMap((p) =>
      p.items.map((it) =>
        [
          it.nama,
          p.username,
          `${it.qty} ${it.satuan} (${it.kemasan || '-'}) — ${rupiah(it.subtotal ?? (it.harga || 0) * it.qty)}`,
        ]
          .map(csvEscape)
          .join(';')
      )
    );
    const isi = [header.map(csvEscape).join(';'), ...baris].join('\r\n');
    const namaFile = rekapSemua
      ? 'rekap-tahu-bakso-paang-semua.csv'
      : `rekap-tahu-bakso-paang-${tglRekap}.csv`;
    unduhCSV(namaFile, isi);
  }

  /* ---------- Turunan data ---------- */
  const menuTampil = menu.filter((m) => {
    let cocokKat = true;
    if (katAktif === 'Populer') cocokKat = !!m.populer;
    else if (katAktif === 'Baru') cocokKat = !!m.baru;
    else if (katAktif !== 'Semua') cocokKat = m.kategori === katAktif;
    const cocokCari = m.nama.toLowerCase().includes(cari.trim().toLowerCase());
    return cocokKat && cocokCari;
  });
  const pesananSaya = pesanan.filter((p) => user && p.username === user.username);
  const pesananHariIni = pesanan.filter((p) => p.tanggal === hariIni());
  const pemasukanHariIni = pesananHariIni
    .filter((p) => p.status !== 'Dibatalkan')
    .reduce((s, p) => s + (p.total || 0), 0);

  useEffect(() => {
    if (user && user.peran === 'admin' && tab === 'pengaturan') bukaPengaturan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Isi nama penerima dari akun saat masuk keranjang
  useEffect(() => {
    if (tab === 'keranjang' && user && !coNama) setCoNama(user.nama || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  if (!ready) {
    return (
      <div className="wrap">
        <p className="muted center" style={{ marginTop: 60 }}>
          Memuat Tahu Bakso Paang...
        </p>
      </div>
    );
  }

  /* ================= LAYAR LOGIN ================= */
  if (!user) {
    return (
      <div className="login-box anim-fade-in">
        <div className="login-logo">
          <img src="/logo-campur-sari.png" alt="Campur Sari" className="logo-mark-img" />
          <h1>Tahu Bakso Paang</h1>
          <p>Tahu bakso isi 4, Rp2.000/pcs. Bisa satuan, bisa kemasan vakum.</p>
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
              Admin Warung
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
        <p className="footer-note">{pengaturan.alamatToko}</p>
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

  function fotoMenu(m) {
    return m.foto || '/logo-campur-sari.png';
  }

  function kartuMenu(m, i) {
    const fav = favorit.includes(m.id);
    return (
      <div
        key={m.id}
        className="menu-card anim-fade-up"
        style={{ animationDelay: `${(i % 10) * 45}ms` }}
        onClick={() => bukaDetail(m.id)}
      >
        <div className="menu-img">
          <img
            src={fotoMenu(m)}
            alt={m.nama}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.src = '/logo-campur-sari.png';
            }}
          />
          {m.baru && <span className="menu-flag flag-baru">Baru</span>}
          {m.populer && <span className="menu-flag flag-populer">Populer</span>}
          <button
            type="button"
            className="fav-badge"
            aria-label="Favorit"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorit(m.id);
            }}
          >
            {fav ? '♥' : '♡'}
          </button>
        </div>
        <span className="menu-cat">{m.kategori}</span>
        <h4>{m.nama}</h4>
        <p className="menu-desc">{m.deskripsi}</p>
        <div className="menu-foot">
          <div>
            <div className="menu-price">
              {rupiah(m.harga)}
              <small> /{m.satuan}</small>
            </div>
            <div className={`menu-stok ${m.stok <= 0 ? 'out' : m.stok <= STOK_TIPIS ? 'low' : 'ok'}`}>
              {m.stok <= 0 ? 'Stok habis' : `Stok: ${m.stok} ${m.satuan}`}
            </div>
          </div>
          <button
            type="button"
            className="btn-add-round"
            aria-label="Tambah ke keranjang"
            disabled={m.stok <= 0}
            onClick={(e) => {
              e.stopPropagation();
              tambahKeranjang(m.id, 0, 1);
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
      <div key={p.id} className="card anim-fade-up">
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
                {it.qty} {it.satuan} ({it.kemasan || '-'}) • {rupiah(it.harga || 0)}/{it.satuan}
              </p>
            </div>
            <div className="cart-item-right">
              <b>{rupiah(it.subtotal ?? (it.harga || 0) * it.qty)}</b>
            </div>
          </div>
        ))}
        <div className="cart-total">
          <span>Total</span>
          <span>{rupiah(p.total ?? p.items.reduce((s, it) => s + ((it.subtotal ?? (it.harga || 0) * it.qty) || 0), 0))}</span>
        </div>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          {p.pembayaran ? `Bayar: ${p.pembayaran} • ` : ''}
          {p.alamat}
          {p.hp ? ` • HP: ${p.hp}` : ''}
        </p>
        <div className="order-actions">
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
  const detailMenu = detailId ? cariMenu(detailId) : null;
  const detailKemasanOpts = detailMenu ? kemasanOptions(detailMenu) : [];
  const detailTotal = detailMenu ? detailMenu.harga * (Number(detailQty) || 0) : 0;

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <img src="/logo-campur-sari.png" alt="Campur Sari" className="logo-mark-img" />
          <div className="header-title">
            <h1>{pengaturan.namaToko}</h1>
            <p>{user.peran === 'admin' ? 'Admin Warung' : `Halo, ${user.nama}`}</p>
          </div>
          <button type="button" className="btn-icon" aria-label="Informasi" onClick={() => setShowInfo(true)}>
            ⋮
          </button>
          <button type="button" className="btn-logout" onClick={keluar}>
            Keluar
          </button>
        </div>
      </header>

      <div className="wrap anim-fade-in" key={tab + (user ? user.peran : '')}>
        {user.peran === 'pelanggan' && (
          <>
            {/* ---------- BERANDA ---------- */}
            {tab === 'katalog' && (
              <>
                <div className="hero">
                  <h2>Tahu Bakso Paang — Rp2.000/pcs.</h2>
                  <p>Tahu bakso isi 4, bisa satuan, bisa kemasan vakum. Pesan sekarang, diantar sampai rumah.</p>
                  <button
                    type="button"
                    className="hero-cta"
                    onClick={() => document.getElementById('pilihan')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    Pesan Sekarang
                  </button>
                  <div className="hero-dots">
                    <i className="on" />
                    <i />
                    <i />
                  </div>
                </div>

                <div className="promo-banner">
                  <img
                    src="/poster-tahu-bakso-paang.jpg"
                    alt="Promo Tahu Bakso Paang — Kemasan Vakum"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.parentElement.style.display = 'none';
                    }}
                  />
                </div>

                <input
                  className="searchbar"
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari menu, misal Taso Mercon..."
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
                {menuTampil.length === 0 ? (
                  <p className="muted">Tidak ada menu yang cocok dengan pencarianmu.</p>
                ) : (
                  <div className="menu-grid">{menuTampil.map((m, i) => kartuMenu(m, i))}</div>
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
                  placeholder="Cari menu, misal Taso Mercon..."
                  autoFocus
                />
                {blokChips()}
                <div className="section-head">
                  <h3>Hasil Pencarian</h3>
                </div>
                {menuTampil.length === 0 ? (
                  <p className="muted">Tidak ada menu yang cocok dengan pencarianmu.</p>
                ) : (
                  <div className="menu-grid">{menuTampil.map((m, i) => kartuMenu(m, i))}</div>
                )}
              </>
            )}

            {/* ---------- DETAIL MENU ---------- */}
            {tab === 'detail' && detailMenu && (
              <>
                <button type="button" className="back-btn" onClick={() => setTab('katalog')}>
                  ‹ Kembali
                </button>
                <div className="detail-img">
                  <img
                    src={fotoMenu(detailMenu)}
                    alt={detailMenu.nama}
                    onError={(e) => {
                      e.currentTarget.src = '/logo-campur-sari.png';
                    }}
                  />
                </div>
                <span className="detail-cat">{detailMenu.kategori}</span>
                <h2 className="detail-name">{detailMenu.nama}</h2>
                <p className="detail-sub">
                  {detailMenu.stok > 0 ? `Stok tersedia: ${detailMenu.stok} ${detailMenu.satuan}` : 'Stok sedang habis'}
                </p>
                <div className="detail-price-row">
                  <div className="detail-price">
                    {rupiah(detailMenu.harga)}
                    <small> /{detailMenu.satuan}</small>
                  </div>
                  {detailMenu.rating > 0 && (
                    <div className="stars">
                      {bintang(detailMenu.rating)} <small>({detailMenu.ulasan})</small>
                    </div>
                  )}
                </div>
                <p className="muted">{detailMenu.deskripsi}</p>

                <div className="detail-label">Kemasan</div>
                <div className="kemasan-row">
                  {detailKemasanOpts.map((k, idx) => (
                    <button
                      key={k.label}
                      type="button"
                      className={`kemasan-chip${detailKemasan === idx ? ' active' : ''}`}
                      onClick={() => setDetailKemasan(idx)}
                    >
                      {k.label}
                      <small>{rupiah(detailMenu.harga)}/{detailMenu.satuan}</small>
                    </button>
                  ))}
                </div>

                <div className="detail-label">Jumlah ({detailMenu.satuan})</div>
                <div className="qty-row">
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="Kurangi"
                    onClick={() => setDetailQty(Math.max(1, (Number(detailQty) || 1) - 1))}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    className="qty-input"
                    min="1"
                    max={Math.min(MAKS_PER_ITEM, detailMenu.stok || MAKS_PER_ITEM)}
                    inputMode="numeric"
                    value={detailQty}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setDetailQty('');
                        return;
                      }
                      const v = Math.floor(Number(raw));
                      if (Number.isNaN(v)) return;
                      const maks = Math.max(1, Math.min(MAKS_PER_ITEM, detailMenu.stok || MAKS_PER_ITEM));
                      setDetailQty(Math.max(1, Math.min(maks, v)));
                    }}
                    onBlur={() => {
                      if (detailQty === '' || detailQty < 1) setDetailQty(1);
                    }}
                  />
                  <button
                    type="button"
                    className="qty-btn"
                    aria-label="Tambah"
                    onClick={() =>
                      setDetailQty(
                        Math.min(
                          Math.max(1, Math.min(MAKS_PER_ITEM, detailMenu.stok || MAKS_PER_ITEM)),
                          (Number(detailQty) || 1) + 1
                        )
                      )
                    }
                  >
                    +
                  </button>
                  <span className="muted">maks {Math.min(MAKS_PER_ITEM, detailMenu.stok || MAKS_PER_ITEM)} {detailMenu.satuan}</span>
                </div>

                <div className="detail-total">
                  <span>Total</span>
                  <b>{rupiah(detailTotal)}</b>
                </div>

                <div className="detail-actions">
                  <button
                    type="button"
                    className={`btn-fav${favorit.includes(detailMenu.id) ? ' on' : ''}`}
                    aria-label="Favorit"
                    onClick={() => toggleFavorit(detailMenu.id)}
                  >
                    {favorit.includes(detailMenu.id) ? '♥' : '♡'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={detailMenu.stok <= 0}
                    onClick={() => {
                      tambahKeranjang(detailMenu.id, detailKemasan, Number(detailQty) || 1);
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
                    Pesanan <b>{orderSukses.nomor}</b> berhasil dibuat! Status: Diproses — stok sudah berkurang otomatis.
                    <a
                      className="wa-btn"
                      href={`https://wa.me/${pengaturan.waAdmin}?text=${encodeURIComponent(
                        `Halo ${pengaturan.namaToko}, saya ${orderSukses.pelanggan}. Pesanan ${orderSukses.nomor} (${rupiah(orderSukses.total)}). Mohon diproses, terima kasih.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Konfirmasi via WhatsApp Penjual
                    </a>
                  </div>
                )}
                {keranjang.length === 0 ? (
                  <div className="card">
                    <p className="muted">Keranjang masih kosong. Yuk, pilih menu di Beranda.</p>
                    <button type="button" className="btn btn-primary" onClick={() => setTab('katalog')}>
                      Lihat Menu
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="card">
                      {keranjang.map((k) => {
                        const m = cariMenu(k.id);
                        if (!m) return null;
                        const kem = kemasanOptions(m)[k.kemasanIdx] || kemasanOptions(m)[0];
                        return (
                          <div key={`${k.id}-${k.kemasanIdx}`} className="cart-item">
                            <img
                              className="cart-thumb"
                              src={fotoMenu(m)}
                              alt={m.nama}
                              onError={(e) => {
                                e.currentTarget.src = '/logo-campur-sari.png';
                              }}
                            />
                            <div className="cart-item-info">
                              <b>{m.nama}</b>
                              <p>
                                {kem.label} • {rupiah(m.harga)}/{m.satuan}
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
                              <b>{rupiah(m.harga * k.qty)}</b>
                            </div>
                          </div>
                        );
                      })}
                      <div className="cart-total">
                        <span>Total</span>
                        <span>{rupiah(totalKeranjang())}</span>
                      </div>
                    </div>

                    <form className="card" onSubmit={handleCheckout}>
                      <h3>Checkout</h3>
                      {errCo && <div className="error">{errCo}</div>}
                      <div className="field">
                        <label>Nama Penerima</label>
                        <input value={coNama} onChange={(e) => setCoNama(e.target.value)} placeholder="Nama kamu" autoComplete="name" />
                      </div>
                      <div className="field">
                        <label>Nomor HP</label>
                        <input
                          value={coHp}
                          onChange={(e) => setCoHp(e.target.value)}
                          placeholder="08xxxxxxxxxx"
                          inputMode="tel"
                          autoComplete="tel"
                        />
                      </div>
                      <div className="field">
                        <label>Alamat Pengiriman</label>
                        <textarea value={coAlamat} onChange={(e) => setCoAlamat(e.target.value)} placeholder="Alamat lengkap pengiriman" rows={2} />
                      </div>
                      <div className="field">
                        <label>Pembayaran</label>
                        <div className="bayar-row">
                          {['Tunai', 'Transfer', 'QRIS'].map((b) => (
                            <button
                              key={b}
                              type="button"
                              className={`bayar-chip${bayar === b ? ' active' : ''}`}
                              onClick={() => setBayar(b)}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="cart-total">
                        <span>Total Bayar</span>
                        <span>{rupiah(totalKeranjang())}</span>
                      </div>
                      <button className="btn btn-primary" type="submit">
                        Buat Pesanan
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
                  <h3>Menu Favorit</h3>
                </div>
                {favorit.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada menu favorit. Ketuk ikon hati di kartu atau halaman detail menu.</p>
                  </div>
                ) : (
                  <div className="menu-grid">
                    {favorit.map((id, i) => {
                      const m = cariMenu(id);
                      return m ? kartuMenu(m, i) : null;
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
                    Butuh bantuan? Hubungi penjual:{' '}
                    <a href={`https://wa.me/${pengaturan.waAdmin}`} target="_blank" rel="noreferrer">
                      WhatsApp Penjual
                    </a>
                  </p>
                  <p className="muted" style={{ margin: '4px 0 0' }}>
                    Alamat warung: {pengaturan.alamatToko}
                  </p>
                </div>
                <div className="section-head">
                  <h3>Pesanan Saya</h3>
                </div>
                {pesananSaya.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada pesanan. Yuk pesan tahu bakso dulu.</p>
                    <button type="button" className="btn btn-primary" onClick={() => setTab('katalog')}>
                      Lihat Menu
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
            {/* ---------- DASHBOARD ---------- */}
            {tab === 'dashboard' && (
              <>
                <div className="section-head">
                  <h3>Dasbor Admin</h3>
                </div>
                <div className="grid-2">
                  <div className="card stat">
                    <div className="stat-label">Pesanan hari ini</div>
                    <div className="stat-value">{pesananHariIni.length}</div>
                  </div>
                  <div className="card stat">
                    <div className="stat-label">Pemasukan hari ini</div>
                    <div className="stat-value">{rupiah(pemasukanHariIni)}</div>
                  </div>
                </div>
                <div className="card">
                  <h3>Pesanan Terbaru</h3>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Nomor</th>
                          <th>Pelanggan</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pesanan.slice(0, 10).map((p) => (
                          <tr key={p.id}>
                            <td>{p.nomor}</td>
                            <td>
                              {p.pelanggan} ({p.username})
                            </td>
                            <td>
                              <span className={`badge ${BADGE_STATUS[p.status]}`}>{p.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pesanan.length === 0 && <p className="muted">Belum ada pesanan.</p>}
                  <p className="muted" style={{ margin: '12px 0 0' }}>
                    Stok berkurang otomatis saat pesanan dibuat. Kalau pesanan dibatalkan, stok dikembalikan.
                  </p>
                </div>
              </>
            )}

            {/* ---------- PESANAN ---------- */}
            {tab === 'pesanan' && (
              <>
                <div className="section-head">
                  <h3>Pesanan</h3>
                </div>
                {pesanan.length === 0 ? (
                  <div className="card">
                    <p className="muted">Belum ada pesanan masuk.</p>
                  </div>
                ) : (
                  pesanan.map((p) => kartuPesanan(p, true))
                )}
              </>
            )}

            {/* ---------- KELOLA MENU ---------- */}
            {tab === 'menu' && (
              <>
                <div className="section-head">
                  <h3>Kelola Menu</h3>
                  <button type="button" className="btn btn-primary btn-small" onClick={() => bukaFormMenu(null)}>
                    + Tambah Menu
                  </button>
                </div>
                {pesanMenu && <div className="success">{pesanMenu}</div>}
                {formMenu && (
                  <div className="card">
                    <form onSubmit={simpanFormMenu}>
                      <h3>{formMenu.id ? 'Edit Menu' : 'Tambah Menu'}</h3>
                      <div className="field">
                        <label>Nama Menu</label>
                        <input value={formMenu.nama} onChange={(e) => setFormMenu({ ...formMenu, nama: e.target.value })} placeholder="Contoh: Taso Mercon" />
                      </div>
                      <div className="field">
                        <label>Kategori</label>
                        <select value={formMenu.kategori} onChange={(e) => setFormMenu({ ...formMenu, kategori: e.target.value })}>
                          {KATEGORI.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label>Harga (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          value={formMenu.harga}
                          onChange={(e) => setFormMenu({ ...formMenu, harga: e.target.value })}
                          placeholder="2000"
                        />
                      </div>
                      <div className="field">
                        <label>Stok</label>
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          value={formMenu.stok}
                          onChange={(e) => setFormMenu({ ...formMenu, stok: e.target.value })}
                          placeholder="100"
                        />
                      </div>
                      <div className="field">
                        <label>Satuan</label>
                        <input value={formMenu.satuan} onChange={(e) => setFormMenu({ ...formMenu, satuan: e.target.value })} placeholder="pcs / pack" />
                      </div>
                      <div className="field">
                        <label>Foto</label>
                        <select value={FOTO_MENU.includes(formMenu.foto) ? formMenu.foto : '__lain'} onChange={(e) => setFormMenu({ ...formMenu, foto: e.target.value === '__lain' ? '' : e.target.value })}>
                          {FOTO_MENU.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                          <option value="__lain">Lainnya (ketik alamat foto)...</option>
                        </select>
                        {!FOTO_MENU.includes(formMenu.foto) && (
                          <input
                            style={{ marginTop: 8 }}
                            value={formMenu.foto}
                            onChange={(e) => setFormMenu({ ...formMenu, foto: e.target.value })}
                            placeholder="/menu/taso-keju.jpg"
                          />
                        )}
                      </div>
                      <div className="field">
                        <label>Deskripsi</label>
                        <textarea value={formMenu.deskripsi} onChange={(e) => setFormMenu({ ...formMenu, deskripsi: e.target.value })} rows={2} placeholder="Deskripsi singkat menu" />
                      </div>
                      <div className="field row">
                        <label>
                          <input type="checkbox" checked={!!formMenu.populer} onChange={(e) => setFormMenu({ ...formMenu, populer: e.target.checked })} /> Populer
                        </label>
                        <label>
                          <input type="checkbox" checked={!!formMenu.baru} onChange={(e) => setFormMenu({ ...formMenu, baru: e.target.checked })} /> Baru
                        </label>
                      </div>
                      <button className="btn btn-primary" type="submit">
                        Simpan Menu
                      </button>
                      <button type="button" className="btn btn-outline" onClick={() => setFormMenu(null)}>
                        Batal
                      </button>
                    </form>
                  </div>
                )}
                <div className="card">
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Menu</th>
                          <th>Harga</th>
                          <th>Stok</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {menu.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <img src={fotoMenu(m)} alt="" className="admin-thumb" />
                              <b>{m.nama}</b>
                              <br />
                              <small>{m.kategori}</small>
                            </td>
                            <td>
                              {rupiah(m.harga)}
                              <br />
                              <small>/{m.satuan}</small>
                            </td>
                            <td>
                              <span className={m.stok <= 0 ? 'stok-habis' : m.stok <= STOK_TIPIS ? 'stok-tipis' : ''}>
                                {m.stok} {m.satuan}
                              </span>
                              <br />
                              <input
                                type="number"
                                min="1"
                                inputMode="numeric"
                                className="input-mini"
                                placeholder="+ Stok"
                                value={stokMasuk[m.id] || ''}
                                onChange={(e) => setStokMasuk({ ...stokMasuk, [m.id]: e.target.value })}
                              />
                              <button type="button" className="btn btn-outline btn-mini" onClick={() => tambahStok(m.id)}>
                                + Stok
                              </button>
                            </td>
                            <td>
                              <button type="button" className="btn btn-outline btn-mini" onClick={() => bukaFormMenu(m)}>
                                Edit
                              </button>{' '}
                              <button type="button" className="btn btn-danger btn-mini" onClick={() => hapusMenu(m.id)}>
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {menu.length === 0 && <p className="muted">Belum ada menu. Tambahkan menu pertama.</p>}
                </div>
              </>
            )}

            {/* ---------- REKAP ---------- */}
            {tab === 'rekap' && (
              <>
                <div className="section-head">
                  <h3>Rekap Pesanan</h3>
                </div>
                <div className="card">
                  <label>
                    <input type="checkbox" checked={rekapSemua} onChange={(e) => setRekapSemua(e.target.checked)} /> Semua tanggal
                  </label>
                  <div className="field" style={{ marginTop: 12 }}>
                    <label>Tanggal</label>
                    <input
                      type="date"
                      value={tglRekap}
                      onChange={(e) => setTglRekap(e.target.value)}
                      disabled={rekapSemua}
                    />
                  </div>
                  <button type="button" className="btn btn-primary" onClick={eksporCSV}>
                    Unduh Rekap Excel (CSV)
                  </button>
                  <p className="muted">Format CSV dipisah titik koma (;) agar rapi dibuka di Excel.</p>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Nama Item</th>
                          <th>Akun Pemesanan</th>
                          <th>Jumlah</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pesananRekap().flatMap((p) =>
                          p.items.map((it, i) => (
                            <tr key={`${p.id}-${i}`}>
                              <td>{it.nama}</td>
                              <td>{p.username}</td>
                              <td>
                                {it.qty} {it.satuan} ({it.kemasan || '-'}) —{' '}
                                {rupiah(it.subtotal ?? (it.harga || 0) * it.qty)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  {pesananRekap().length === 0 && <p className="muted">Tidak ada pesanan pada tanggal ini.</p>}
                </div>
              </>
            )}

            {/* ---------- PENGATURAN ---------- */}
            {tab === 'pengaturan' && (
              <>
                <div className="section-head">
                  <h3>Pengaturan</h3>
                </div>
                <div className="card">
                  <form onSubmit={simpanPengaturanUmum}>
                    <h3>Info Warung</h3>
                    {pesanPengaturan && <div className="success">{pesanPengaturan}</div>}
                    <div className="field">
                      <label>Nama Warung</label>
                      <input value={setNamaToko} onChange={(e) => setSetNamaToko(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Nomor WhatsApp Admin</label>
                      <input value={setWa} onChange={(e) => setSetWa(e.target.value)} placeholder="628xxxxxxxxxx" inputMode="tel" />
                    </div>
                    <div className="field">
                      <label>Alamat Warung</label>
                      <textarea value={setAlamat} onChange={(e) => setSetAlamat(e.target.value)} rows={2} placeholder="Alamat warung" />
                    </div>
                    <button className="btn btn-primary" type="submit">
                      Simpan Info Warung
                    </button>
                  </form>
                </div>
                <div className="card">
                  <form onSubmit={gantiPasswordAdmin}>
                    <h3>Ganti Password Admin</h3>
                    <div className="field">
                      <label>Password Lama</label>
                      <input type="password" value={passLama} onChange={(e) => setPassLama(e.target.value)} autoComplete="current-password" />
                    </div>
                    <div className="field">
                      <label>Password Baru (min. 4 karakter)</label>
                      <input type="password" value={passBaru} onChange={(e) => setPassBaru(e.target.value)} autoComplete="new-password" />
                    </div>
                    <div className="field">
                      <label>Konfirmasi Password Baru</label>
                      <input type="password" value={passKonfirm} onChange={(e) => setPassKonfirm(e.target.value)} autoComplete="new-password" />
                    </div>
                    <button className="btn btn-primary" type="submit">
                      Ganti Password
                    </button>
                  </form>
                </div>
                <div className="card">
                  <h3>Pelanggan Terdaftar ({akun.length})</h3>
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Nama</th>
                          <th>Username</th>
                        </tr>
                      </thead>
                      <tbody>
                        {akun.map((a) => (
                          <tr key={a.username}>
                            <td>{a.nama}</td>
                            <td>{a.username}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {akun.length === 0 && <p className="muted">Belum ada pelanggan terdaftar.</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* ---------- BOTTOM NAV ---------- */}
      {user && user.peran === 'pelanggan' && (
        <nav className="bottom-nav">
          <button
            type="button"
            className={`nav-item${tab === 'katalog' ? ' active' : ''}`}
            onClick={() => setTab('katalog')}
          >
            <span className="nav-ico">⌂</span>
            Beranda
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'cari' ? ' active' : ''}`}
            onClick={() => setTab('cari')}
          >
            <span className="nav-ico">⌕</span>
            Cari
          </button>
          <button
            type="button"
            className={`nav-item nav-center${tab === 'keranjang' ? ' active' : ''}`}
            onClick={() => setTab('keranjang')}
          >
            <span className="nav-center-ico">
              🛒
              {jumlahKeranjang() > 0 && (
                <span className="badge-cart" key={jumlahKeranjang()}>
                  {jumlahKeranjang()}
                </span>
              )}
            </span>
            Keranjang
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'favorit' ? ' active' : ''}`}
            onClick={() => setTab('favorit')}
          >
            <span className="nav-ico">♥</span>
            Favorit
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'profil' || tab === 'pesanan' ? ' active' : ''}`}
            onClick={() => setTab('profil')}
          >
            <span className="nav-ico">☺</span>
            Profil
          </button>
        </nav>
      )}
      {user && user.peran === 'admin' && (
        <nav className="bottom-nav">
          <button
            type="button"
            className={`nav-item${tab === 'dashboard' ? ' active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            <span className="nav-ico">▦</span>
            Dasbor
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'pesanan' ? ' active' : ''}`}
            onClick={() => setTab('pesanan')}
          >
            <span className="nav-ico">≡</span>
            Pesanan
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'menu' ? ' active' : ''}`}
            onClick={() => setTab('menu')}
          >
            <span className="nav-ico">🍲</span>
            Menu
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'rekap' ? ' active' : ''}`}
            onClick={() => setTab('rekap')}
          >
            <span className="nav-ico">▤</span>
            Rekap
          </button>
          <button
            type="button"
            className={`nav-item${tab === 'pengaturan' ? ' active' : ''}`}
            onClick={() => setTab('pengaturan')}
          >
            <span className="nav-ico">⚙</span>
            Pengaturan
          </button>
        </nav>
      )}

      {/* ---------- POPUP INFORMASI ---------- */}
      {showInfo && (
        <div className="info-overlay" onClick={() => setShowInfo(false)}>
          <div className="info-card anim-pop" onClick={(e) => e.stopPropagation()}>
            <img src="/logo-campur-sari.png" alt="Campur Sari" className="logo-mark-img" />
            <h3>{pengaturan.namaToko}</h3>
            <p>
              Tahu bakso isi 4 dengan harga Rp2.000/pcs. Bisa dibeli satuan, bisa juga kemasan vakum (frozen) untuk
              stok di rumah — tinggal kukus atau goreng.
            </p>
            <p>
              Pesan lewat aplikasi, bayar tunai, transfer, atau QRIS. Pesananmu langsung diproses dan diantar sampai
              rumah.
            </p>
            <p className="muted">
              Alamat: {pengaturan.alamatToko}
              <br />
              WhatsApp:{' '}
              <a href={`https://wa.me/${pengaturan.waAdmin}`} target="_blank" rel="noreferrer">
                {pengaturan.waAdmin}
              </a>
            </p>
            <button type="button" className="btn btn-primary" onClick={() => setShowInfo(false)}>
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
}
