// =============================================
// js/auth.js — Firebase Authentication Module
// =============================================
import { auth, db } from "../firebase-config.js";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.10.0/firebase-firestore.js";

// =============================================
// LOGOUT
// =============================================
window.handleLogout = async function () {
    try {
        await signOut(auth);
        currentUser = null;
        selectedRole = null;
        showScreen('role-selection-screen');
        showToast('تم تسجيل الخروج بنجاح');
    } catch (e) {
        showToast('خطأ أثناء تسجيل الخروج');
    }
};

// =============================================
// LOGIN
// =============================================
window.handleLogin = async function (e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    if (!email || !password) {
        showToast('يرجى ملء جميع الحقول');
        return;
    }

    const btn = e.target.querySelector('button[type="submit"]') || e.target.querySelector('button');
    const originalText = btn ? btn.innerHTML : "";
    if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="margin-inline-end: 8px;"></i> جاري الدخول...';

    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const userDocRef = doc(db, 'users', userCredential.user.uid);
        const docSnap = await getDoc(userDocRef);

        if (docSnap.exists()) {
            const userData = docSnap.data();
            currentUser = userData;
            selectedRole = userData.role;
            updateUIWithUserData(userData);
            simulateLoginUI();
        } else {
            showToast('البريد أو الرقم السري غير صحيح');
        }
    } catch (error) {
        console.error("Login error:", error);
        if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
            showToast('خطأ في تسجيل الدخول: البريد أو كلمة المرور غير صحيحة');
        } else {
            showToast('خطأ: ' + error.message);
        }
    }

    if (btn) btn.innerHTML = originalText;
};

// =============================================
// REGISTER
// =============================================
window.handleRegister = async function (e) {
    e.preventDefault();
    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const uniId = document.getElementById('signup-uni-id').value;

    if (!name || !email || !password) {
        showToast('يرجى ملء الحقول الأساسية');
        return;
    }

    const btn = e.target.querySelector('button[type="submit"]') || e.target.querySelector('button');
    const originalText = btn ? btn.innerHTML : "";
    if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" style="margin-inline-end: 8px;"></i> جاري الإنشاء...';

    const roleToSave = selectedRole || 'student';

    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const userData = {
            name: name,
            email: email,
            uni_id: uniId || '',
            role: roleToSave,
            points: 0,
            treeProgress: 0,
            co2Saved: 0,
            wasteRecycled: 0,
            createdAt: serverTimestamp()
        };

        await setDoc(doc(db, 'users', userCredential.user.uid), userData);
        currentUser = userData;
        selectedRole = roleToSave;
        updateUIWithUserData(userData);
        simulateLoginUI();

    } catch (error) {
        console.error("Signup error:", error);
        if (error.code === 'auth/email-already-in-use') {
            showToast('هذا البريد الإلكتروني مستخدم بالفعل! قم بتسجيل الدخول');
        } else {
            showToast('خطأ في إنشاء الحساب: ' + error.message);
        }
    }

    if (btn) btn.innerHTML = originalText;
};

// =============================================
// AUTH STATE LISTENER (Auto-Login)
// =============================================
onAuthStateChanged(auth, async (user) => {
    if (user) {
        try {
            const docSnap = await getDoc(doc(db, 'users', user.uid));
            if (docSnap.exists()) {
                const userData = docSnap.data();
                currentUser = userData;
                selectedRole = userData.role;
                updateUIWithUserData(userData);
                simulateLoginUI();
            }
        } catch (e) {
            console.error("Error fetching user on auth change", e);
        }
    } else {
        showScreen('role-selection-screen');
    }
});

// =============================================
// EVENT LISTENERS
// =============================================
const loginForm = document.getElementById('login-form');
if (loginForm) loginForm.addEventListener('submit', window.handleLogin);

const registerForm = document.getElementById('register-form');
if (registerForm) registerForm.addEventListener('submit', window.handleRegister);

