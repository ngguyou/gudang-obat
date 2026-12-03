// Inisialisasi Firebase (Cloud Firestore) untuk Dashboard Tahu Bakso Paang.
//
// Proyek Firebase "Gudang Obat" (TERPISAH dari proyek Absensi) — nama proyek
// di konsol Firebase tetap, yang dipakai hanya datanya:
// Project ID gudang-obat1, Firestore asia-southeast2 (Jakarta),
// rules terbuka (allow read, write: if true;).
// Data yang sama dipakai aplikasi toko Tahu Bakso Paang.

import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// Config Web App Firebase asli — proyek gudang-obat1
// (akun Google: bagusvian774@gmail.com, plan Spark, Analytics OFF).
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBChBLyz2JCG5_lhLcdN5YG7_rQluInzTw',
  authDomain: 'gudang-obat1.firebaseapp.com',
  projectId: 'gudang-obat1',
  storageBucket: 'gudang-obat1.firebasestorage.app',
  messagingSenderId: '287488789169',
  appId: '1:287488789169:web:7af4c3b51b6a497bfc3090',
};

let dbInstance = null;

// Mengembalikan instance Firestore (satu aplikasi saja).
export function getDb() {
  try {
    if (dbInstance) return dbInstance;
    const existing = getApps();
    const app = existing.length
      ? existing[0]
      : initializeApp(FIREBASE_CONFIG, 'dashboard-tahu-bakso');
    dbInstance = getFirestore(app);
    return dbInstance;
  } catch (e) {
    return null;
  }
}
