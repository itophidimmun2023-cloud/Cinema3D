import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase.js';
import { apiUrl } from '../utils/api.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState('user');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const email = firebaseUser.email || '';
        const displayName = firebaseUser.displayName || email.split('@')[0] || 'Phidim Cinema Member';
        try {
          const idToken = await firebaseUser.getIdToken();
          const resp = await fetch(apiUrl('/api/users/sync'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              displayName,
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            setRole(data.user?.role === 'admin' ? 'admin' : 'user');
          }
        } catch (err) {
          console.warn('Backend user sync skipped:', err);
        }

        if (firebaseUser.emailVerified && email) {
          const userRef = doc(db, 'users', firebaseUser.uid);
          try {
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
              await setDoc(userRef, {
                uid: firebaseUser.uid,
                displayName: displayName.slice(0, 100),
                email: email.slice(0, 160),
                role: 'user',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            try {
              handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
            } catch {
              // Logged for diagnostics without breaking session
            }
          }
        }
      } else {
        setRole('user');
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
    setAuthModalOpen(false);
  };

  const signInWithEmail = async (email, password) => {
    await signInWithEmailAndPassword(auth, email, password);
    setAuthModalOpen(false);
  };

  const registerWithEmail = async (name, email, password) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Optional email verification delivery
    }
    setAuthModalOpen(false);
  };

  const resetPassword = async (email) => {
    await sendPasswordResetEmail(auth, email);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const isAdmin =
    role === 'admin' || user?.email?.toLowerCase() === 'itophidimmun2023@gmail.com';

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        role: isAdmin ? 'admin' : role,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        logout,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
