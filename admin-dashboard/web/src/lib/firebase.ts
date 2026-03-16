/**
 * Firebase configuration for Admin Dashboard
 * Uses same project as main app but with admin-specific initialization
 */
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
    apiKey: "AIzaSyBUuVV3Vtu0ws1pYrAzjOax-Z6zrcuPzkU",
    authDomain: "chick-6e31a.firebaseapp.com",
    projectId: "chick-6e31a",
    storageBucket: "chick-6e31a.firebasestorage.app",
    messagingSenderId: "140622480456",
    appId: "1:140622480456:web:f19fe52d90de13d563047d",
    measurementId: "G-46BSKX1QF6",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig, "admin-dashboard");

// Get services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);

export default app;
