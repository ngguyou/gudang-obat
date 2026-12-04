'use client';
import { useEffect, useRef, useState } from 'react';
import { getDb } from '../lib/firebase';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  writeBatch,
  increment,
} from 'firebase/firestore';

/* ================= Dashboard Tahu Bakso Paang (Campur Sari) =================
   Dashboard admin TANPA login — langsung terbuka ke dashboard.
   Data (menu, pesanan, pengaturan) dibaca real-time dari Firestore proyek
   gudang-obat1, SAMA dengan aplikasi toko Tahu Bakso Paang.
   Tidak ada localStorage untuk data pesanan/menu. */

const STOK_TIPIS = 10; // stok < 10 dianggap menipis

/* ================= Helper ================= */
function hariIni() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
function fmtTanggal(iso) {
  if (!iso) return '-';
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}
/* Tanggal besok (YYYY-MM-DD) */
function tanggalBesok() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
/* Label jadwal pre-order: "Hari ini 10.00" / "Besok 10.00" */
function labelJadwal(tgl, jam) {
  if (!tgl) return jam ? jam.replace(':', '.') : '-';
  const hari = tgl === hariIni() ? 'Hari ini' : tgl === tanggalBesok() ? 'Besok' : fmtTanggal(tgl);
  return `${hari} ${jam ? jam.replace(':', '.') : ''}`.trim();
}
/* Konversi aman nilai waktu Firestore ke milidetik (Timestamp/seconds/angka/null) */
function waktuMs(v) {
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  if (typeof v === 'number') return v;
  const t = Date.parse(v);
  return Number.isNaN(t) ? 0 : t;
}
/* Jam tampil pesanan/saran: pakai field jam bila ada, kalau tidak dari dibuatPada */
function jamOf(d) {
  if (d && d.jam) return d.jam;
  const ms = waktuMs(d && d.dibuatPada);
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
function rupiah(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
}
function labelBayar(bayar) {
  if (bayar === 'tunai') return 'Tunai';
  if (bayar === 'voucher') return 'Voucher (Gratis)';
  if (bayar === 'voucher10') return 'Voucher 10%';
  if (bayar === 'qris') return 'QRIS';
  return bayar || '-';
}
function sapaan() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 19) return 'Selamat sore';
  return 'Selamat malam';
}

const BADGE_STATUS = {
  Menunggu: 'badge-menunggu',
  Diproses: 'badge-diproses',
  Selesai: 'badge-selesai',
  Dibatalkan: 'badge-batal',
};

