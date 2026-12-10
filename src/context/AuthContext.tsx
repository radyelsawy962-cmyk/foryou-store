import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { UserProfile } from '../types/store';

export interface AuthSessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export type ActiveAuthUser = User | AuthSessionUser;

export interface EmailAuthResult {
  ok: boolean;
  error?: string;
  requiresOwnerCode?: boolean;
}

interface AuthContextValue {
  firebaseUser: ActiveAuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  unauthorizedDomain: string | null;
  isInAppBrowser: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<EmailAuthResult>;
  registerWithEmail: (input: {
    email: string;
    password: string;
    displayName?: string;
    ownerSetupCode?: string;
  }) => Promise<EmailAuthResult>;
  updatePassword: (input: {
    currentPassword?: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
}

const LOCAL_TOKEN_STORAGE_KEY = 'fy_local_auth_token';

const AuthContext = createContext<AuthContextValue | null>(null);

function getStoredLocalToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LOCAL_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredLocalToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(LOCAL_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(LOCAL_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

function getCurrentHostname(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || window.location.host || '';
}

function detectSocialInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Messenger|Instagram|BytedanceWebview|musical_ly|Snapchat|Line\//i.test(
    ua
  );
}

function mapFirebaseAuthError(error: unknown): {
  message: string | null;
  unauthorizedDomain: string | null;
} {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return { message: null, unauthorizedDomain: null };
  }

  if (code === 'auth/unauthorized-domain') {
    const host = getCurrentHostname();
    return {
      unauthorizedDomain: host || null,
      message: host
        ? `نطاق الموقع (${host}) غير مضاف للدخول عبر Google في Firebase. يمكنك تسجيل الدخول فوراً بالبريد الإلكتروني وكلمة المرور أعلاه، أو إضافة النطاق في لوحة Firebase.`
        : 'نطاق الموقع الحالي غير مصرح به للدخول عبر Google. يمكنك الدخول فوراً بالبريد وكلمة المرور.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      unauthorizedDomain: null,
      message:
        'تسجيل الدخول عبر Google غير مفعل في مشروع Firebase. يمكنك الدخول مباشرة بالبريد وكلمة المرور.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      unauthorizedDomain: null,
      message:
        'تعذر الاتصال بخدمة Google لتسجيل الدخول. تحقق من اتصالك بالإنترنت أو ادخل بالبريد وكلمة المرور.',
    };
  }

  if (
    code === 'auth/invalid-api-key' ||
    code === 'auth/app-not-authorized' ||
    code === 'auth/configuration-not-found'
  ) {
    return {
      unauthorizedDomain: null,
      message: `إعدادات Firebase غير مكتملة (${code}). يمكنك الدخول بالبريد وكلمة المرور.`,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      unauthorizedDomain: null,
      message:
        'المتصفح منع نافذة اختيار الحساب. اسمح بالنوافذ المنبثقة أو ادخل بالبريد وكلمة المرور.',
    };
  }

  return {
    unauthorizedDomain: null,
    message: code
      ? `تعذر تسجيل الدخول عبر Google (${code}). يمكنك تسجيل الدخول بالبريد وكلمة المرور.`
      : 'تعذر تسجيل الدخول عبر Google. يمكنك تسجيل الدخول بالبريد وكلمة المرور.',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<ActiveAuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isInAppBrowser] = useState<boolean>(() => detectSocialInAppBrowser());

  const clearAuthError = () => {
    setAuthError(null);
    setUnauthorizedDomain(null);
  };

  const openAuthModal = () => {
    setAuthError(null);
    setUnauthorizedDomain(null);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
  };

  const syncWithBearerToken = async (
    token: string,
    isLocalToken: boolean
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const rawText = await res.text();
      let parsed: { user?: UserProfile; error?: string } = {};
      try {
        parsed = rawText
          ? (JSON.parse(rawText) as { user?: UserProfile; error?: string })
          : {};
      } catch {
        parsed = {};
      }

      if (res.ok && parsed.user) {
        setProfile(parsed.user);
        setFirebaseUser({
          uid: parsed.user.uid,
          email: parsed.user.email,
          displayName: parsed.user.displayName,
        });
        setAuthError(null);
        setUnauthorizedDomain(null);
        return true;
      }

      if (isLocalToken && res.status === 401) {
        setStoredLocalToken(null);
        setFirebaseUser(null);
        setProfile(null);
        return false;
      }

      if (res.status === 404 || (!parsed.error && rawText.trim().startsWith('<'))) {
        setAuthError(
          'واجهة الخادم (/api/auth/me) لا تستجيب على الاستضافة. تأكد من رفع دوال Netlify وإعدادات Supabase.'
        );
      } else {
        setAuthError(
          parsed.error || `تعذر التحقق من حسابك في الخادم (رمز ${res.status}).`
        );
      }
      if (!isLocalToken) {
        setProfile(null);
      }
      return false;
    } catch {
      if (!isLocalToken) {
        setAuthError('حدث خطأ أثناء الاتصال بالخادم للتحقق من الحساب.');
      }
      return false;
    }
  };

  const syncBackendProfile = async (user: User) => {
    const token = await user.getIdToken();
    const ok = await syncWithBearerToken(token, false);
    if (ok) {
      setFirebaseUser(user);
    }
  };

