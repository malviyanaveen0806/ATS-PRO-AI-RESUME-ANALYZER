// frontend/auth.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";

// / 1. Existing imports ke neeche ye line add karein:
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

// Aapka Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyB3Yoi_QY04vc_IeiKCaH0nvgQ7V13bg7A",
  authDomain: "atspro-d54ec.firebaseapp.com",
  projectId: "atspro-d54ec",
  storageBucket: "atspro-d54ec.firebasestorage.app",
  messagingSenderId: "189253168126",
  appId: "1:189253168126:web:d6ff31da545e0cce8caeaf"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app,"default");
const googleProvider = new GoogleAuthProvider();


// 1. Modal Open / Close (Yeh missing tha!)
window.openAuthModal = () => {
  document.getElementById("auth-modal")?.classList.remove("hidden");
};
window.closeAuthModal = () => {
  document.getElementById("auth-modal")?.classList.add("hidden");
  const errBox = document.getElementById("auth-error");
  if (errBox) {
    errBox.innerText = "";
    errBox.classList.add("hidden");
  }
};

function showAuthError(msg) {
  const errBox = document.getElementById("auth-error");
  if (errBox) {
    errBox.innerText = msg;
    errBox.classList.remove("hidden");
  } else {
    alert(msg);
  }
}

// 2. Google 1-Click Sign-In
window.loginWithGoogle = async () => {
  try {
    await signInWithPopup(auth, googleProvider);
    window.closeAuthModal();
  } catch (err) {
    showAuthError("Google login failed: " + err.message);
  }
};

// 3. Email / Password Login & Sign-Up Handler (Yeh bhi missing tha!)
window.handleEmailAuth = async (e, mode) => {
  if (e && e.preventDefault) e.preventDefault();
  const email = document.getElementById("auth-email")?.value.trim();
  const password = document.getElementById("auth-password")?.value;

  if (!email || !password) {
    showAuthError("Please enter both email and password.");
    return;
  }

  try {
    if (mode === "signup") {
      await createUserWithEmailAndPassword(auth, email, password);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    window.closeAuthModal();
  } catch (err) {
    showAuthError(err.message.replace("Firebase: ", ""));
  }
};

// 4. Logout
window.logoutUser = async () => {
  await signOut(auth);
};

// 5. Login State Tracker (Guest vs Logged-in UI update)
onAuthStateChanged(auth, (user) => {
  window.currentUser = user || null;
  const authBtn = document.getElementById("auth-nav-btn");
  const userInfo = document.getElementById("user-profile-bar");
  const userName = document.getElementById("user-display-name");

  if (user) {
    authBtn?.classList.add("hidden");
    userInfo?.classList.remove("hidden");
    if (userName) userName.innerText = user.displayName || user.email.split("@")[0];
  } else {
    authBtn?.classList.remove("hidden");
    userInfo?.classList.add("hidden");
  }
});


// 3. ATS Score History Save karein
// window.saveATSHistory = async (score, role, resumeText) => {
//   if (!auth.currentUser) return; // Guest mode mein skip
//   try {
//     await addDoc(collection(db, "users", auth.currentUser.uid, "ats_history"), {
//       score: score,
//       role: role || "Software Developer",
//       resumeSnippet: (resumeText || "").slice(0, 150),
//       createdAt: serverTimestamp()
//     });
//     console.log("ATS history saved!");
//   } catch (err) {
//     console.error("Failed to save ATS history:", err);
//   }
// };

window.saveATSHistory = async (score, role, resumeText) => {
  if (!auth.currentUser) {
    console.log("Guest mode: login nahi hai, score save nahi hua.");
    return;
  }
  try {
    const docRef = await addDoc(collection(db, "users", auth.currentUser.uid, "ats_history"), {
      score: Number(score) || 0,
      role: role || "Software Developer",
      resumeSnippet: (resumeText || "").slice(0, 150),
      createdAt: serverTimestamp()
    });
    console.log("✅ Saved to Firestore! Doc ID:", docRef.id);
  } catch (err) {
    console.error("❌ Firestore Save Error:", err.code, err.message);
  }
};


// 4. ATS Score History Load karein
window.loadATSHistory = async () => {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, "users", auth.currentUser.uid, "ats_history"),
      orderBy("createdAt", "desc")
    );
    const snap = await getDocs(q);
    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (err) {
    console.error("Failed to load history:", err);
    return [];
  }
};

// Save New Resume OR Update Existing Resume
window.saveResumeToCloud = async (resumeData, docId = null) => {
  if (!auth.currentUser) {
    window.openAuthModal();
    return null;
  }
  try {
    if (docId) {
      await updateDoc(doc(db, "users", auth.currentUser.uid, "saved_resumes", docId), {
        ...resumeData,
        updatedAt: serverTimestamp()
      });
      if (typeof showToast === "function") showToast("Resume updated in your profile!", "success");
      return docId;
    } else {
      const ref = await addDoc(collection(db, "users", auth.currentUser.uid, "saved_resumes"), {
        ...resumeData,
        updatedAt: serverTimestamp()
      });
      if (typeof showToast === "function") showToast("Resume saved to your profile!", "success");
      return ref.id;
    }
  } catch (err) {
    if (typeof showToast === "function") showToast("Could not save resume: " + err.message, "error");
    return null;
  }
};

// Load All Saved Resumes
window.loadSavedResumes = async () => {
  if (!auth.currentUser) return [];
  try {
    const q = query(
      collection(db, "users", auth.currentUser.uid, "saved_resumes"),
      orderBy("updatedAt", "desc")
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error("Failed to load resumes:", err);
    return [];
  }
};

// Delete Saved Resume
window.deleteSavedResume = async (docId) => {
  if (!auth.currentUser || !docId) return false;
  try {
    await deleteDoc(doc(db, "users", auth.currentUser.uid, "saved_resumes", docId));
    if (typeof showToast === "function") showToast("Resume removed from your profile.", "info");
    return true;
  } catch (err) {
    if (typeof showToast === "function") showToast("Delete failed: " + err.message, "error");
    return false;
  }
};