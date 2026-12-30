import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

// VisPay Firebase project configuration supplied by the owner.
// Firebase web API keys identify the project; access is protected by Auth and Firestore rules.
export const firebaseConfig = {
  apiKey: "AIzaSyCTvdi3dECR8N-PUWEcOf2PC1eY8cANrJQ",
  authDomain: "vispay-d703e.firebaseapp.com",
  projectId: "vispay-d703e",
  storageBucket: "vispay-d703e.firebasestorage.app",
  messagingSenderId: "333242062674",
  appId: "1:333242062674:web:3fa1565239de23ae7d0c8b",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_ADMIN_EMAIL = 'usitakatelvin@gmail.com';

export const signInWithGoogle = async () => signInWithPopup(auth, googleProvider);
export const signOutUser = async () => signOut(auth);

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    // A successful server read confirms the Firestore endpoint is reachable.
    // Permission-denied still proves connectivity, but is not a successful data access.
    await getDocFromServer(doc(db, 'vispay_health', 'connection_check'));
    return true;
  } catch (error) {
    console.error('Firestore connection check failed:', error);
    return false;
  }
}