  useEffect(() => {
    let active = true;

    void getRedirectResult(auth)
      .then(async (result) => {
        if (!active) return;
        if (result?.user) {
          setStoredLocalToken(null);
          setFirebaseUser(result.user);
          await syncBackendProfile(result.user);
          setAuthModalOpen(false);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        const mapped = mapFirebaseAuthError(error);
        if (mapped.message) {
          setAuthError(mapped.message);
          setUnauthorizedDomain(mapped.unauthorizedDomain);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        setStoredLocalToken(null);
        setFirebaseUser(user);
        await syncBackendProfile(user);
        if (active) {
          setAuthModalOpen(false);
          setLoading(false);
        }
        return;
      }

      const localToken = getStoredLocalToken();
      if (localToken) {
        await syncWithBearerToken(localToken, true);
      } else {
        setFirebaseUser(null);
        setProfile(null);
      }
      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setUnauthorizedDomain(null);
    if (isInAppBrowser) {
      setAuthError(
        'متصفح التطبيق الداخلي (مثل Messenger أو Facebook) يمنع تسجيل الدخول عبر Google. استخدم تسجيل الدخول بالبريد وكلمة المرور في الأعلى أو افتح الرابط في Chrome.'
      );
      return;
    }
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      if (cred.user) {
        setStoredLocalToken(null);
        await syncBackendProfile(cred.user);
        setAuthModalOpen(false);
      }
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code;
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleAuthProvider);
          return;
        } catch (redirectError: unknown) {
          const mapped = mapFirebaseAuthError(redirectError);
          if (mapped.message) {
            setAuthError(mapped.message);
            setUnauthorizedDomain(mapped.unauthorizedDomain);
          }
          return;
        }
      }

      const mapped = mapFirebaseAuthError(error);
      if (mapped.message) {
        setAuthError(mapped.message);
        setUnauthorizedDomain(mapped.unauthorizedDomain);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const signInWithEmail = async (input: {
    email: string;
    password: string;
  }): Promise<EmailAuthResult> => {
    setAuthError(null);
    setUnauthorizedDomain(null);
    setSigningIn(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const rawText = await res.text();
      let data: {
        token?: string;
        user?: UserProfile;
        error?: string;
        requiresOwnerCode?: boolean;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (!res.ok || !data.token || !data.user) {
        const errorMsg =
          data.error ||
          (res.status === 404 || rawText.trim().startsWith('<')
            ? 'تعذر الوصول إلى خادم المنصة. تأكد من نشر دوال Netlify وقاعدة البيانات.'
            : 'تعذر تسجيل الدخول. تأكد من البيانات وحاول مجدداً.');
        return {
          ok: false,
          error: errorMsg,
          requiresOwnerCode: Boolean(data.requiresOwnerCode),
        };
      }

      setStoredLocalToken(data.token);
      setProfile(data.user);
      setFirebaseUser({
        uid: data.user.uid,
        email: data.user.email,
        displayName: data.user.displayName,
      });
      setAuthModalOpen(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'حدث خطأ في الاتصال بالخادم.' };
    } finally {
      setSigningIn(false);
    }
  };

  const registerWithEmail = async (input: {
    email: string;
    password: string;
    displayName?: string;
    ownerSetupCode?: string;
  }): Promise<EmailAuthResult> => {
    setAuthError(null);
    setUnauthorizedDomain(null);
    setSigningIn(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const rawText = await res.text();
      let data: {
        token?: string;
        user?: UserProfile;
        error?: string;
        requiresOwnerCode?: boolean;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (!res.ok || !data.token || !data.user) {
        const errorMsg =
          data.error ||
          (res.status === 404 || rawText.trim().startsWith('<')
            ? 'تعذر الوصول إلى خادم المنصة. تأكد من نشر دوال Netlify وقاعدة البيانات.'
            : 'تعذر إنشاء الحساب. تحقق من البيانات وأعد المحاولة.');
        return {
          ok: false,
          error: errorMsg,
          requiresOwnerCode: Boolean(data.requiresOwnerCode),
        };
      }

      setStoredLocalToken(data.token);
      setProfile(data.user);
      setFirebaseUser({
        uid: data.user.uid,
        email: data.user.email,
        displayName: data.user.displayName,
      });
      setAuthModalOpen(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'حدث خطأ في الاتصال بالخادم.' };
    } finally {
      setSigningIn(false);
    }
  };

  const updatePassword = async (input: {
    currentPassword?: string;
    newPassword: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const token = await getToken();
      if (!token) {
        return { ok: false, error: 'يرجى تسجيل الدخول أولاً.' };
      }
      const res = await fetch('/api/account/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: UserProfile;
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'تعذر تحديث كلمة المرور.' };
      }
      if (data.user) {
        setProfile(data.user);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'حدث خطأ أثناء الاتصال بالخادم.' };
    }
  };

  const signOut = async () => {
    setStoredLocalToken(null);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setFirebaseUser(null);
    setProfile(null);
    setAuthError(null);
    setUnauthorizedDomain(null);
  };

  const getToken = async () => {
    if (auth.currentUser) {
      return auth.currentUser.getIdToken();
    }
    return getStoredLocalToken();
  };

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await syncBackendProfile(auth.currentUser);
      return;
    }
    const localToken = getStoredLocalToken();
    if (localToken) {
      await syncWithBearerToken(localToken, true);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        signingIn,
        authError,
        unauthorizedDomain,
        isInAppBrowser,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        updatePassword,
        signOut,
        getToken,
        refreshProfile,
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