/* ================= Ikon SVG kecil ================= */
function Icon({ size = 22, color = 'currentColor', children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
const IconHome = (p) => (
  <Icon {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V21h14V9.5" />
  </Icon>
);
const IconList = (p) => (
  <Icon {...p}>
    <path d="M8 6h13M8 12h13M8 18h13" />
    <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
  </Icon>
);
const IconBox = (p) => (
  <Icon {...p}>
    <path d="M21 8 12 3 3 8v8l9 5 9-5V8z" />
    <path d="M3 8l9 5 9-5M12 13v8" />
  </Icon>
);
const IconGear = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Icon>
);
const IconWallet = (p) => (
  <Icon {...p}>
    <path d="M20 7H4a2 2 0 0 1 0-4h14v4" />
    <path d="M20 7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5" />
    <path d="M16 13h.01" />
  </Icon>
);
const IconClock = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
);
const IconPin = (p) => (
  <Icon {...p}>
    <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </Icon>
);
const IconBell = (p) => (
  <Icon {...p}>
    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
    <path d="M13.7 20a2 2 0 0 1-3.4 0" />
  </Icon>
);
const IconCheck = (p) => (
  <Icon {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Icon>
);
const IconX = (p) => (
  <Icon {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Icon>
);
const IconPlus = (p) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
const IconExternal = (p) => (
  <Icon {...p}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <path d="M15 3h6v6M10 14 21 3" />
  </Icon>
);
const IconChart = (p) => (
  <Icon {...p}>
    <path d="M3 3v18h18" />
    <path d="M7 15v3M12 10v8M17 6v12" />
  </Icon>
);

export default function Dashboard() {
  const [menu, setMenu] = useState([]);
  const [pesanan, setPesanan] = useState([]);
  const [pengaturan, setPengaturan] = useState({
    namaToko: 'Tahu Bakso Paang',
    waAdmin: '6282220753165',
    alamatToko: 'Purworejo, Jawa Tengah (alamat lengkap menyusul)',
  });
  const [ready, setReady] = useState(false);
  const [errFb, setErrFb] = useState('');
  const [tab, setTab] = useState('beranda');
  const [slide, setSlide] = useState(0);
  const [filterTanggal, setFilterTanggal] = useState(hariIni());
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [stokMasuk, setStokMasuk] = useState({});
  const [fNama, setFNama] = useState('');
  const [fWa, setFWa] = useState('');
  const [fAlamat, setFAlamat] = useState('');
  const [fJamBuka, setFJamBuka] = useState('08:00');
  const [fJamTutup, setFJamTutup] = useState('21:00');
  const [pesanAtur, setPesanAtur] = useState('');
  const [toast, setToast] = useState('');
  const [installEvt, setInstallEvt] = useState(null);
  const [installTutup, setInstallTutup] = useState(false);
  const [tanyaBatal, setTanyaBatal] = useState(null);
  const [saran, setSaran] = useState([]);
  const [notifBuka, setNotifBuka] = useState(false);
  const [pesananDisorot, setPesananDisorot] = useState(null);
  const [notifTerakhirDibaca, setNotifTerakhirDibaca] = useState(() => {
    try {
      if (typeof window === 'undefined') return 0;
      const v = window.localStorage.getItem('cs-notif-terakhir-dibaca');
      return v ? Number(v) || 0 : Date.now();
    } catch {
      return Date.now();
    }
  });
  const toastTimer = useRef(null);
  const sorotTimer = useRef(null);
  const formAturSync = useRef(false);

  /* ---------- Muat data dari Firestore (real-time) ---------- */
  useEffect(() => {
    const db = getDb();
    if (!db) {
      setErrFb('Firebase belum tersambung. Periksa koneksi internet lalu buka ulang aplikasi.');
      setReady(true);
      return;
    }
    const unsubMenu = onSnapshot(
      query(collection(db, 'menu'), orderBy('urutan')),
      (snap) => {
        setMenu(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setReady(true);
      },
      () => {
        setErrFb('Tidak bisa memuat data menu dari server. Periksa koneksi lalu buka ulang.');
        setReady(true);
      }
    );
    const unsubPesanan = onSnapshot(
      query(collection(db, 'pesanan'), orderBy('dibuatPada', 'desc')),
      (snap) => {
        setPesanan(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    const unsubPengaturan = onSnapshot(
      doc(db, 'pengaturan', 'utama'),
      (snap) => {
        if (snap.exists()) {
          setPengaturan((prev) => ({ ...prev, ...snap.data() }));
        }
      },
      () => {}
    );
    const unsubSaran = onSnapshot(
      query(collection(db, 'saran'), orderBy('dibuatPada', 'desc')),
      (snap) => {
        setSaran(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );
    return () => {
      unsubMenu();
      unsubPesanan();
      unsubPengaturan();
      unsubSaran();
    };
  }, []);

  /* ---------- Isi form pengaturan sekali saat data pertama tiba ---------- */
  useEffect(() => {
    if (!formAturSync.current && pengaturan.namaToko) {
      formAturSync.current = true;
      setFNama(pengaturan.namaToko || '');
      setFWa(pengaturan.waAdmin || '');
      setFAlamat(pengaturan.alamatToko || '');
      setFJamBuka(pengaturan.jamBuka || '08:00');
      setFJamTutup(pengaturan.jamTutup || '21:00');
    }
  }, [pengaturan]);

  /* ---------- Carousel otomatis ---------- */
  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % 3), 4500);
    return () => clearInterval(t);
  }, []);

  /* ---------- Banner install PWA ---------- */
  useEffect(() => {
    const h = (e) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  function showToast(msg) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3000);
  }

  function pasangAplikasi() {
    if (!installEvt) return;
    installEvt.prompt();
    installEvt.userChoice.finally(() => setInstallEvt(null));
  }

  /* ---------- Statistik ---------- */
  const tglHariIni = hariIni();
  const pesananHariIni = pesanan.filter((p) => p.tanggal === tglHariIni);
  const omzetHariIni = pesananHariIni
    .filter((p) => p.status !== 'Dibatalkan')
    .reduce((s, p) => s + (Number(p.total) || 0), 0);
  const perluDiproses = pesanan.filter((p) => p.status === 'Diproses').length;
  const stokMenipis = menu.filter((m) => Number(m.stok) < STOK_TIPIS);
  const pesananTerbaru = pesanan.slice(0, 5);
  const pesananFilter = pesanan.filter(
    (p) =>
      (filterTanggal ? p.tanggal === filterTanggal : true) &&
      (filterStatus === 'Semua' ? true : p.status === filterStatus)
  );

  /* ---------- Notifikasi: pesanan + saran baru (real-time dari onSnapshot) ---------- */
  const notifBelumDibaca =
    pesanan.filter((p) => waktuMs(p.dibuatPada) > notifTerakhirDibaca).length +
    saran.filter((s) => waktuMs(s.dibuatPada) > notifTerakhirDibaca).length;
  const notifDaftar = [
    ...pesanan.map((p) => ({
      jenis: 'pesanan',
      id: p.id,
      ms: waktuMs(p.dibuatPada),
      judul: `Pesanan baru ${p.nomor || ''} · ${p.pelanggan || '-'} · ${rupiah(p.total)}`,
      jam: jamOf(p),
    })),
    ...saran.map((s) => ({
      jenis: 'saran',
      id: s.id,
      ms: waktuMs(s.dibuatPada),
      judul: `Saran baru dari ${s.nama || '-'}: ${s.saran || '-'}`,
      jam: jamOf(s),
    })),
  ]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 20);

  function tandaiNotifDibaca() {
    const sekarang = Date.now();
    setNotifTerakhirDibaca(sekarang);
    try {
      window.localStorage.setItem('cs-notif-terakhir-dibaca', String(sekarang));
    } catch {}
  }

  function bukaNotif() {
    tandaiNotifDibaca();
    setNotifBuka((v) => !v);
  }

  function klikNotif(item) {
    setNotifBuka(false);
    if (item.jenis === 'pesanan') {
      setTab('pesanan');
      setPesananDisorot(item.id);
      if (sorotTimer.current) clearTimeout(sorotTimer.current);
      sorotTimer.current = setTimeout(() => setPesananDisorot(null), 2500);
      setTimeout(() => {
        document.getElementById('pesanan-' + item.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    } else {
      setTab('beranda');
      setTimeout(() => {
        document.getElementById('saran-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }

  /* ---------- Pesanan: ubah status (pola sama seperti aplikasi toko) ---------- */
  async function ubahStatus(order, statusBaru) {
    if (order.status === 'Selesai' || order.status === 'Dibatalkan') return;
    const db = getDb();
    if (!db) {
      alert('Tidak tersambung ke server.');
      return;
    }
    if (order.status === 'Menunggu' && statusBaru === 'Diproses') {
      for (const it of order.items || []) {
        const m = menu.find((x) => x.id === it.id);
        if (!m || Number(m.stok) < Number(it.qty)) {
          alert(`Stok ${it.nama} tidak mencukupi untuk konfirmasi pesanan ini.`);
          return;
        }
      }
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'pesanan', order.id), { status: statusBaru });
      if (order.status === 'Menunggu' && statusBaru === 'Diproses') {
        for (const it of order.items || []) {
          batch.update(doc(db, 'menu', it.id), { stok: increment(-it.qty) });
        }
      }
      // Batalkan pesanan yang sudah diproses: stok dikembalikan
      if (statusBaru === 'Dibatalkan' && order.status === 'Diproses') {
        for (const it of order.items || []) {
          batch.update(doc(db, 'menu', it.id), { stok: increment(it.qty) });
        }
      }
      await batch.commit();
      setTanyaBatal(null);
      showToast(
        statusBaru === 'Selesai'
          ? `Pesanan ${order.nomor} ditandai selesai.`
          : statusBaru === 'Dibatalkan'
            ? `Pesanan ${order.nomor} dibatalkan, stok dikembalikan.`
            : `Pesanan ${order.nomor} diproses.`
      );
    } catch {
      alert('Gagal mengubah status pesanan. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Stok: tambah stok ---------- */
  async function tambahStok(id, jml) {
    const n = Number(jml);
    if (!(n > 0)) {
      alert('Isi jumlah stok masuk (lebih dari 0).');
      return;
    }
    const db = getDb();
    if (!db) return;
    try {
      await updateDoc(doc(db, 'menu', id), { stok: increment(n) });
      setStokMasuk((prev) => ({ ...prev, [id]: '' }));
      showToast(`Stok bertambah ${n}.`);
    } catch {
      alert('Gagal menambah stok. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Pengaturan: simpan ---------- */
  async function simpanPengaturan(e) {
    e.preventDefault();
    const nama = fNama.trim();
    const wa = fWa.trim();
    const alamat = fAlamat.trim();
    if (!nama) {
      setPesanAtur('Isi nama toko.');
      return;
    }
    const db = getDb();
    if (!db) {
      setPesanAtur('Tidak tersambung ke server.');
      return;
    }
    try {
      await setDoc(
        doc(db, 'pengaturan', 'utama'),
        {
          namaToko: nama,
          waAdmin: wa,
          alamatToko: alamat,
          jamBuka: fJamBuka || '08:00',
          jamTutup: fJamTutup || '21:00',
        },
        { merge: true }
      );
      setPesanAtur('Pengaturan berhasil disimpan.');
      showToast('Pengaturan berhasil disimpan.');
    } catch {
      setPesanAtur('Gagal menyimpan pengaturan. Periksa koneksi lalu coba lagi.');
    }
  }

  /* ---------- Kartu pesanan (dipakai di Beranda & tab Pesanan) ---------- */
  function kartuPesanan(p, i) {
    return (
      <article
        key={p.id}
        id={'pesanan-' + p.id}
        className={`order-card${pesananDisorot === p.id ? ' pesanan-sorot' : ''}`}
        style={{ animationDelay: `${0.15 + (i % 5) * 0.07}s` }}
      >
        <div className="order-head">
          <div>
            <b className="order-nomor">{p.nomor}</b>
            <div className="order-meta">
              {fmtTanggal(p.tanggal)}
              {p.jam ? ` • ${p.jam}` : ''} • {p.pelanggan || '-'}
            </div>
          </div>
          <span className={`badge ${BADGE_STATUS[p.status] || 'badge-menunggu'}`}>
            {p.status}
          </span>
        </div>
        {p.preOrder ? (
          <div className="preorder-tag">
            <span className="badge badge-preorder">PRE-ORDER</span>
            <span className="preorder-jadwal">{labelJadwal(p.jadwalTanggal, p.jadwalJam)}</span>
          </div>
        ) : null}
        <ul className="order-items">
          {(p.items || []).map((it, j) => (
            <li key={j}>
              {it.nama} — {it.qty} {it.satuan}
              {it.kemasan ? ` (${it.kemasan})` : ''}
              <span>{rupiah(it.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="order-foot">
          <div>
            {p.subtotal && Number(p.subtotal) > Number(p.total) ? (
              <div className="order-meta">
                Subtotal <s>{rupiah(p.subtotal)}</s>
              </div>
            ) : null}
            <div className="order-total">{rupiah(p.total)}</div>
            <div className="order-meta">
              {labelBayar(p.pembayaran)}
              {p.diskon ? ` • Diskon ${p.diskon}%` : ''}
              {p.hp ? ` • ${p.hp}` : ''}
            </div>
            {p.alamat ? <div className="order-meta">{p.alamat}</div> : null}
          </div>
          <div className="order-aksi">
            {p.status === 'Menunggu' ? (
              <button
                type="button"
                className="btn-aksi green"
                onClick={() => ubahStatus(p, 'Diproses')}
              >
                <IconCheck size={15} /> Proses
              </button>
            ) : null}
            {p.status === 'Diproses' ? (
              <button
                type="button"
                className="btn-aksi green"
                onClick={() => ubahStatus(p, 'Selesai')}
              >
                <IconCheck size={15} /> Selesai
              </button>
            ) : null}
            {p.status === 'Diproses' || p.status === 'Menunggu' ? (
              <button
                type="button"
                className="btn-aksi red"
                onClick={() => {
                  if (tanyaBatal === p.nomor) {
                    setTanyaBatal(null);
                    ubahStatus(p, 'Dibatalkan');
                  } else {
                    setTanyaBatal(p.nomor);
                  }
                }}
              >
                <IconX size={15} /> {tanyaBatal === p.nomor ? 'Yakin batalkan?' : 'Batalkan'}
              </button>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  const SLIDES = [
    {
      tag: 'RINGKASAN HARI INI',
      judul: `Omzet hari ini ${rupiah(omzetHariIni)}`,
      desc: `Dari ${pesananHariIni.length} pesanan hari ini (tidak termasuk yang dibatalkan).`,
    },
    {
      tag: 'PERLU DIPROSES',
      judul: `${perluDiproses} pesanan menunggu`,
      desc: 'Tandai Selesai setelah pesanan diantar atau diambil pelanggan.',
    },
    {
      tag: 'STOK',
      judul: `${stokMenipis.length} menu stok menipis`,
      desc: 'Tambah stok dari tab Stok sebelum kehabisan.',
    },
  ];

  const menuCepat = [
    { label: 'Pesanan', ikon: <IconList size={24} />, cls: 'qi-green', aksi: () => setTab('pesanan') },
    { label: 'Kelola Stok', ikon: <IconBox size={24} />, cls: 'qi-orange', aksi: () => setTab('stok') },
    { label: 'Pengaturan', ikon: <IconGear size={24} />, cls: 'qi-purple', aksi: () => setTab('pengaturan') },
  ];

  if (!ready) {
    return (
      <div className="app">
        <div className="empty-state">
          <div className="empty-icon">
            <IconChart size={36} color="#00AA13" />
          </div>
          <b>Memuat dashboard...</b>
          Menghubungkan ke server Firebase.
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      {tab === 'beranda' && (
        <div key="beranda" className="tab-fade">
          {/* ===== Header hijau ala Gojek ===== */}
          <header className="header">
            <div className="header-top">
              <img src="/logo-campur-sari.png" alt="Campur Sari" className="header-logo" />
              <div className="header-brand">
                {pengaturan.namaToko || 'Tahu Bakso Paang'}
                <small>DASHBOARD ADMIN • CAMPUR SARI</small>
              </div>
              <div className="header-actions">
                <button
                  type="button"
                  className="notif-bell"
                  aria-label="Notifikasi"
                  aria-expanded={notifBuka}
                  onClick={bukaNotif}
                >
                  <IconBell size={20} color="#fff" />
                  {notifBelumDibaca > 0 ? (
                    <span className="notif-badge">{notifBelumDibaca > 99 ? '99+' : notifBelumDibaca}</span>
                  ) : null}
                </button>
              </div>
            </div>
            <p className="header-greet">{sapaan()}, Admin!</p>
            <h1 className="header-name">Kelola pesanan &amp; stok hari ini</h1>
            <div className="header-loc">
              <IconPin size={15} color="#fff" />
              {pengaturan.alamatToko || 'Purworejo, Jawa Tengah'}
            </div>
          </header>

          {errFb ? <div className="info-note danger">{errFb}</div> : null}

          {/* ===== Kartu statistik ===== */}
          <div className="stat-grid">
            <div className="stat-card" style={{ animationDelay: '0.1s' }}>
              <span className="stat-icon qi-green">
                <IconList size={22} />
              </span>
              <div>
                <div className="stat-label">Pesanan Hari Ini</div>
                <div className="stat-value">{pesananHariIni.length}</div>
              </div>
            </div>
            <div className="stat-card" style={{ animationDelay: '0.16s' }}>
              <span className="stat-icon qi-green">
                <IconWallet size={22} />
              </span>
              <div>
                <div className="stat-label">Omzet Hari Ini</div>
                <div className="stat-value">{rupiah(omzetHariIni)}</div>
              </div>
            </div>
            <div className="stat-card" style={{ animationDelay: '0.22s' }}>
              <span className="stat-icon qi-orange">
                <IconClock size={22} />
              </span>
              <div>
                <div className="stat-label">Perlu Diproses</div>
                <div className="stat-value">{perluDiproses}</div>
              </div>
            </div>
            <div className="stat-card" style={{ animationDelay: '0.28s' }}>
              <span className="stat-icon qi-red">
                <IconBox size={22} />
              </span>
              <div>
                <div className="stat-label">Stok Menipis</div>
                <div className="stat-value">{stokMenipis.length}</div>
                <div className="stat-sub">stok &lt; {STOK_TIPIS}</div>
              </div>
            </div>
          </div>

          {/* ===== Banner install PWA ===== */}
          {installEvt && !installTutup && (
            <div className="install-banner">
              <img src="/icon-192.png" alt="Dashboard Tahu Bakso Paang" />
              <p>
                <b>Pasang Dashboard Tahu Bakso</b>
                <br />
                Pantau pesanan lebih cepat dari layar utama.
              </p>
              <button className="btn-install" onClick={pasangAplikasi}>
                Pasang
              </button>
              <button
                className="install-close"
                aria-label="Tutup banner"
                onClick={() => setInstallTutup(true)}
              >
                ✕
              </button>
            </div>
          )}

          {/* ===== Carousel ringkasan ===== */}
          <div className="carousel">
            <div
              className="carousel-track"
              style={{ transform: `translateX(-${slide * 100}%)` }}
            >
              {SLIDES.map((s, i) => (
                <div key={i} className={`carousel-slide slide-${i}`}>
                  <span className="carousel-tag">{s.tag}</span>
                  <h2 className="carousel-title">{s.judul}</h2>
                  <p className="carousel-desc">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="carousel-dots">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  className={`carousel-dot${slide === i ? ' active' : ''}`}
                  aria-label={'Ringkasan ' + (i + 1)}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>
          </div>

          {/* ===== Menu cepat ===== */}
          <h2 className="section-title" style={{ animationDelay: '0.3s' }}>
            Menu Cepat
          </h2>
          <div className="quick-grid">
            {menuCepat.map((m, i) => (
              <button
                key={m.label}
                className="quick-item"
                style={{ animationDelay: `${i * 70}ms` }}
                onClick={m.aksi}
              >
                <span className={`quick-icon ${m.cls}`}>{m.ikon}</span>
                {m.label}
              </button>
            ))}
          </div>

          {/* ===== Pesanan terbaru ===== */}
          <h2 className="section-title" style={{ animationDelay: '0.42s' }}>
            Pesanan Terbaru
          </h2>
          {pesananTerbaru.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconList size={36} color="#00AA13" />
              </div>
              <b>Belum ada pesanan</b>
              Pesanan baru dari aplikasi toko akan muncul di sini otomatis.
            </div>
          ) : (
            <div className="order-list">{pesananTerbaru.map((p, i) => kartuPesanan(p, i))}</div>
          )}
          {pesanan.length > 5 ? (
            <div style={{ textAlign: 'center', margin: '14px 18px 0' }}>
              <button type="button" className="btn-aksi ghost" onClick={() => setTab('pesanan')}>
                Lihat semua {pesanan.length} pesanan
              </button>
            </div>
          ) : null}

          {/* ===== Saran menu dari pembeli ===== */}
          <h2 id="saran-section" className="section-title" style={{ animationDelay: '0.48s' }}>
            Saran Menu dari Pembeli{saran.length ? ` (${saran.length})` : ''}
          </h2>
          {saran.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconList size={36} color="#00AA13" />
              </div>
              <b>Belum ada saran menu</b>
              Saran menu dari pembeli akan muncul di sini otomatis.
            </div>
          ) : (
            <div className="order-list">
              {saran.map((s, i) => (
                <article
                  key={s.id}
                  className="order-card"
                  style={{ animationDelay: `${0.15 + (i % 5) * 0.07}s` }}
                >
                  <div className="order-head">
                    <div>
                      <b className="order-nomor">{s.nama || '-'}</b>
                      <div className="order-meta">
                        {s.tanggal ? fmtTanggal(s.tanggal) : ''}
                        {s.tanggal && s.jam ? ` • ${s.jam}` : s.jam || ''}
                      </div>
                    </div>
                  </div>
                  <div className="saran-teks">{s.saran || '-'}</div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'pesanan' && (
        <div key="pesanan" className="tab-fade">
          <div className="page-head">
            <h1>Pesanan</h1>
            <p>
              {pesananFilter.length} pesanan
              {filterTanggal ? ` • ${fmtTanggal(filterTanggal)}` : ' • semua tanggal'}
              {filterStatus !== 'Semua' ? ` • ${filterStatus}` : ''}
            </p>
          </div>

          <div className="filter-bar">
            <label>
              Tanggal
              <input
                type="date"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn-aksi ghost"
              onClick={() => setFilterTanggal('')}
            >
              Semua tanggal
            </button>
          </div>

          <div className="chip-row chip-row-pad">
            {['Semua', 'Diproses', 'Selesai', 'Dibatalkan', 'Menunggu'].map((s) => (
              <button
                key={s}
                type="button"
                className={`chip${filterStatus === s ? ' active' : ''}`}
                onClick={() => setFilterStatus(s)}
              >
                {s}
              </button>
            ))}
          </div>

          {pesananFilter.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconList size={36} color="#00AA13" />
              </div>
              <b>Tidak ada pesanan</b>
              {pesanan.length === 0
                ? 'Belum ada pesanan sama sekali. Pesanan baru dari aplikasi toko akan muncul di sini otomatis.'
                : 'Tidak ada pesanan yang cocok dengan filter ini. Coba ubah tanggal atau status.'}
            </div>
          ) : (
            <div className="order-list">{pesananFilter.map((p, i) => kartuPesanan(p, i))}</div>
          )}
        </div>
      )}

      {tab === 'stok' && (
        <div key="stok" className="tab-fade">
          <div className="page-head">
            <h1>Stok Menu</h1>
            <p>
              Stok berkurang otomatis saat pesanan dibuat dan kembali saat pesanan dibatalkan.
            </p>
          </div>

          {menu.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconBox size={36} color="#00AA13" />
              </div>
              <b>Belum ada menu</b>
              Menu dari aplikasi toko akan muncul di sini.
            </div>
          ) : (
            <div className="stock-list">
              {menu.map((m, i) => {
                const tipis = Number(m.stok) < STOK_TIPIS;
                return (
                  <div
                    key={m.id}
                    className="stock-card"
                    style={{ animationDelay: `${0.15 + i * 0.07}s` }}
                  >
                    <span className="stock-icon">{(m.nama || '?').charAt(0)}</span>
                    <div className="stock-info">
                      <b>{m.nama}</b>
                      <div className="stock-meta">
                        {m.kategori || '-'} • {rupiah(m.harga)}/{m.satuan || 'pcs'}
                      </div>
                      <div className={`stock-num${tipis ? ' rendah' : ''}`}>
                        Stok: {Number(m.stok)}
                        {tipis ? ' — Menipis!' : ''}
                      </div>
                    </div>
                    <div className="stock-actions">
                      <div className="stock-quick">
                        <button type="button" className="btn-aksi ghost" onClick={() => tambahStok(m.id, 10)}>
                          +10
                        </button>
                        <button type="button" className="btn-aksi ghost" onClick={() => tambahStok(m.id, 50)}>
                          +50
                        </button>
                      </div>
                      <div className="stock-manual">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          placeholder="Jumlah"
                          value={stokMasuk[m.id] || ''}
                          onChange={(e) =>
                            setStokMasuk((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn-aksi green"
                          onClick={() => tambahStok(m.id, stokMasuk[m.id])}
                        >
                          <IconPlus size={15} /> Simpan
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'pengaturan' && (
        <div key="pengaturan" className="tab-fade">
          <div className="page-head">
            <h1>Pengaturan</h1>
            <p>Diubah di sini langsung berlaku di aplikasi toko juga.</p>
          </div>

          <form className="form-card" onSubmit={simpanPengaturan}>
            <label className="form-label">
              Nama Toko
              <input
                className="form-input"
                type="text"
                value={fNama}
                onChange={(e) => setFNama(e.target.value)}
                placeholder="Tahu Bakso Paang"
              />
            </label>
            <label className="form-label">
              Nomor WA Admin
              <input
                className="form-input"
                type="tel"
                inputMode="numeric"
                value={fWa}
                onChange={(e) => setFWa(e.target.value)}
                placeholder="6282220753165"
              />
            </label>
            <label className="form-label">
              Alamat Warung
              <textarea
                className="form-input"
                rows={2}
                value={fAlamat}
                onChange={(e) => setFAlamat(e.target.value)}
                placeholder="Purworejo, Jawa Tengah"
              />
            </label>
            <label className="form-label">
              Jam Buka
              <input
                className="form-input"
                type="time"
                value={fJamBuka}
                onChange={(e) => setFJamBuka(e.target.value)}
              />
            </label>
            <label className="form-label">
              Jam Tutup
              <input
                className="form-input"
                type="time"
                value={fJamTutup}
                onChange={(e) => setFJamTutup(e.target.value)}
              />
            </label>
            {pesanAtur ? <p className="form-pesan">{pesanAtur}</p> : null}
            <button type="submit" className="btn-topup btn-simpan">
              Simpan Pengaturan
            </button>
          </form>

          <div className="info-note">
            <b>Dashboard tanpa login</b>
            Siapa pun yang memegang link dashboard ini bisa melihat pesanan dan
            mengubah status. Jangan sebarkan link sembarangan.
          </div>

          <div className="info-note netral">
            <b>Data tersimpan di server Firebase</b>
            Proyek gudang-obat1 — data yang sama dengan aplikasi toko Tahu Bakso
            Paang. Pesanan dari HP mana pun langsung terlihat di sini.
          </div>
        </div>
      )}

      {/* ===== Bottom navigation ===== */}
      <nav className="bottom-nav">
        <button
          type="button"
          className={`nav-item${tab === 'beranda' ? ' active' : ''}`}
          onClick={() => setTab('beranda')}
        >
          <IconHome size={22} />
          Beranda
        </button>
        <button
          type="button"
          className={`nav-item${tab === 'pesanan' ? ' active' : ''}`}
          onClick={() => setTab('pesanan')}
        >
          <IconList size={22} />
          Pesanan
          {perluDiproses > 0 ? <span className="nav-badge">{perluDiproses}</span> : null}
        </button>
        <button
          type="button"
          className={`nav-item${tab === 'stok' ? ' active' : ''}`}
          onClick={() => setTab('stok')}
        >
          <IconBox size={22} />
          Stok
        </button>
        <button
          type="button"
          className={`nav-item${tab === 'pengaturan' ? ' active' : ''}`}
          onClick={() => setTab('pengaturan')}
        >
          <IconGear size={22} />
          Pengaturan
        </button>
      </nav>

      {/* ===== Notifikasi: bottom sheet di level root (menutupi seluruh aplikasi) ===== */}
      <div
        className={`notif-backdrop${notifBuka ? ' open' : ''}`}
        onClick={() => setNotifBuka(false)}
        aria-hidden="true"
      />
      <div
        className={`notif-panel${notifBuka ? ' open' : ''}`}
        role="dialog"
        aria-label="Notifikasi"
        aria-hidden={!notifBuka}
      >
        <div className="notif-handle" aria-hidden="true" />
        <div className="notif-panel-head">
          <b>Notifikasi</b>
          <button type="button" className="notif-close" aria-label="Tutup notifikasi" onClick={() => setNotifBuka(false)}>
            ✕
          </button>
        </div>
        <div className="notif-aksi">
          <button type="button" className="notif-aksi-btn" onClick={tandaiNotifDibaca}>
            Tandai sudah dibaca
          </button>
          <button
            type="button"
            className="notif-aksi-btn utama"
            onClick={() => {
              setNotifBuka(false);
              setTab('pesanan');
            }}
          >
            Lihat Semua
          </button>
        </div>
        {notifDaftar.length === 0 ? (
          <p className="notif-kosong">Belum ada notifikasi baru.</p>
        ) : (
          <ul className="notif-list">
            {notifDaftar.map((n) => (
              <li key={`${n.jenis}-${n.id}`}>
                <button type="button" className="notif-item" onClick={() => klikNotif(n)}>
                  <span className={`notif-dot${n.jenis === 'saran' ? ' saran' : ''}`} />
                  <span className="notif-teks">
                    <span className="notif-judul">{n.judul}</span>
                    {n.jam ? <span className="notif-jam">{n.jam}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
