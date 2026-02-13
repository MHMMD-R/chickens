import { initializeApp } from "firebase/app";
import {
    getFirestore,
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyBUuVV3Vtu0ws1pYrAzjOax-Z6zrcuPzkU",
    authDomain: "chick-6e31a.firebaseapp.com",
    projectId: "chick-6e31a",
    storageBucket: "chick-6e31a.firebasestorage.app",
    messagingSenderId: "140622480456",
    appId: "1:140622480456:web:f19fe52d90de13d563047d",
    measurementId: "G-46BSKX1QF6",
};

// Initialize Firebase app
const app = initializeApp(firebaseConfig);

// Initialize Firestore with offline persistence (IndexedDB).
// persistentLocalCache enables offline-first: reads serve from cache,
// writes queue locally and sync when the network is available.
let db: ReturnType<typeof getFirestore>;
try {
    db = initializeFirestore(app, {
        localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
        }),
    });
} catch (e) {
    // Fallback: if persistence init fails (e.g. private browsing),
    // use default Firestore (memory-only cache).
    console.warn("[Firebase] Offline persistence unavailable, using memory cache:", e);
    db = getFirestore(app);
}

export { app, db };