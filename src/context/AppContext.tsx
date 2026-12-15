import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase.ts';
import { apiFetch, getInMemorySessionToken, setInMemorySessionToken } from '../lib/apiClient.ts';
import type { AuthUser, BootstrapPayload, Currency } from '../types/smm.ts';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  bootstrap: BootstrapPayload | null;
  loading: boolean;
  user: AuthUser | null;
  activeCurrency: Currency;
  setActiveCurrencyCode: (code: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  liquidGlass: boolean;
  toggleLiquidGlass: () => void;
  setAppearance: (theme: 'light' | 'dark', glass: boolean) => Promise<void>;
  formatMoney: (usdAmount: number | string, decimals?: number) => string;
  refreshBootstrap: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  loginWithPassword: (
    identifier: string,
    password: string,
    captchaId?: string,
    captchaAnswer?: string,
    rememberMe?: boolean,
  ) => Promise<void>;
  registerAccount: (payload: {
    username: string;
    email: string;
    password: string;
    fullName?: string;
    phone?: string;
    referralCode?: string;
    captchaId?: string;
    captchaAnswer?: string;
  }) => Promise<void>;
  claimInitialAdmin: (payload: { username: string; email: string; password: string; fullName: string }) => Promise<void>;
  logout: () => Promise<void>;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const DEFAULT_USD: Currency = {
  id: 1,
  code: 'USD',
  name: 'US Dollar',
  symbol: '$',
  rateToUsd: '1.000000',
  isDefault: true,
  isActive: true,
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [currencyCode, setCurrencyCode] = useState<string>(() => {
    try {
      return localStorage.getItem('familysmm_currency') || 'USD';
    } catch {
      return 'USD';
    }
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('smmgen_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // iPhone Liquid Glass is ON by default (and toggleable anytime in Appearance)
  const [liquidGlass, setLiquidGlass] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('familysmm_liquid_glass');
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('smmgen_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (liquidGlass) {
      root.classList.add('liquid-glass');
    } else {
      root.classList.remove('liquid-glass');
    }
    try {
      localStorage.setItem('familysmm_liquid_glass', liquidGlass ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, [liquidGlass]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapPayload>('/api/public/bootstrap');
      setBootstrap(data);
      if (data.authenticatedUser) {
        if (data.authenticatedUser.currencyCode) {
          setCurrencyCode(data.authenticatedUser.currencyCode);
          try {
            localStorage.setItem('familysmm_currency', data.authenticatedUser.currencyCode);
          } catch {
            // ignore
          }
        }
        if (data.authenticatedUser.themePreference === 'dark' || data.authenticatedUser.themePreference === 'light') {
          setDarkMode(data.authenticatedUser.themePreference === 'dark');
        }
        if (typeof data.authenticatedUser.liquidGlass === 'boolean') {
          setLiquidGlass(data.authenticatedUser.liquidGlass);
        }
      } else if (getInMemorySessionToken()) {
        setInMemorySessionToken(null);
      }
      const brand = data.settings?.site_name || 'family Smm';
      document.title = `${brand} — ${data.settings?.site_tagline || 'SMM Panel Platform'}`;
    } catch (err) {
      console.error('Failed to load bootstrap:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let initialAuthHandled = false;
    void refreshBootstrap();
    const unsub = onAuthStateChanged(auth, () => {
      if (!initialAuthHandled) {
        initialAuthHandled = true;
        return;
      }
      void refreshBootstrap();
    });
    return () => unsub();
  }, [refreshBootstrap]);

  const persistAppearanceForUser = useCallback(
    async (theme: 'light' | 'dark', glass: boolean) => {
      if (!bootstrap?.authenticatedUser) return;
      try {
        await apiFetch('/api/user/profile', {
          method: 'PATCH',
          body: JSON.stringify({ themePreference: theme, liquidGlass: glass }),
        });
      } catch {
        // non-blocking preference sync
      }
    },
    [bootstrap?.authenticatedUser],
  );

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      void persistAppearanceForUser(next ? 'dark' : 'light', liquidGlass);
      return next;
    });
  }, [liquidGlass, persistAppearanceForUser]);

  const toggleLiquidGlass = useCallback(() => {
    setLiquidGlass((prev) => {
      const next = !prev;
      void persistAppearanceForUser(darkMode ? 'dark' : 'light', next);
      return next;
    });
  }, [darkMode, persistAppearanceForUser]);

  const setAppearance = useCallback(
    async (theme: 'light' | 'dark', glass: boolean) => {
      setDarkMode(theme === 'dark');
      setLiquidGlass(glass);
      await persistAppearanceForUser(theme, glass);
    },
    [persistAppearanceForUser],
  );

  const activeCurrency =
    bootstrap?.currencies.find((c) => c.code === currencyCode) ??
    bootstrap?.currencies.find((c) => c.isDefault) ??
    DEFAULT_USD;

  const formatMoney = useCallback(
    (usdAmount: number | string, decimals = 2) => {
      const num = Number(usdAmount) || 0;
      const rate = Number(activeCurrency.rateToUsd) || 1;
      const converted = num * rate;
      return `${activeCurrency.symbol}${converted.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}`;
    },
    [activeCurrency],
  );

  const signInGoogle = useCallback(async () => {
    setInMemorySessionToken(null);
    try {
      await signInWithGoogle();
      await refreshBootstrap();
      notify('Signed in with Google.', 'success');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Google Sign-In popup was closed before completing.');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('Browser blocked the Google popup. Please allow popups for this site or sign in with email & password.');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error('This preview domain is not authorized for Google Sign-In in Firebase Auth. Use email & password or authorize this domain in Firebase.');
      }
      throw err instanceof Error ? err : new Error('Google Sign-In failed.');
    }
  }, [notify, refreshBootstrap]);

  const loginWithPassword = useCallback(
    async (
      identifier: string,
      password: string,
      captchaId?: string,
      captchaAnswer?: string,
      rememberMe = false,
    ) => {
      const res = await apiFetch<{ token: string }>('/api/public/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, captchaId, captchaAnswer, rememberMe }),
      });
      setInMemorySessionToken(res.token, rememberMe);
      await refreshBootstrap();
      notify('Welcome back.', 'success');
    },
    [notify, refreshBootstrap],
  );

  const registerAccount = useCallback(
    async (payload: {
      username: string;
      email: string;
      password: string;
      fullName?: string;
      phone?: string;
      referralCode?: string;
      captchaId?: string;
      captchaAnswer?: string;
    }) => {
      const res = await apiFetch<{ token: string }>('/api/public/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemorySessionToken(res.token, true);
      await refreshBootstrap();
      notify('Account created and signed in.', 'success');
    },
    [notify, refreshBootstrap],
  );

  const claimInitialAdmin = useCallback(
    async (payload: { username: string; email: string; password: string; fullName: string }) => {
      const res = await apiFetch<{ token: string }>('/api/public/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemorySessionToken(res.token);
      await refreshBootstrap();
      notify('Super Administrator account initialized.', 'success');
    },
    [notify, refreshBootstrap],
  );

  const logout = useCallback(async () => {
    if (getInMemorySessionToken()) {
      try {
        await apiFetch('/api/public/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setInMemorySessionToken(null);
    if (auth.currentUser) {
      await logOutFirebase();
    }
    await refreshBootstrap();
    notify('Signed out safely.', 'info');
  }, [notify, refreshBootstrap]);

  return (
    <AppContext.Provider
      value={{
        bootstrap,
        loading,
        user: bootstrap?.authenticatedUser ?? null,
        activeCurrency,
        setActiveCurrencyCode: (code: string) => {
          setCurrencyCode(code);
          try {
            localStorage.setItem('familysmm_currency', code);
          } catch {
            // ignore
          }
          if (bootstrap?.authenticatedUser) {
            void apiFetch('/api/user/profile', {
              method: 'PATCH',
              body: JSON.stringify({ currencyCode: code }),
            }).catch(() => {});
          }
        },
        darkMode,
        toggleDarkMode,
        liquidGlass,
        toggleLiquidGlass,
        setAppearance,
        formatMoney,
        refreshBootstrap,
        signInGoogle,
        loginWithPassword,
        registerAccount,
        claimInitialAdmin,
        logout,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
