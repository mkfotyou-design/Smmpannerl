import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { apiFetch } from '../lib/apiClient.ts';
import { useApp } from '../context/AppContext.tsx';
import { BrandGlassIcon, IosGlassIcon } from './IosIcons.tsx';
import type { AdminTaskItem, CronJobItem, CronLogItem, LoginHistoryItem } from '../types/smm.ts';

export interface AdminCmsData {
  settings: Array<{ key: string; groupName: string; value: string }>;
  announcements: Array<{ id: number; title: string; content: string; category: string; createdAt: string }>;
  faqs: Array<{ id: number; question: string; answer: string; category: string; sortOrder: number }>;
  blogPosts: Array<{ id: number; title: string; slug: string; excerpt: string; content: string; category: string }>;
  customPages: Array<{ id: number; slug: string; title: string; content: string; metaDescription: string }>;
  menus: Array<{ id: number; location: string; label: string; href: string; sortOrder: number }>;
}

export interface AdminAdvancedData {
  themes: Array<{ id: number; slug: string; name: string; primaryColor: string; surfaceColor: string; isActive: boolean }>;
  languages: Array<{ id: number; code: string; name: string; nativeName: string; isRtl: boolean }>;
  currencies: Array<{ id: number; code: string; name: string; symbol: string; rateToUsd: string }>;
  coupons: Array<{
    id: number;
    code: string;
    type: string;
    value: string;
    minDeposit: string;
    maxUses: number;
    usedCount: number;
    isActive?: boolean;
    expiresAt?: string | null;
  }>;
  roles: Array<{ id: number; slug: string; name: string; description: string; permissionsJson: string[] }>;
  activityLogs: Array<{ id: number; action: string; entityType: string; details: string; createdAt: string }>;
  securityLogs: Array<{ id: number; eventType: string; severity: string; ipAddress: string | null; details: string; createdAt: string }>;
  loginHistory?: LoginHistoryItem[];
  verificationLogs?: Array<{ id: number; username: string; channel: string; target: string; status: string; createdAt: string }>;
  systemInfo: { nodeVersion: string; platform: string; uptimeSeconds: number; databaseEngine: string; orm: string };
}

export interface AdminReportsData {
  dailySummary: Array<{
    day: string;
    orders_count: number;
    gross_revenue: string;
    provider_spend: string;
    net_profit: string;
  }>;
  depositSummary: Array<{
    gateway_name: string;
    count: number;
    approved_total: string;
    pending_total: string;
  }>;
  topServices: Array<{
    id: number;
    name: string;
    orders_count: number;
    revenue: string;
    profit: string;
  }>;
}

const inputCls =
  'w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-[12px] bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition-colors';

const compactInputCls =
  'px-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition-colors';

const primaryBtnCls =
  'ios-glass-btn text-white font-semibold rounded-[12px] cursor-pointer';

export const AdminWebsiteSettingsView: React.FC<{
  cmsData: AdminCmsData;
  onRefresh: () => Promise<void>;
}> = ({ cmsData, onRefresh }) => {
  const { notify, refreshBootstrap } = useApp();
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of cmsData.settings) map[s.key] = s.value;
    return map;
  });

  const saveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Record<string, { value: string; groupName: string }> = {};
      for (const s of cmsData.settings) {
        payload[s.key] = { value: draft[s.key] ?? s.value, groupName: s.groupName };
      }
      await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }, true);
      await Promise.all([onRefresh(), refreshBootstrap()]);
      notify('Website and platform settings updated.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    }
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      onSubmit={saveAllSettings}
      className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">
            Platform & Storefront Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Changes sync live across storefront and user portal.
          </p>
        </div>
        <button type="submit" className={`px-4 py-2.5 text-xs ${primaryBtnCls}`}>
          Save All Settings
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cmsData.settings.map((s) => (
          <div key={s.key} className={s.key.includes('html') || s.key.includes('message') ? 'md:col-span-2' : ''}>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 capitalize">
              {s.key.replace(/_/g, ' ')}{' '}
              <span className="text-slate-400 font-normal">({s.groupName})</span>
            </label>
            {s.key === 'maintenance_mode' ||
            s.key === 'captcha_enabled' ||
            s.key === 'smtp_enabled' ||
            s.key === 'sms_enabled' ? (
              <select
                value={draft[s.key] ?? s.value}
                onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })}
                className={inputCls}
              >
                <option value="false" className="text-slate-900">Disabled</option>
                <option value="true" className="text-slate-900">Enabled</option>
              </select>
            ) : s.key.includes('html') || s.key.includes('message') ? (
              <textarea
                rows={2}
                value={draft[s.key] ?? ''}
                onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })}
                className={`${inputCls} font-mono text-xs`}
              />
            ) : (
              <input
                type="text"
                value={draft[s.key] ?? ''}
                onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })}
                className={inputCls}
              />
            )}
          </div>
        ))}
      </div>
    </motion.form>
  );
};

