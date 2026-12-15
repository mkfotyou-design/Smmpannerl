import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Eye, EyeOff, Headphones, Loader2, RefreshCw, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import { BrandGlassIcon, IosBrandMark, IosGlassIcon } from './IosIcons.tsx';

export type AuthMode = 'login' | 'register' | 'forgot' | 'claim-admin';

interface AuthPageProps {
  initialMode?: AuthMode;
  onBackHome: () => void;
  onOpenLegal: (page: 'terms' | 'privacy') => void;
  onSuccess: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onBackHome,
  onOpenLegal,
  onSuccess,
}) => {
  const {
    bootstrap,
    darkMode,
    toggleDarkMode,
    signInGoogle,
    loginWithPassword,
    registerAccount,
    claimInitialAdmin,
    notify,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Password visibility toggles
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [showRegPw, setShowRegPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [showAdminPw, setShowAdminPw] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Register / Claim Admin fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(true);

  // Cloudflare-style Interactive Click Security Widget state
  const captchaEnabled = bootstrap?.settings?.captcha_enabled === 'true';
  const [captchaChallenge, setCaptchaChallenge] = useState<{ challengeId: string; widgetNonce: string } | null>(null);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaState, setCaptchaState] = useState<'idle' | 'verifying' | 'verified' | 'failed'>('idle');
  const [captchaErrorMsg, setCaptchaErrorMsg] = useState('');
  const captchaMountedAtRef = useRef<number>(Date.now());

  // Forgot / Reset password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [previewTokenHint, setPreviewTokenHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  const loadCaptcha = useCallback(async () => {
    if (!captchaEnabled) return;
    setCaptchaState('idle');
    setCaptchaToken('');
    setCaptchaErrorMsg('');
    captchaMountedAtRef.current = Date.now();
    try {
      const res = await apiFetch<{ challengeId: string; widgetNonce: string }>('/api/public/captcha');
      setCaptchaChallenge(res);
    } catch {
      setCaptchaState('failed');
      setCaptchaErrorMsg('Unable to initialize security check.');
    }
  }, [captchaEnabled]);

  useEffect(() => {
    if (captchaEnabled && (mode === 'login' || mode === 'register')) {
      loadCaptcha();
    }
  }, [captchaEnabled, mode, loadCaptcha]);

  const triggerCaptchaVerify = async () => {
    if (!captchaChallenge || captchaState === 'verifying' || captchaState === 'verified') return;
    setCaptchaState('verifying');
    setCaptchaErrorMsg('');
    try {
      const elapsed = Math.max(250, Date.now() - captchaMountedAtRef.current);
      // Brief visual check delay for crisp UX feedback
      await new Promise((r) => setTimeout(r, 320));
      const res = await apiFetch<{ verified: boolean; verificationToken?: string; error?: string }>('/api/public/captcha/verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: captchaChallenge.challengeId,
          widgetNonce: captchaChallenge.widgetNonce,
          clientElapsedMs: elapsed,
        }),
      });
      if (res.verified && res.verificationToken) {
        setCaptchaToken(res.verificationToken);
        setCaptchaState('verified');
      } else {
        setCaptchaState('failed');
        setCaptchaErrorMsg(res.error || 'Verification failed. Tap to retry.');
      }
    } catch (err: unknown) {
      setCaptchaState('failed');
      setCaptchaErrorMsg(err instanceof Error ? err.message : 'Verification failed. Tap to retry.');
    }
  };

  const showAdminClaim = bootstrap && !bootstrap.hasSuperAdmin;
  const siteName = bootstrap?.settings?.site_name || 'family Smm';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (captchaEnabled && !captchaToken) {
      setError('Please click the Cloud Security verification box before signing in.');
      return;
    }
    setBusy(true);
    try {
      await loginWithPassword(identifier, password, captchaChallenge?.challengeId, captchaToken, rememberMe);
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
      loadCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (regPassword !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }
    if (captchaEnabled && !captchaToken) {
      setError('Please click the Cloud Security verification box before creating an account.');
      return;
    }
    setBusy(true);
    try {
      await registerAccount({
        username,
        email,
        password: regPassword,
        fullName,
        phone,
        referralCode,
        captchaId: captchaChallenge?.challengeId,
        captchaAnswer: captchaToken,
      });
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
      loadCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await claimInitialAdmin({ username, email, password: regPassword, fullName });
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInGoogle();
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; previewResetToken?: string }>('/api/public/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      notify(res.message, 'info');
      if (res.previewResetToken) {
        setPreviewTokenHint(res.previewResetToken);
        setResetToken(res.previewResetToken);
      }
      setResetStep('confirm');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to request reset.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/public/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      notify(res.message, 'success');
      setMode('login');
      setResetStep('request');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-slate-50/90 dark:bg-[#16202C]/90 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all';

  // Password strength calculation for registration UX
  const pwScore =
    (regPassword.length >= 8 ? 1 : 0) +
    (/[A-Z]/.test(regPassword) ? 1 : 0) +
    (/[0-9]/.test(regPassword) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(regPassword) ? 1 : 0);
  const pwLabel = pwScore <= 1 ? 'Weak' : pwScore === 2 ? 'Fair' : pwScore === 3 ? 'Strong' : 'Very Strong';
  const pwColor = pwScore <= 1 ? 'bg-rose-500' : pwScore === 2 ? 'bg-amber-500' : pwScore === 3 ? 'bg-emerald-500' : 'bg-emerald-600';

  const renderCloudCaptchaWidget = () => {
    if (!captchaEnabled) return null;
    return (
      <div
        className={`p-3 rounded-[16px] border transition-all flex items-center justify-between gap-3 ${
          captchaState === 'verified'
            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/40'
            : captchaState === 'failed'
              ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40'
              : 'bg-slate-50/95 dark:bg-[#16202C] border-slate-200 dark:border-white/10'
        }`}
      >
        <button
          type="button"
          onClick={captchaState === 'failed' ? loadCaptcha : triggerCaptchaVerify}
          disabled={captchaState === 'verifying' || captchaState === 'verified'}
          className="flex items-center gap-3 text-left flex-1 cursor-pointer disabled:cursor-default group"
        >
          <span
            className={`w-7 h-7 rounded-[10px] border-2 flex items-center justify-center shrink-0 transition-all ${
              captchaState === 'verified'
                ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                : captchaState === 'failed'
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : captchaState === 'verifying'
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600'
                    : 'bg-white dark:bg-[#0D141B] border-slate-300 dark:border-white/25 group-hover:border-emerald-500'
            }`}
          >
            {captchaState === 'verifying' && <Loader2 className="w-4 h-4 animate-spin" />}
            {captchaState === 'verified' && <Check className="w-4 h-4 stroke-[3]" />}
            {captchaState === 'failed' && <ShieldAlert className="w-4 h-4" />}
          </span>

          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
              {captchaState === 'idle' && 'Verify you are human'}
              {captchaState === 'verifying' && 'Verifying browser integrity...'}
              {captchaState === 'verified' && 'Cloud Security Verified'}
              {captchaState === 'failed' && 'Verification Failed'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {captchaState === 'idle' && 'Click checkbox to run instant security check'}
              {captchaState === 'verifying' && 'Issuing encrypted challenge token...'}
              {captchaState === 'verified' && 'Protected session token ready'}
              {captchaState === 'failed' && (captchaErrorMsg || 'Click to retry verification')}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-200 dark:border-white/10">
          <div className="text-right">
            <div className="text-[10px] font-bold tracking-tight text-slate-700 dark:text-slate-200 flex items-center gap-1 justify-end">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              CloudShield
            </div>
            <div className="text-[9px] text-slate-400">Turnstile</div>
          </div>
          <button
            type="button"
            onClick={loadCaptcha}
            title="Reset security check"
            aria-label="Reset security check"
            className="p-1.5 rounded-[9px] text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen smm-wave-bg flex flex-col text-slate-900 dark:text-slate-100">
      {/* Minimal Clean Top Bar */}
      <header className="w-full px-4 sm:px-8 h-16 flex items-center justify-between max-w-7xl mx-auto">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white font-display cursor-pointer"
        >
          <IosBrandMark size="md" />
          <span>{siteName}</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle Light/Dark Theme"
            className="p-2 rounded-[12px] bg-white/80 dark:bg-[#111827]/80 border border-slate-200 dark:border-white/10 hover:scale-105 transition-all cursor-pointer"
          >
            <IosGlassIcon
              name={darkMode ? 'sun' : 'moon'}
              alt={darkMode ? 'Light mode' : 'Dark mode'}
              size="sm"
              tone={darkMode ? 'amber' : 'emerald'}
            />
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[12px] bg-white/90 dark:bg-[#111827]/90 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
          </button>
        </div>
      </header>

      {/* Main Split / Mobile Auth Stage */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-4 lg:py-8 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Desktop Left Column: Brand Value Prop + Standing Specialist Character */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-between min-h-[580px] relative pr-4">
            <div className="space-y-6 pt-6 max-w-lg relative z-10 animate-smm-fade-up">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[12px] bg-emerald-100/80 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" /> Enterprise SMM Automation Platform
              </div>

              <h1 className="text-4xl xl:text-[2.85rem] font-bold font-display text-slate-900 dark:text-white leading-[1.1] tracking-tight">
                Grow your social presence,{' '}
                <span className="text-emerald-600 dark:text-emerald-400">smarter.</span>
              </h1>

              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Access wholesale social growth packages, real-time API v2 order tracking, and instant verified deposits across bKash, Nagad, Rocket & global gateways.
              </p>

              <div className="grid grid-cols-1 gap-3 pt-2 max-w-sm">
                <div className="ios-glass-card rounded-[14px] px-4 py-3 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Fast Automated Delivery</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Instant start & live remains syncing</div>
                  </div>
                </div>

                <div className="ios-glass-card rounded-[14px] px-4 py-3 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Verified Secure Payments</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">bKash, Nagad, Rocket & auto webhooks</div>
                  </div>
                </div>

                <div className="ios-glass-card rounded-[14px] px-4 py-3 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                    <Headphones className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">24/7 Priority Support</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Direct ticket desk & 1-tap order refills</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Standing Specialist leaning beside the right-side auth card */}
            <div className="absolute -right-8 bottom-0 pointer-events-none select-none z-20">
              <img
                src="/assets/aistudio/file_00000000fc188210a5dbe1ff13dc0468_fe45fd60.png"
                alt="family Smm Specialist"
                className="w-[270px] xl:w-[305px] h-auto object-contain drop-shadow-[0_18px_32px_rgba(15,23,42,0.22)]"
              />
            </div>
          </div>

          {/* Right Column (and Mobile Main Column) */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            {/* Mobile Character Header (Reclining suited man + floating icons perched cleanly atop the form card) */}
            <div className="lg:hidden relative pt-10">
              <div className="flex items-center justify-around px-6 mb-1 pointer-events-none select-none">
                <BrandGlassIcon name="instagram" size="md" className="animate-smm-float" />
                <BrandGlassIcon name="youtube" size="md" className="animate-smm-float" />
                <BrandGlassIcon name="tiktok" size="md" className="animate-smm-float" />
                <BrandGlassIcon name="telegram" size="md" className="animate-smm-float" />
              </div>
              <div className="relative z-10 -mb-6 flex justify-center pointer-events-none select-none">
                <img
                  src="/assets/aistudio/file_00000000c18c82108734f959f2881e8b_7fab501a.png"
                  alt="family Smm Specialist"
                  className="w-[255px] h-auto object-contain drop-shadow-[0_12px_22px_rgba(15,23,42,0.18)]"
                />
              </div>
            </div>

            {/* Dedicated Full-Page Form Card */}
            <div className="ios-glass-card rounded-[20px] p-6 sm:p-8 relative z-20 shadow-xl space-y-5 animate-smm-fade-up">
              {/* Heading */}
              <div className="text-center sm:text-left space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white">
                  {mode === 'login' && `Sign In to ${siteName}`}
                  {mode === 'register' && 'Create Your Account'}
                  {mode === 'forgot' && 'Reset Password'}
                  {mode === 'claim-admin' && 'Owner Admin Setup'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'login' && 'Enter your credentials to access your dashboard & wallet'}
                  {mode === 'register' && 'Join thousands of marketers scaling campaigns daily'}
                  {mode === 'forgot' && 'Recover access safely using a verified reset token'}
                  {mode === 'claim-admin' && 'Initialize the single Master Owner Administrator account'}
                </p>
              </div>

              {/* Segmented Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[14px]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Create Account
                </button>
                {showAdminClaim && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('claim-admin');
                      setError('');
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-[10px] transition-all whitespace-nowrap cursor-pointer ${
                      mode === 'claim-admin'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-white/5'
                    }`}
                  >
                    Owner Setup
                  </button>
                )}
              </div>

              {error && (
                <div className="p-3 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/50 rounded-[12px]">
                  {error}
                </div>
              )}

              {mode === 'login' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[12px] text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-all disabled:opacity-50 cursor-pointer shadow-2xs"
                  >
                    <BrandGlassIcon name="google" alt="Google" size="xs" tone="glass" />
                    Continue with Google
                  </button>

                  <div className="relative flex py-0.5 items-center">
                    <div className="grow border-t border-slate-200 dark:border-white/10" />
                    <span className="shrink mx-3 text-[11px] font-medium text-slate-400">or sign in with credentials</span>
                    <div className="grow border-t border-slate-200 dark:border-white/10" />
                  </div>

                  <form onSubmit={handleLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Email or Username
                      </label>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="username or email"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError('');
                          }}
                          className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showLoginPw ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className={`${inputCls} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPw((v) => !v)}
                          aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Keep me signed in for 30 days</span>
                    </label>

                    {renderCloudCaptchaWidget()}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold rounded-[12px] transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-emerald-600/20"
                    >
                      <IosGlassIcon name="login_user" size="xs" surface="dark" />
                      {busy ? 'Signing in...' : 'Sign In'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    New to {siteName}?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError('');
                      }}
                      className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </p>
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[12px] text-sm font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-all disabled:opacity-50 cursor-pointer shadow-2xs"
                  >
                    <BrandGlassIcon name="google" alt="Google" size="xs" tone="glass" />
                    Sign Up with Google
                  </button>

                  <form onSubmit={handleRegister} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Rafsan Ahmed"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Username</label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="rafsan123"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="rafsan@agency.com"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone (Optional)</label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+8801XXXXXXXXX"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Password</label>
                        <div className="relative">
                          <input
                            type={showRegPw ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Min 8 chars"
                            className={`${inputCls} pr-9`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPw((v) => !v)}
                            aria-label={showRegPw ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {regPassword.length > 0 && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden flex gap-0.5">
                              {[1, 2, 3, 4].map((step) => (
                                <span
                                  key={step}
                                  className={`flex-1 rounded-full transition-colors ${pwScore >= step ? pwColor : 'bg-transparent'}`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{pwLabel}</span>
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Confirm Password</label>
                        <div className="relative">
                          <input
                            type={showConfirmPw ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className={`${inputCls} pr-9`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPw((v) => !v)}
                            aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {confirmPassword.length > 0 && (
                          <div
                            className={`mt-1 text-[10px] font-semibold ${
                              regPassword === confirmPassword ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                            }`}
                          >
                            {regPassword === confirmPassword ? 'Passwords match' : 'Passwords do not match'}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Referral Code (Optional)</label>
                      <input
                        type="text"
                        value={referralCode}
                        onChange={(e) => setReferralCode(e.target.value)}
                        placeholder="Partner referral code"
                        className={inputCls}
                      />
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegal('terms')}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                        >
                          Terms & Conditions
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegal('privacy')}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </span>
                    </label>

                    {renderCloudCaptchaWidget()}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold rounded-[12px] transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-emerald-600/20"
                    >
                      <IosGlassIcon name="user_plus" size="xs" surface="dark" />
                      {busy ? 'Creating account...' : 'Create Account'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError('');
                      }}
                      className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </p>
                </div>
              )}

              {mode === 'claim-admin' && showAdminClaim && (
                <form onSubmit={handleClaimAdmin} className="space-y-3">
                  <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 rounded-[12px] text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                    Single-Owner Security: Exclusively locked to the configured Master Owner email. Only this owner account can open the Admin Panel.
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Owner Name</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Platform Owner"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Username</label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="owner"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Owner Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@domain.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Master Password (min 8 chars)</label>
                    <div className="relative">
                      <input
                        type={showAdminPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Strong administrator password"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPw((v) => !v)}
                        aria-label={showAdminPw ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showAdminPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-[12px] transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-emerald-600/20"
                  >
                    <IosGlassIcon name="shield_check" size="xs" surface="dark" />
                    {busy ? 'Initializing...' : 'Initialize Owner Admin'}
                  </button>
                </form>
              )}

              {mode === 'forgot' && (
                <div className="space-y-3">
                  {resetStep === 'request' ? (
                    <form onSubmit={handleRequestReset} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Account Email</label>
                        <input
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className={inputCls}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-[12px] transition-all cursor-pointer shadow-md shadow-emerald-600/20"
                      >
                        <IosGlassIcon name="lock_star" size="xs" surface="dark" />
                        {busy ? 'Generating code...' : 'Send Reset Token'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmReset} className="space-y-3">
                      {previewTokenHint && (
                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 rounded-[12px] text-xs text-slate-800 dark:text-slate-200">
                          Preview Reset Token:{' '}
                          <code className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">{previewTokenHint}</code>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reset Token</label>
                        <input
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">New Password (min 8 chars)</label>
                        <div className="relative">
                          <input
                            type={showResetPw ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className={`${inputCls} pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPw((v) => !v)}
                            aria-label={showResetPw ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-[12px] transition-all cursor-pointer shadow-md shadow-emerald-600/20"
                      >
                        {busy ? 'Updating...' : 'Update Password'}
                      </button>
                    </form>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setResetStep('request');
                    }}
                    className="w-full text-center text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
