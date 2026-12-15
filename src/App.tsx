import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { PublicStorefront, type PublicPage } from './components/PublicStorefront.tsx';
import { UserPanel } from './components/UserPanel.tsx';
import { AdminPanel } from './components/AdminPanel.tsx';
import { AuthPage, type AuthMode } from './components/AuthPage.tsx';
import { IosGlassIcon } from './components/IosIcons.tsx';
import { apiFetch } from './lib/apiClient.ts';
import { X } from 'lucide-react';

function AppShell() {
  const { bootstrap, user, toasts, dismissToast, notify, refreshBootstrap } = useApp();
  const [viewMode, setViewMode] = useState<'public' | 'auth' | 'user' | 'admin'>('public');
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [preselectedServiceId, setPreselectedServiceId] = useState<number | undefined>(undefined);

  // Dynamic single-owner role resolved server-side against owner_admin_email
  const isAdmin = Boolean(user && user.role === 'super_admin');
  const maintenanceOn = bootstrap?.settings?.maintenance_mode === 'true';

  useEffect(() => {
    if (maintenanceOn && !isAdmin && (viewMode === 'user' || viewMode === 'admin')) {
      setViewMode('public');
    }
  }, [maintenanceOn, isAdmin, viewMode]);

  useEffect(() => {
    if (!user && (viewMode === 'user' || viewMode === 'admin')) {
      setViewMode('public');
    }
  }, [user, viewMode]);

  // Verify automatic payment gateway return callbacks cleanly
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get('payment_status');
    const gatewayCode = params.get('gateway');
    const ref = params.get('ref');
    const invoiceId = params.get('invoice_id') || params.get('transactionId') || params.get('transaction_id');

    if (!paymentStatus && !invoiceId) return;

    const cleanUrl = () => {
      window.history.replaceState({}, document.title, window.location.pathname);
    };

    if (paymentStatus === 'cancelled' || paymentStatus === 'cancel') {
      notify('Payment checkout was cancelled.', 'info');
      cleanUrl();
      return;
    }

    if (gatewayCode && (ref || invoiceId)) {
      apiFetch<{ verified: boolean; message?: string }>(`/api/public/payments/verify-callback/${encodeURIComponent(gatewayCode)}`, {
        method: 'POST',
        body: JSON.stringify({ referenceCode: ref, invoiceId }),
      })
        .then((res) => {
          notify(res.message || (res.verified ? 'Payment verified and wallet credited.' : 'Payment pending confirmation.'), res.verified ? 'success' : 'info');
          void refreshBootstrap();
        })
        .catch((err: unknown) => {
          notify(err instanceof Error ? err.message : 'Unable to verify payment callback.', 'error');
        })
        .finally(cleanUrl);
    } else {
      cleanUrl();
    }
  }, [notify, refreshBootstrap]);

  const openAuth = (mode: AuthMode = 'login') => {
    setAuthMode(mode);
    setViewMode('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {maintenanceOn && !isAdmin && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2.5 text-center text-xs text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
          <IosGlassIcon name="settings" size="xs" tone="amber" />
          <span>{bootstrap?.settings?.maintenance_message || 'Scheduled maintenance in progress.'}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {viewMode === 'admin' && isAdmin ? (
          <motion.div
            key="admin-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <AdminPanel onBackToUser={() => setViewMode('user')} />
          </motion.div>
        ) : viewMode === 'user' && user ? (
          <motion.div
            key="user-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <UserPanel
              initialServiceId={preselectedServiceId}
              onClearInitialService={() => setPreselectedServiceId(undefined)}
              onSwitchToAdmin={isAdmin ? () => setViewMode('admin') : undefined}
              onGoPublic={() => setViewMode('public')}
            />
          </motion.div>
        ) : viewMode === 'auth' ? (
          <motion.div
            key="auth-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <AuthPage
              initialMode={authMode}
              onBackHome={() => {
                setPublicPage('home');
                setViewMode('public');
              }}
              onOpenLegal={(legalPage) => {
                setPublicPage(legalPage);
                setViewMode('public');
              }}
              onSuccess={() => setViewMode('user')}
            />
          </motion.div>
        ) : (
          <motion.div
            key="public-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            <PublicStorefront
              page={publicPage}
              onNavigate={(p) => setPublicPage(p)}
              onOpenAuth={(m) => openAuth(m)}
              onOpenConsole={(serviceId) => {
                if (serviceId) setPreselectedServiceId(serviceId);
                setViewMode(isAdmin && viewMode === 'admin' ? 'admin' : 'user');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Crisp iOS Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-[14px] border backdrop-blur-xl shadow-lg text-xs font-semibold ${
                  t.type === 'success'
                    ? 'bg-[#071913]/95 text-white border-emerald-500/45'
                    : t.type === 'error'
                      ? 'bg-red-950/95 text-white border-red-500/45'
                      : 'bg-[#111827]/95 text-white border-emerald-500/35'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {t.type === 'success' ? (
                    <IosGlassIcon name="check_circle" size="xs" surface="dark" />
                  ) : t.type === 'error' ? (
                    <IosGlassIcon name="shield_alert" size="xs" surface="dark" />
                  ) : (
                    <IosGlassIcon name="info" size="xs" surface="dark" />
                  )}
                  <span className="truncate">{t.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="text-white/65 hover:text-white cursor-pointer shrink-0 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
