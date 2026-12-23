
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
    getFirestore
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCe9Y6d06ez4ffjRNjAAMrgffY3lcYi6zQ",
    authDomain: "schedule-app-850d8.firebaseapp.com",
    projectId: "schedule-app-850d8",
    storageBucket: "schedule-app-850d8.firebasestorage.app",
    messagingSenderId: "764555240026",
    appId: "1:764555240026:web:480a34b289e5dd8590ae63"
};

// Firebase初期化
const app = initializeApp(firebaseConfig);

// Authentication
export const auth = getAuth(app);

// Firestore
export const db = getFirestore(app);
