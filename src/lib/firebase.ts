import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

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
export const PRIMARY_ADMIN_EMAIL = 'usitakatelvin@gmail.com';
export const signInWithEmail = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const createEmailAccount = async (email: string, password: string) => {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(credential.user);
  return credential;
};
export const signOutUser = async () => signOut(auth);
export async function testFirestoreConnection(): Promise<boolean> {
  try { await getDocFromServer(doc(db, 'vispay_health', 'connection_check')); return true; }
  catch (error) { console.error('Firestore connection check failed:', error); return false; }
}