export const AdminCmsView: React.FC<{
  cmsData: AdminCmsData;
  onRefresh: () => Promise<void>;
}> = ({ cmsData, onRefresh }) => {
  const { notify, refreshBootstrap } = useApp();
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [blogTitle, setBlogTitle] = useState('');
  const [blogExcerpt, setBlogExcerpt] = useState('');
  const [blogContent, setBlogContent] = useState('');
  const [pageSlug, setPageSlug] = useState('terms');
  const [pageTitle, setPageTitle] = useState('Terms and Conditions');
  const [pageContent, setPageContent] = useState(
    cmsData.customPages.find((p) => p.slug === 'terms')?.content ?? '',
  );
  const [menuLoc, setMenuLoc] = useState('header');
  const [menuLabel, setMenuLabel] = useState('');
  const [menuHref, setMenuHref] = useState('/');

  const reload = async () => {
    await Promise.all([onRefresh(), refreshBootstrap()]);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Announcements</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/announcements',
                  {
                    method: 'POST',
                    body: JSON.stringify({ title: annTitle, content: annContent, category: 'service_update' }),
                  },
                  true,
                );
                setAnnTitle('');
                setAnnContent('');
                notify('Announcement published.', 'success');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to publish announcement.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <input
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className={`${compactInputCls} w-full`}
            />
            <textarea
              required
              rows={2}
              value={annContent}
              onChange={(e) => setAnnContent(e.target.value)}
              placeholder="Details..."
              className={`${compactInputCls} w-full`}
            />
            <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
              Publish Announcement
            </button>
          </form>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-48 overflow-y-auto">
            {cmsData.announcements.map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{a.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">{a.content}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' }, true);
                      await reload();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to delete announcement.', 'error');
                    }
                  }}
                  title="Delete announcement"
                  className="cursor-pointer hover:scale-105 transition-transform"
                >
                  <IosGlassIcon name="trash" size="xs" tone="rose" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">FAQ Manager</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/faqs',
                  {
                    method: 'POST',
                    body: JSON.stringify({ question: faqQ, answer: faqA, category: 'General' }),
                  },
                  true,
                );
                setFaqQ('');
                setFaqA('');
                notify('FAQ added.', 'success');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to add FAQ.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <input
              required
              value={faqQ}
              onChange={(e) => setFaqQ(e.target.value)}
              placeholder="Question"
              className={`${compactInputCls} w-full`}
            />
            <textarea
              required
              rows={2}
              value={faqA}
              onChange={(e) => setFaqA(e.target.value)}
              placeholder="Answer..."
              className={`${compactInputCls} w-full`}
            />
            <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
              Add FAQ
            </button>
          </form>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-48 overflow-y-auto">
            {cmsData.faqs.map((f) => (
              <div key={f.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{f.question}</div>
                  <div className="text-slate-500 dark:text-slate-400 line-clamp-2">{f.answer}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch(`/api/admin/faqs/${f.id}`, { method: 'DELETE' }, true);
                      await reload();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to delete FAQ.', 'error');
                    }
                  }}
                  title="Delete FAQ"
                  className="cursor-pointer hover:scale-105 transition-transform"
                >
                  <IosGlassIcon name="trash" size="xs" tone="rose" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Blog Posts</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/blog',
                  {
                    method: 'POST',
                    body: JSON.stringify({ title: blogTitle, excerpt: blogExcerpt, content: blogContent }),
                  },
                  true,
                );
                setBlogTitle('');
                setBlogExcerpt('');
                setBlogContent('');
                notify('Blog post published.', 'success');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to publish post.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <input
              required
              value={blogTitle}
              onChange={(e) => setBlogTitle(e.target.value)}
              placeholder="Article title"
              className={`${compactInputCls} w-full`}
            />
            <input
              required
              value={blogExcerpt}
              onChange={(e) => setBlogExcerpt(e.target.value)}
              placeholder="Short summary"
              className={`${compactInputCls} w-full`}
            />
            <textarea
              required
              rows={3}
              value={blogContent}
              onChange={(e) => setBlogContent(e.target.value)}
              placeholder="Full article prose..."
              className={`${compactInputCls} w-full`}
            />
            <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
              Publish Post
            </button>
          </form>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-40 overflow-y-auto">
            {cmsData.blogPosts.map((b) => (
              <div key={b.id} className="py-2 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900 dark:text-white truncate">{b.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch(`/api/admin/blog/${b.id}`, { method: 'DELETE' }, true);
                      await reload();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to delete blog post.', 'error');
                    }
                  }}
                  title="Delete blog post"
                  className="cursor-pointer hover:scale-105 transition-transform"
                >
                  <IosGlassIcon name="trash" size="xs" tone="rose" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Custom Pages & Menus</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/pages',
                  {
                    method: 'POST',
                    body: JSON.stringify({ slug: pageSlug, title: pageTitle, content: pageContent }),
                  },
                  true,
                );
                notify('Page saved.', 'success');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to save page.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={pageSlug}
                onChange={(e) => {
                  const s = e.target.value;
                  setPageSlug(s);
                  const found = cmsData.customPages.find((p) => p.slug === s);
                  if (found) {
                    setPageTitle(found.title);
                    setPageContent(found.content);
                  }
                }}
                placeholder="Slug (terms / privacy)"
                className={`${compactInputCls} font-mono`}
              />
              <input
                required
                value={pageTitle}
                onChange={(e) => setPageTitle(e.target.value)}
                placeholder="Page Title"
                className={compactInputCls}
              />
            </div>
            <textarea
              required
              rows={3}
              value={pageContent}
              onChange={(e) => setPageContent(e.target.value)}
              className={`${compactInputCls} w-full`}
            />
            <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
              Save Custom Page
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/menus',
                  {
                    method: 'POST',
                    body: JSON.stringify({ location: menuLoc, label: menuLabel, href: menuHref }),
                  },
                  true,
                );
                setMenuLabel('');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to add menu item.', 'error');
              }
            }}
            className="flex gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10"
          >
            <select value={menuLoc} onChange={(e) => setMenuLoc(e.target.value)} className={compactInputCls}>
              <option value="header" className="text-slate-900">Header</option>
              <option value="footer" className="text-slate-900">Footer</option>
            </select>
            <input
              required
              value={menuLabel}
              onChange={(e) => setMenuLabel(e.target.value)}
              placeholder="Label"
              className={`${compactInputCls} flex-1`}
            />
            <input
              required
              value={menuHref}
              onChange={(e) => setMenuHref(e.target.value)}
              placeholder="/href"
              className={`${compactInputCls} w-24 font-mono`}
            />
            <button type="submit" className={`px-3 py-2 text-xs ${primaryBtnCls}`}>
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-28 overflow-y-auto text-xs">
            {cmsData.menus.map((m) => (
              <div key={m.id} className="py-1.5 flex items-center justify-between">
                <span className="text-slate-700 dark:text-slate-200">
                  <strong className="uppercase text-[10px] text-emerald-600 dark:text-emerald-400 mr-1.5">{m.location}</strong>
                  {m.label} ({m.href})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch(`/api/admin/menus/${m.id}`, { method: 'DELETE' }, true);
                      await reload();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to delete menu item.', 'error');
                    }
                  }}
                  title="Delete menu item"
                  className="cursor-pointer hover:scale-105 transition-transform"
                >
                  <IosGlassIcon name="trash" size="xs" tone="rose" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export const AdminReportsView: React.FC<{
  reports: AdminReportsData;
}> = ({ reports }) => {
  const { formatMoney } = useApp();
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2.5">
            <IosGlassIcon name="bar_chart" size="sm" tone="emerald" /> Deposit Totals by Gateway
          </h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <th className="py-2">Gateway</th>
                <th className="py-2 text-right">Count</th>
                <th className="py-2 text-right">Approved</th>
                <th className="py-2 text-right">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
              {reports.depositSummary.map((d) => (
                <tr key={d.gateway_name}>
                  <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{d.gateway_name}</td>
                  <td className="py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">{d.count}</td>
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(d.approved_total, 2)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-amber-600 dark:text-amber-400">
                    {formatMoney(d.pending_total, 2)}
                  </td>
                </tr>
              ))}
              {reports.depositSummary.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    No deposits recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Top Performing Services</h3>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <th className="py-2">Service</th>
                <th className="py-2 text-right">Orders</th>
                <th className="py-2 text-right">Revenue</th>
                <th className="py-2 text-right">Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
              {reports.topServices.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 font-semibold text-slate-900 dark:text-white truncate max-w-[180px]">
                    #{s.id} · {s.name}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">{s.orders_count}</td>
                  <td className="py-2.5 text-right font-mono text-slate-800 dark:text-slate-200">
                    {formatMoney(s.revenue, 2)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(s.profit, 2)}
                  </td>
                </tr>
              ))}
              {reports.topServices.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    No completed orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Daily Financial Breakdown (30 Days)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <th className="py-2">Date</th>
                <th className="py-2 text-right">Orders</th>
                <th className="py-2 text-right">Gross Revenue</th>
                <th className="py-2 text-right">Provider Cost</th>
                <th className="py-2 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
              {reports.dailySummary.map((row) => (
                <tr key={row.day}>
                  <td className="py-2.5 font-mono text-slate-700 dark:text-slate-200">{row.day}</td>
                  <td className="py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">{row.orders_count}</td>
                  <td className="py-2.5 text-right font-mono text-slate-800 dark:text-slate-200">
                    {formatMoney(row.gross_revenue, 2)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-500 dark:text-slate-400">
                    {formatMoney(row.provider_spend, 2)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(row.net_profit, 2)}
                  </td>
                </tr>
              ))}
              {reports.dailySummary.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    No order activity in the last 30 days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};

export const AdminCronAndTasksView: React.FC<{
  cronJobs: CronJobItem[];
  cronLogs: CronLogItem[];
  tasks: AdminTaskItem[];
  onRefresh: () => Promise<void>;
}> = ({ cronJobs, cronLogs, tasks, onRefresh }) => {
  const { notify } = useApp();
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');
  const [runningSlug, setRunningSlug] = useState<string | null>(null);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white font-display flex items-center gap-2.5">
              <IosGlassIcon name="clock" size="sm" tone="emerald" /> Automated Cron Scheduler
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Background tasks for provider sync, refills, and subscriptions.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cronJobs.map((job) => (
            <div
              key={job.id}
              className="p-4 rounded-[12px] border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-sm">{job.name}</div>
                  <div className="font-mono text-slate-500 dark:text-slate-400">
                    {job.slug} · {job.scheduleLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch(
                        `/api/admin/cron-jobs/${job.id}`,
                        {
                          method: 'PATCH',
                          body: JSON.stringify({ isEnabled: !job.isEnabled }),
                        },
                        true,
                      );
                      await onRefresh();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to toggle cron job.', 'error');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-[10px] font-bold cursor-pointer border ${
                    job.isEnabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400 border-transparent'
                  }`}
                >
                  {job.isEnabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Last Run: {job.lastRunAt ? new Date(job.lastRunAt).toLocaleString() : 'Never'} · Status:{' '}
                <strong className="capitalize text-slate-900 dark:text-white">{job.lastStatus}</strong>
              </div>
              {job.lastSummary && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">{job.lastSummary}</div>
              )}
              <button
                type="button"
                disabled={runningSlug === job.slug}
                onClick={async () => {
                  setRunningSlug(job.slug);
                  try {
                    const res = await apiFetch<{ details: string }>(`/api/admin/cron-jobs/${job.slug}/run`, { method: 'POST' }, true);
                    notify(res.details, 'success');
                    await onRefresh();
                  } catch (err: unknown) {
                    notify(err instanceof Error ? err.message : 'Cron run failed.', 'error');
                  } finally {
                    setRunningSlug(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-50 ${primaryBtnCls}`}
              >
                <IosGlassIcon name="zap" size="xs" surface="dark" />
                {runningSlug === job.slug ? 'Running...' : 'Run Now'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Recent Cron Execution Logs</h3>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-80 overflow-y-auto text-xs">
            {cronLogs.map((l) => (
              <div key={l.id} className="py-2.5 flex justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {l.jobName} ({l.itemsProcessed} items)
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">{l.details}</div>
                </div>
                <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                  {new Date(l.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
            {cronLogs.length === 0 && (
              <p className="py-8 text-center text-slate-500 dark:text-slate-400">No cron logs recorded yet.</p>
            )}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
            Staff Tasks & Operations Checklist
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/tasks',
                  {
                    method: 'POST',
                    body: JSON.stringify({ title: taskTitle, description: taskDesc, priority: taskPriority }),
                  },
                  true,
                );
                setTaskTitle('');
                setTaskDesc('');
                notify('Task added.', 'success');
                await onRefresh();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to create task.', 'error');
              }
            }}
            className="space-y-2.5"
          >
            <div className="flex gap-2">
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Staff task title..."
                className={`${compactInputCls} flex-1`}
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value)}
                className={compactInputCls}
              >
                <option value="low" className="text-slate-900">Low</option>
                <option value="medium" className="text-slate-900">Medium</option>
                <option value="high" className="text-slate-900">High</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
                placeholder="Notes (optional)"
                className={`${compactInputCls} flex-1`}
              />
              <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                Add Task
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-60 overflow-y-auto text-xs">
            {tasks.map((t) => {
              const done = t.status === 'completed';
              return (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(
                          `/api/admin/tasks/${t.id}`,
                          {
                            method: 'PATCH',
                            body: JSON.stringify({ status: done ? 'pending' : 'completed' }),
                          },
                          true,
                        );
                        await onRefresh();
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to update task.', 'error');
                      }
                    }}
                    className="flex items-start gap-2.5 text-left cursor-pointer"
                  >
                    {done ? (
                      <IosGlassIcon name="check_circle" size="xs" tone="emerald" />
                    ) : (
                      <span className="w-6 h-6 rounded-lg border border-slate-300 dark:border-white/20 bg-white/60 dark:bg-white/5 shrink-0 inline-block" />
                    )}
                    <div>
                      <div className={`font-semibold ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {t.title}
                      </div>
                      {t.description && <div className="text-slate-500 dark:text-slate-400">{t.description}</div>}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/tasks/${t.id}`, { method: 'DELETE' }, true);
                        await onRefresh();
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to delete task.', 'error');
                      }
                    }}
                    title="Delete task"
                    className="cursor-pointer hover:scale-105 transition-transform"
                  >
                    <IosGlassIcon name="trash" size="xs" tone="rose" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export const AdminAdvancedView: React.FC<{
  adv: AdminAdvancedData;
  onRefresh: () => Promise<void>;
}> = ({ adv, onRefresh }) => {
  const { notify, refreshBootstrap } = useApp();
  const [curCode, setCurCode] = useState('');
  const [curName, setCurName] = useState('');
  const [curSym, setCurSym] = useState('');
  const [curRate, setCurRate] = useState('1.0');
  const [langCode, setLangCode] = useState('');
  const [langName, setLangName] = useState('');
  const [langNative, setLangNative] = useState('');
  const [cpCode, setCpCode] = useState('');
  const [cpValue, setCpValue] = useState('10');
  const [cpMaxUses, setCpMaxUses] = useState('100');

  const reload = async () => {
    await Promise.all([onRefresh(), refreshBootstrap()]);
  };

  const downloadBackup = async () => {
    try {
      const data = await apiFetch<Record<string, unknown>>('/api/admin/backup/json', {}, true);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `familysmm-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Database backup exported.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Backup export failed.', 'error');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Themes</h3>
          <div className="space-y-2">
            {adv.themes.map((t) => (
              <div
                key={t.id}
                className="p-3 border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] rounded-[12px] flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-full border border-slate-300 dark:border-white/20"
                    style={{ backgroundColor: t.primaryColor }}
                  />
                  <span className="font-semibold text-slate-900 dark:text-white">{t.name}</span>
                </div>
                {t.isActive ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                    <Check className="w-3.5 h-3.5" /> Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/themes/${t.id}/activate`, { method: 'POST' }, true);
                        await reload();
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to activate theme.', 'error');
                      }
                    }}
                    className="ios-glass-btn-secondary px-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Activate
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Currencies</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/currencies',
                  {
                    method: 'POST',
                    body: JSON.stringify({ code: curCode, name: curName, symbol: curSym, rateToUsd: curRate }),
                  },
                  true,
                );
                setCurCode('');
                setCurName('');
                setCurSym('');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to save currency.', 'error');
              }
            }}
            className="grid grid-cols-2 gap-2"
          >
            <input required value={curCode} onChange={(e) => setCurCode(e.target.value)} placeholder="CAD" className={compactInputCls} />
            <input required value={curSym} onChange={(e) => setCurSym(e.target.value)} placeholder="C$" className={compactInputCls} />
            <input required value={curName} onChange={(e) => setCurName(e.target.value)} placeholder="Canadian Dollar" className={compactInputCls} />
            <input required value={curRate} onChange={(e) => setCurRate(e.target.value)} placeholder="1.38" className={`${compactInputCls} font-mono`} />
            <button type="submit" className={`col-span-2 py-2 text-xs ${primaryBtnCls}`}>
              Add / Update Currency
            </button>
          </form>
          <div className="text-xs divide-y divide-slate-200/70 dark:divide-white/10 max-h-32 overflow-y-auto">
            {adv.currencies.map((c) => (
              <div key={c.code} className="py-1.5 flex justify-between text-slate-800 dark:text-slate-200">
                <span>
                  {c.code} ({c.symbol})
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">1 USD = {c.rateToUsd}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Languages & Coupons</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/languages',
                  {
                    method: 'POST',
                    body: JSON.stringify({ code: langCode, name: langName, nativeName: langNative }),
                  },
                  true,
                );
                setLangCode('');
                setLangName('');
                setLangNative('');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to add language.', 'error');
              }
            }}
            className="grid grid-cols-3 gap-1.5"
          >
            <input required value={langCode} onChange={(e) => setLangCode(e.target.value)} placeholder="it" className={compactInputCls} />
            <input required value={langName} onChange={(e) => setLangName(e.target.value)} placeholder="Italian" className={compactInputCls} />
            <input required value={langNative} onChange={(e) => setLangNative(e.target.value)} placeholder="Italiano" className={compactInputCls} />
            <button type="submit" className={`col-span-3 py-2 text-xs ${primaryBtnCls}`}>
              Add Language
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(
                  '/api/admin/coupons',
                  {
                    method: 'POST',
                    body: JSON.stringify({ code: cpCode, value: cpValue, maxUses: cpMaxUses }),
                  },
                  true,
                );
                setCpCode('');
                notify('Coupon created.', 'success');
                await reload();
              } catch (err: unknown) {
                notify(err instanceof Error ? err.message : 'Failed to create coupon.', 'error');
              }
            }}
            className="flex gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/10"
          >
            <input
              required
              value={cpCode}
              onChange={(e) => setCpCode(e.target.value)}
              placeholder="PROMO20"
              className={`${compactInputCls} flex-1 font-mono uppercase`}
            />
            <input required type="number" value={cpValue} onChange={(e) => setCpValue(e.target.value)} className={`${compactInputCls} w-16 font-mono`} />
            <input required type="number" value={cpMaxUses} onChange={(e) => setCpMaxUses(e.target.value)} className={`${compactInputCls} w-16 font-mono`} />
            <button type="submit" className={`px-3 py-1.5 text-xs ${primaryBtnCls}`}>
              Add
            </button>
          </form>
          <div className="text-xs divide-y divide-slate-200/70 dark:divide-white/10 max-h-28 overflow-y-auto">
            {adv.coupons.map((cp) => {
              const active = cp.isActive !== false;
              return (
                <div key={cp.id} className="py-1.5 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200">
                  <span className="font-mono font-semibold truncate">
                    {cp.code} (${cp.value}) · {cp.usedCount}/{cp.maxUses}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch(
                            `/api/admin/coupons/${cp.id}`,
                            { method: 'PATCH', body: JSON.stringify({ isActive: !active }) },
                            true,
                          );
                          await reload();
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Failed to toggle coupon.', 'error');
                        }
                      }}
                      className={`px-2 py-0.5 rounded-[6px] text-[10px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/admin/coupons/${cp.id}`, { method: 'DELETE' }, true);
                          await reload();
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Failed to delete coupon.', 'error');
                        }
                      }}
                      title="Delete coupon"
                      className="cursor-pointer hover:scale-105 transition-transform"
                    >
                      <IosGlassIcon name="trash" size="xs" tone="rose" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2.5">
            <IosGlassIcon name="shield_check" size="sm" tone="emerald" /> Login History & IP Audit
          </h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
            {(adv.loginHistory ?? []).map((lh) => (
              <div key={lh.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">@{lh.username}</span> ·{' '}
                  <span className="font-mono text-slate-500 dark:text-slate-400">{lh.ipAddress}</span>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {lh.method.replace('_', ' ')} · {lh.status}
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {new Date(lh.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
            {(adv.loginHistory?.length ?? 0) === 0 && (
              <p className="py-6 text-center text-slate-500 dark:text-slate-400">No login events logged yet.</p>
            )}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2.5">
            <BrandGlassIcon name="gmail" size="sm" /> Email & SMS Verification Logs
          </h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
            {(adv.verificationLogs ?? []).map((vl) => (
              <div key={vl.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">@{vl.username}</span> ·{' '}
                  <span className="uppercase font-semibold text-emerald-600 dark:text-emerald-400">{vl.channel}</span>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{vl.target}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-lg capitalize font-semibold ${
                    vl.status === 'verified'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {vl.status}
                </span>
              </div>
            ))}
            {(adv.verificationLogs?.length ?? 0) === 0 && (
              <p className="py-6 text-center text-slate-500 dark:text-slate-400">No verification requests logged yet.</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">RBAC Roles & Permissions</h3>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
            {adv.roles.map((r) => (
              <div key={r.id} className="py-2.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {r.name} ({r.slug})
                </div>
                <div className="text-slate-500 dark:text-slate-400">{r.description}</div>
                <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                  {r.permissionsJson.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              System Information & Backup
            </h3>
            <button
              type="button"
              onClick={downloadBackup}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs ${primaryBtnCls}`}
            >
              <IosGlassIcon name="download" size="xs" surface="dark" />
              Export JSON Backup
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-[12px] p-3.5 text-slate-600 dark:text-slate-300">
            <div>
              Database: <strong className="text-slate-900 dark:text-white">{adv.systemInfo.databaseEngine}</strong>
            </div>
            <div>
              ORM: <strong className="text-slate-900 dark:text-white">{adv.systemInfo.orm}</strong>
            </div>
            <div>
              Runtime: <strong className="font-mono text-slate-900 dark:text-white">{adv.systemInfo.nodeVersion}</strong>
            </div>
            <div>
              Uptime: <strong className="font-mono text-slate-900 dark:text-white">{adv.systemInfo.uptimeSeconds}s</strong>
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-900 dark:text-white">Recent Security & Audit Logs</div>
          <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 border border-slate-200/80 dark:border-white/10 rounded-[12px] text-xs">
            {adv.securityLogs.slice(0, 12).map((l) => (
              <div key={l.id} className="p-2.5 flex justify-between gap-2">
                <span className="font-mono text-slate-900 dark:text-white">{l.eventType}</span>
                <span className="text-slate-500 dark:text-slate-400 truncate">{l.details}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export interface AdminOwnerSecurityData {
  ownerEmail: string;
  accountEmail: string;
  databaseConfig: {
    host: string;
    database: string;
    username: string;
    hasPassword: boolean;
    engine: string;
    lastUpdatedAt: string | null;
  };
  auditLogs: Array<{
    id: number;
    eventType: string;
    severity: string;
    ipAddress: string | null;
    details: string;
    createdAt: string;
  }>;
}

export const AdminOwnerDatabaseView: React.FC<{
  securityData: AdminOwnerSecurityData | null;
  onRefresh: () => Promise<void>;
}> = ({ securityData, onRefresh }) => {
  const { notify, refreshBootstrap } = useApp();
  const [newOwnerEmail, setNewOwnerEmail] = useState(securityData?.ownerEmail ?? '');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [dbHost, setDbHost] = useState('');
  const [dbPort, setDbPort] = useState('5432');
  const [dbName, setDbName] = useState('');
  const [dbUser, setDbUser] = useState('');
  const [dbPassword, setDbPassword] = useState('');
  const [testingDb, setTestingDb] = useState(false);
  const [savingDb, setSavingDb] = useState(false);
  const [dbTestResult, setDbTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [restoring, setRestoring] = useState(false);

  const handleUpdateOwnerEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const res = await apiFetch<{ ownerEmail: string }>(
        '/api/admin/owner-email',
        {
          method: 'PUT',
          body: JSON.stringify({
            newEmail: newOwnerEmail.trim().toLowerCase(),
            currentPassword: ownerPassword,
          }),
        },
        true,
      );
      setOwnerPassword('');
      setNewOwnerEmail(res.ownerEmail);
      notify(`Owner admin email updated to ${res.ownerEmail}.`, 'success');
      await Promise.all([onRefresh(), refreshBootstrap()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update owner email.', 'error');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTestDb = async () => {
    setTestingDb(true);
    setDbTestResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; latencyMs: number; database: string; serverTime: string }>(
        '/api/admin/database/test',
        {
          method: 'POST',
          body: JSON.stringify({
            host: dbHost,
            port: dbPort,
            database: dbName,
            user: dbUser,
            password: dbPassword,
          }),
        },
        true,
      );
      const msg = `Connected to ${res.database} in ${res.latencyMs}ms.`;
      setDbTestResult({ ok: true, message: msg });
      notify(msg, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Connection test failed.';
      setDbTestResult({ ok: false, message: msg });
      notify(msg, 'error');
    } finally {
      setTestingDb(false);
    }
  };

  const handleSaveDbConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDb(true);
    try {
      const res = await apiFetch<{ message: string }>(
        '/api/admin/database/config',
        {
          method: 'PUT',
          body: JSON.stringify({
            host: dbHost,
            port: dbPort,
            database: dbName,
            user: dbUser,
            password: dbPassword,
          }),
        },
        true,
      );
      setDbPassword('');
      notify(res.message || 'Database configuration verified and saved.', 'success');
      await onRefresh();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to verify and save database configuration.', 'error');
    } finally {
      setSavingDb(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const data = await apiFetch<Record<string, unknown>>('/api/admin/backup/json', {}, true);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `familysmm-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Full JSON backup downloaded.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to export backup.', 'error');
    }
  };

  const handleRestoreBackupFile = async (file?: File) => {
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiFetch<{ restoredSettings: number; restoredCategories: number }>(
        '/api/admin/database/restore',
        { method: 'POST', body: JSON.stringify(parsed) },
        true,
      );
      notify(`Restored ${res.restoredSettings} settings and ${res.restoredCategories} categories.`, 'success');
      await Promise.all([onRefresh(), refreshBootstrap()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Invalid backup JSON file.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Single Owner Admin Email Control */}
        <form onSubmit={handleUpdateOwnerEmail} className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
            <IosGlassIcon name="crown" size="md" tone="amber" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">
                Owner Admin Email Security
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only this verified email can access the Admin Console.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-[12px] bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Active Platform Owner Email</div>
            <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-sm">
              {securityData?.ownerEmail || 'Loading...'}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                New Owner Admin Email
              </label>
              <input
                type="email"
                required
                value={newOwnerEmail}
                onChange={(e) => setNewOwnerEmail(e.target.value)}
                placeholder="owner@yourdomain.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Current Password (required for password-based accounts)
              </label>
              <input
                type="password"
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Enter current owner password"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              disabled={savingEmail}
              className={`w-full py-2.5 text-xs ${primaryBtnCls} disabled:opacity-60`}
            >
              {savingEmail ? 'Updating Owner Email...' : 'Update Owner Admin Email'}
            </button>
          </div>
        </form>

        {/* Cloud SQL PostgreSQL Status & Backup/Restore */}
        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
            <IosGlassIcon name="cube" size="md" tone="emerald" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">
                Cloud SQL PostgreSQL & Backups
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspect live database connection metadata, export snapshots, or restore settings/categories.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs p-3.5 rounded-[12px] bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Engine</div>
              <div className="font-bold text-slate-900 dark:text-white">
                {securityData?.databaseConfig.engine || 'PostgreSQL (Cloud SQL)'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Database Name</div>
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                {securityData?.databaseConfig.database || 'familysmm'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Host</div>
              <div className="font-mono text-slate-800 dark:text-slate-200">
                {securityData?.databaseConfig.host || 'Managed'}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">User</div>
              <div className="font-mono text-slate-800 dark:text-slate-200">
                {securityData?.databaseConfig.username || 'postgres'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className={`flex-1 min-w-[160px] py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 ${primaryBtnCls}`}
            >
              <IosGlassIcon name="download" size="xs" surface="dark" />
              Export JSON Backup
            </button>
            <label className="flex-1 min-w-[160px] py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 rounded-[12px] border border-slate-200 dark:border-white/15 bg-white dark:bg-[#16202C] hover:border-emerald-500 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              <IosGlassIcon name="upload" size="xs" tone="emerald" />
              <span>{restoring ? 'Restoring...' : 'Restore from JSON'}</span>
              <input
                type="file"
                accept="application/json,.json"
                disabled={restoring}
                onChange={(e) => handleRestoreBackupFile(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>
          {securityData?.databaseConfig.lastUpdatedAt && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Last Verified Profile Update: {new Date(securityData.databaseConfig.lastUpdatedAt).toLocaleString()}
            </div>
          )}
        </div>
      </div>

      {/* Verified PostgreSQL Connection Profile Update */}
      <form onSubmit={handleSaveDbConfig} className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">
              Test & Update PostgreSQL Connection Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Credentials are tested live against PostgreSQL before any profile change is saved; a pre-change metadata snapshot is archived automatically.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            required
            value={dbHost}
            onChange={(e) => setDbHost(e.target.value)}
            placeholder="PostgreSQL Host / IP"
            className={`${inputCls} font-mono`}
          />
          <input
            required
            type="number"
            value={dbPort}
            onChange={(e) => setDbPort(e.target.value)}
            placeholder="Port (5432)"
            className={`${inputCls} font-mono`}
          />
          <input
            required
            value={dbName}
            onChange={(e) => setDbName(e.target.value)}
            placeholder="Database Name"
            className={`${inputCls} font-mono`}
          />
          <input
            required
            value={dbUser}
            onChange={(e) => setDbUser(e.target.value)}
            placeholder="Username"
            className={`${inputCls} font-mono`}
          />
          <input
            type="password"
            value={dbPassword}
            onChange={(e) => setDbPassword(e.target.value)}
            placeholder="Password (blank = current)"
            className={`${inputCls} font-mono`}
          />
        </div>

        {dbTestResult && (
          <div
            className={`px-4 py-2.5 rounded-[12px] text-xs font-semibold border ${
              dbTestResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {dbTestResult.message}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={testingDb}
            onClick={handleTestDb}
            className="ios-glass-btn-secondary px-4 py-2.5 text-xs font-semibold rounded-[12px] text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
          >
            {testingDb ? 'Testing Connection...' : 'Test Connection'}
          </button>
          <button
            type="submit"
            disabled={savingDb}
            className={`px-4 py-2.5 text-xs ${primaryBtnCls} disabled:opacity-50`}
          >
            {savingDb ? 'Verifying & Saving...' : 'Verify & Save Database Config'}
          </button>
        </div>
      </form>

      {/* Owner & DB Audit History */}
      <div className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
          Owner Security & Database Audit Trail
        </h3>
        <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-60 overflow-y-auto text-xs">
          {(securityData?.auditLogs ?? []).map((log) => (
            <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">{log.eventType}</div>
                <div className="text-slate-600 dark:text-slate-300">{log.details}</div>
              </div>
              <div className="text-right text-[11px] text-slate-400 whitespace-nowrap">
                <div>{log.ipAddress || '—'}</div>
                <div>{new Date(log.createdAt).toLocaleString()}</div>
              </div>
            </div>
          ))}
          {(securityData?.auditLogs.length ?? 0) === 0 && (
            <p className="py-6 text-center text-slate-400">No owner or database security changes logged yet.</p>
          )}
        </div>
      </div>
    </motion.div>
  );
};

