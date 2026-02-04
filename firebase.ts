import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCQeRWD6FGey8gXz22AgIsmridSU54SCCI",
  authDomain: "nazilah-5e3f0.firebaseapp.com",
  projectId: "nazilah-5e3f0",
  storageBucket: "nazilah-5e3f0.firebasestorage.app",
  messagingSenderId: "1062115424244",
  appId: "1:1062115424244:web:070a732801cfec362a6ba1",
  measurementId: "G-4CCFH2JVTZ"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);