import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AppUser } from '../types/models';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../services/firebase';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: AppUser | null;
  authReady: boolean;
  loadingAuth: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerStudentEmail: (name: string, email: string, password: string, department: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserDocument(fbUser: FirebaseUser, fallbackDept = 'Computer Science'): Promise<AppUser> {
  const refDoc = doc(db, 'users', fbUser.uid);
  const snap = await getDoc(refDoc);
  const isBootAdmin =
    fbUser.emailVerified && fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  if (snap.exists()) {
    const existing = snap.data() as AppUser;
    if (isBootAdmin && existing.role !== 'admin') {
      await setDoc(
        refDoc,
        {
          ...existing,
          role: 'admin',
          status: 'active',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return { ...existing, role: 'admin', status: 'active' };
    }
    return existing;
  }

  const newUser: Omit<AppUser, 'createdAt' | 'updatedAt'> = {
    uid: fbUser.uid,
    email: (fbUser.email || '').toLowerCase(),
    displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Lab User',
    role: isBootAdmin ? 'admin' : 'student',
    status: 'active',
    department: fallbackDept,
    photoUrl: fbUser.photoURL || '',
    studentRefId: '',
    staffRefId: '',
  };

  if (fbUser.emailVerified) {
    try {
      await setDoc(refDoc, {
        ...newUser,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
    }
  }
  return newUser;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);

  const loadProfile = useCallback(async (fbUser: FirebaseUser | null) => {
    if (!fbUser) {
      setProfile(null);
      return;
    }
    try {
      const userDoc = await ensureUserDocument(fbUser);
      setProfile(userDoc);
    } catch (err) {
      console.error('Failed to load user profile:', err);
      setProfile({
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || 'Lab User',
        role:
          fbUser.emailVerified && fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
            ? 'admin'
            : 'student',
        status: 'active',
        photoUrl: fbUser.photoURL || '',
      });
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      await loadProfile(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, [loadProfile]);

  const loginWithGoogle = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await loadProfile(cred.user);
    } finally {
      setLoadingAuth(false);
    }
  }, [loadProfile]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setLoadingAuth(true);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await loadProfile(cred.user);
      } finally {
        setLoadingAuth(false);
      }
    },
    [loadProfile]
  );

  const registerStudentEmail = useCallback(
    async (name: string, email: string, password: string, department: string) => {
      setLoadingAuth(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user);
        await ensureUserDocument(cred.user, department);
        await loadProfile(cred.user);
      } finally {
        setLoadingAuth(false);
      }
    },
    [loadProfile]
  );

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadProfile(auth.currentUser);
    }
  }, [loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        loadingAuth,
        loginWithGoogle,
        loginWithEmail,
        registerStudentEmail,
        resetPassword,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
