import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isBootstrappedAdminEmail,
} from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isBroker: boolean;
  serverVerifiedBroker: boolean;
  serverAuthChecking: boolean;
  serverAuthError: string | null;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  verifyBrokerOnServer: (targetUser?: User | null) => Promise<boolean>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isBroker, setIsBroker] = useState(false);
  const [serverVerifiedBroker, setServerVerifiedBroker] = useState(false);
  const [serverAuthChecking, setServerAuthChecking] = useState(false);
  const [serverAuthError, setServerAuthError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const verifyBrokerOnServer = async (
    targetUser: User | null = user
  ): Promise<boolean> => {
    if (!targetUser || !targetUser.emailVerified) {
      setServerVerifiedBroker(false);
      setServerAuthError(null);
      return false;
    }

    setServerAuthChecking(true);
    setServerAuthError(null);
    try {
      const token = await targetUser.getIdToken();
      const response = await fetch('/api/broker/verify', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await response.json();
      if (!response.ok || !data?.authorized) {
        setServerVerifiedBroker(false);
        setServerAuthError(
          data?.error || 'Usuário sem permissão para acessar o Painel do Corretor.'
        );
        return false;
      }
      setServerVerifiedBroker(true);
      return true;
    } catch {
      setServerVerifiedBroker(false);
      setServerAuthError(
        'Não foi possível validar sua autorização de corretor no servidor.'
      );
      return false;
    } finally {
      setServerAuthChecking(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setIsAdmin(false);
        setIsBroker(false);
        setServerVerifiedBroker(false);
        setServerAuthError(null);
        setAuthReady(true);
        return;
      }

      const bootstrapped =
        isBootstrappedAdminEmail(firebaseUser.email) &&
        firebaseUser.emailVerified === true;

      let adminFlag = bootstrapped;
      let brokerFlag = bootstrapped;

      if (firebaseUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);
          const cleanName =
            (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Usuário')
              .trim()
              .slice(0, 100);

          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              displayName: cleanName,
              role: bootstrapped ? 'admin' : 'buyer',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(userRef, {
              displayName: cleanName,
              updatedAt: serverTimestamp(),
            });
          }

          const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');
          const privateSnap = await getDoc(privateRef);
          if (!privateSnap.exists()) {
            await setDoc(privateRef, {
              uid: firebaseUser.uid,
              email: (firebaseUser.email || '').slice(0, 120),
              phone: '',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Erro ao sincronizar perfil do usuário:', err);
        }

        if (!bootstrapped) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            if (adminSnap.exists()) {
              adminFlag = true;
              brokerFlag = true;
            }
          } catch {
            // not admin
          }
          try {
            const brokerSnap = await getDoc(doc(db, 'brokers', firebaseUser.uid));
            if (brokerSnap.exists()) {
              brokerFlag = true;
            }
          } catch {
            // not broker
          }
        }
      }

      setIsAdmin(adminFlag);
      setIsBroker(brokerFlag);
      await verifyBrokerOnServer(firebaseUser);
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        setAuthError('Sua conta Google precisa ter um e-mail verificado para continuar.');
        return null;
      }
      return result.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Falha ao autenticar com o Google.';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `Domínio (${host}) ainda não autorizado no Firebase Auth. Adicione-o em Firebase Console > Authentication > Settings > Authorized domains.`
        );
      } else if (msg.includes('popup-blocked')) {
        setAuthError('O navegador bloqueou o pop-up de login. Permita pop-ups para este site e tente novamente.');
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Não foi possível concluir o login com o Google. Tente novamente.');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  };

  const signOutUser = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'auth/signOut');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isBroker,
        serverVerifiedBroker,
        serverAuthChecking,
        serverAuthError,
        authError,
        signingIn,
        signInWithGoogle,
        signOutUser,
        verifyBrokerOnServer,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
