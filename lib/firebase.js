// Inisialisasi Firebase (Cloud Firestore) untuk aplikasi Gudang Obat.
//
// Proyek Firebase "Gudang Obat" (TERPISAH dari proyek Absensi):
// Project ID gudang-obat1, Firestore asia-southeast2 (Jakarta),
// rules terbuka (allow read, write: if true;).

import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// Config Web App Firebase asli — proyek "Gudang Obat"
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
      : initializeApp(FIREBASE_CONFIG, 'gudang-obat');
    dbInstance = getFirestore(app);
    return dbInstance;
  } catch (e) {
    return null;
  }
}
