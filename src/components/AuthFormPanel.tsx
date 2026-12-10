import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthFormPanelProps {
  title?: string;
  subtitle?: string;
  onSuccess?: () => void;
}

export function AuthFormPanel({
  title = 'تسجيل الدخول إلى حسابك',
  subtitle = 'سجّل الدخول أو أنشئ حساباً بالبريد الإلكتروني وكلمة المرور فوراً من أي متصفح أو عبر Google.',
  onSuccess,
}: AuthFormPanelProps) {
  const {
    signingIn,
    authError,
    isInAppBrowser,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ownerSetupCode, setOwnerSetupCode] = useState('');
  const [needsOwnerCode, setNeedsOwnerCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setFormError(null);
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    clearAuthError();

    if (mode === 'login') {
      const res = await signInWithEmail({ email, password });
      if (!res.ok) {
        setFormError(res.error || 'تعذر تسجيل الدخول.');
        if (res.requiresOwnerCode) {
          setNeedsOwnerCode(true);
          setMode('register');
        }
        return;
      }
      onSuccess?.();
      return;
    }

    const res = await registerWithEmail({
      email,
      password,
      displayName,
      ownerSetupCode: needsOwnerCode ? ownerSetupCode : undefined,
    });
    if (!res.ok) {
      setFormError(res.error || 'تعذر إنشاء الحساب.');
      if (res.requiresOwnerCode) {
        setNeedsOwnerCode(true);
      }
      return;
    }
    onSuccess?.();
  };

  const visibleError = formError || authError;

  return (
    <div className="space-y-5 text-right">
      <div className="text-center space-y-2">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#080912] border border-white/10">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mode === 'login'
              ? 'bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white shadow'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <LogIn className="w-4 h-4" />
          <span>تسجيل الدخول</span>
        </button>
        <button
          type="button"
          onClick={() => switchMode('register')}
          className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mode === 'register'
              ? 'bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] shadow'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <UserPlus className="w-4 h-4" />
          <span>حساب جديد</span>
        </button>
      </div>

      {visibleError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/15 border border-rose-500/35 p-3 text-xs text-rose-200 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{visibleError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'register' && (
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-300">
              الاسم الكامل
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="مثال: أحمد محمد"
              className="w-full h-11 px-3.5 rounded-xl bg-[#080912] border border-white/15 text-white text-sm focus:outline-none focus:border-[#FACC15]/70"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-300">
            البريد الإلكتروني
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              required
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-11 pr-10 pl-3.5 rounded-xl bg-[#080912] border border-white/15 text-white text-sm text-right focus:outline-none focus:border-[#FACC15]/70"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-300">
            كلمة المرور
          </label>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              dir="ltr"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 pr-10 pl-10 rounded-xl bg-[#080912] border border-white/15 text-white text-sm text-right focus:outline-none focus:border-[#FACC15]/70"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {mode === 'register' && needsOwnerCode && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#FACC15]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>تفعيل حساب المالك لأول مرة</span>
            </div>
            <p className="text-[11px] text-amber-100/90 leading-relaxed">
              لحماية صلاحيات الإدارة، أدخل كلمة مرور قاعدة البيانات (SQL_PASSWORD) أو (ADMIN_PASSWORD) الموجودة في إعدادات Netlify.
            </p>
            <input
              type="password"
              required
              dir="ltr"
              value={ownerSetupCode}
              onChange={(e) => setOwnerSetupCode(e.target.value)}
              placeholder="كلمة مرور قاعدة البيانات / المالك"
              className="w-full h-10 px-3 rounded-lg bg-[#080912] border border-amber-400/40 text-white text-xs text-right focus:outline-none focus:border-[#FACC15]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={signingIn}
          className="shimmer-btn w-full h-11 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {signingIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === 'login' ? (
            <LogIn className="w-4 h-4" />
          ) : (
            <UserPlus className="w-4 h-4" />
          )}
          <span>
            {signingIn
              ? 'جاري التنفيذ...'
              : mode === 'login'
                ? 'دخول بالبريد وكلمة المرور'
                : 'إنشاء الحساب والدخول'}
          </span>
        </button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-white/10" />
        <span className="shrink mx-3 text-[11px] text-slate-400">أو</span>
        <div className="flex-grow border-t border-white/10" />
      </div>

      {isInAppBrowser && (
        <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2 leading-relaxed">
          تنبيه: متصفح التطبيق الداخلي (مثل Messenger) يمنع تسجيل الدخول عبر Google؛ استخدم البريد وكلمة المرور أعلاه بنجاح.
        </p>
      )}

      <button
        type="button"
        disabled={signingIn}
        onClick={() => {
          void signInWithGoogle();
        }}
        className="w-full h-11 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-white font-semibold text-sm transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <LogIn className="w-4 h-4 text-[#FACC15]" />
        <span>المتابعة عبر Google</span>
      </button>
    </div>
  );
}

export function AuthModal() {
  const { authModalOpen, firebaseUser, closeAuthModal } = useAuth();

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen || firebaseUser || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تسجيل الدخول إلى المنصة"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeAuthModal();
        }
      }}
    >
      <div className="shimmer-surface relative w-full max-w-md rounded-2xl bg-[#12121F] border border-purple-400/30 p-6 sm:p-7 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.95)] my-auto">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="إغلاق نافذة تسجيل الدخول"
          className="absolute top-4 left-4 p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <AuthFormPanel onSuccess={closeAuthModal} />
      </div>
    </div>,
    document.body
  );
}
