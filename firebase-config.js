import { initializeApp } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-analytics.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-firestore.js"; // لإضافة قاعدة البيانات
import { getAuth } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-auth.js"; // لإضافة المصادقة

// إعدادات مشروع Firebase الخاصة بك
const firebaseConfig = {
  apiKey: "AIzaSyAHKpf_h8sH2tX-FHxiP5mKaZ00b89aug0",
  authDomain: "ecosort-d815f.firebaseapp.com",
  databaseURL: "https://ecosort-d815f-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "ecosort-d815f",
  storageBucket: "ecosort-d815f.firebasestorage.app",
  messagingSenderId: "844041991014",
  appId: "1:844041991014:web:b568bf7aeab83bec0bcea7",
  measurementId: "G-V7XLZ0R7F4"
};

// تهيئة Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// تهيئة الخدمات الإضافية التي قد تحتاجها لاحقاً
export const db = getFirestore(app);
export const auth = getAuth(app);

console.log("تم تهيئة Firebase بنجاح!");
