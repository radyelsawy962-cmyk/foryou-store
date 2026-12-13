import React, { useMemo, useState } from 'react';
import { Crown, Filter, ShieldCheck, UserCheck } from 'lucide-react';
import type { AdminAuditLogRecord } from '../types/store';
import { formatDateTimeAr } from '../utils/format';

interface AdminAuditLogPanelProps {
  logs: AdminAuditLogRecord[];
}

const ACTION_LABELS: Record<string, { label: string; badgeClass: string }> = {
  order_status: {
    label: 'حالة طلب',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  },
  deposit_review: {
    label: 'مراجعة إيداع',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  },
  wallet_adjust: {
    label: 'تعديل رصيد',
    badgeClass: 'bg-amber-500/15 text-[#FACC15] border-[#FACC15]/35',
  },
  user_ban: {
    label: 'حظر / فك حظر',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
  },
  password_reset: {
    label: 'كلمة مرور مؤقتة',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-400/35',
  },
  catalog_change: {
    label: 'تطبيقات ومخزون',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/35',
  },
  settings_change: {
    label: 'إعدادات المنصة',
    badgeClass: 'bg-slate-500/20 text-slate-200 border-white/20',
  },
  support_reply: {
    label: 'رد دعم فني',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-400/35',
  },
  vip_change: {
    label: 'VIP والوكالات',
    badgeClass: 'bg-yellow-500/15 text-[#FACC15] border-[#FACC15]/40',
  },
};

export function AdminAuditLogPanel({ logs }: AdminAuditLogPanelProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');

  const actors = useMemo(() => {
    const map = new Map<string, { email: string; label: string; isOwner: boolean }>();
    for (const log of logs) {
      if (!map.has(log.actorEmail)) {
        map.set(log.actorEmail, {
          email: log.actorEmail,
          label: log.actorDisplayName || log.actorEmail,
          isOwner: log.actorIsOwner,
        });
      }
    }
    return Array.from(map.values());
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.actionType !== actionFilter) return false;
      if (actorFilter !== 'all' && log.actorEmail !== actorFilter) return false;
      if (!q) return true;
      return (
        log.summaryAr.toLowerCase().includes(q) ||
        log.actorEmail.toLowerCase().includes(q) ||
        (log.actorDisplayName || '').toLowerCase().includes(q) ||
        (log.actorPlatformCode || '').toLowerCase().includes(q) ||
        (log.targetId || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter, actorFilter]);

  return (
    <section className="space-y-4">
      <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#18122E]/95 via-[#12121F]/95 to-[#0D1020]/95 border border-purple-400/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/35 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#FACC15]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
                سجل رقابة المديرين والعمليات الإدارية
              </h2>
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 font-bold">
                للمالك فقط
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              يتم توثيق كل إجراء يقوم به أي مدير (قبول أو رفض إيداع، تعديل محفظة، تغيير حالة طلب، حظر، أو تعديل أسعار) تلقائياً بالتاريخ والوقت.
            </p>
          </div>
        </div>
        <div className="text-xs font-mono-tabular text-slate-300 bg-[#07070D]/80 border border-white/10 rounded-xl px-3.5 py-2 shrink-0">
          إجمالي السجلات: <strong className="text-[#FACC15]">{logs.length}</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث باسم المدير أو رقم الطلب/الإيداع أو التفاصيل..."
          className="h-10 px-3.5 rounded-xl bg-[#12121F] border border-purple-400/20 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]/60"
        />

        <div className="relative flex items-center">
          <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-3 pointer-events-none" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full h-10 pr-8 pl-3 rounded-xl bg-[#12121F] border border-purple-400/20 text-xs sm:text-sm text-white"
          >
            <option value="all">كل أنواع الإجراءات</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex items-center">
          <UserCheck className="w-3.5 h-3.5 text-slate-400 absolute right-3 pointer-events-none" />
          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="w-full h-10 pr-8 pl-3 rounded-xl bg-[#12121F] border border-purple-400/20 text-xs sm:text-sm text-white"
          >
            <option value="all">كل المديرين</option>
            {actors.map((a) => (
              <option key={a.email} value={a.email}>
                {a.label} {a.isOwner ? '(المالك)' : '(مدير مساعد)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Table */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            لا توجد حركات إدارية مسجلة مطابقة لخيارات البحث الحالية.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-right text-xs sm:text-sm">
              <thead className="bg-[#07070D]/80 text-[11px] text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4 font-semibold">التاريخ والوقت</th>
                  <th className="py-3 px-4 font-semibold">المدير المنفّذ</th>
                  <th className="py-3 px-4 font-semibold">نوع العملية</th>
                  <th className="py-3 px-4 font-semibold">تفاصيل الإجراء</th>
                  <th className="py-3 px-4 font-semibold">المرجع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {filtered.map((log) => {
                  const meta = ACTION_LABELS[log.actionType] ?? {
                    label: log.actionType,
                    badgeClass: 'bg-white/10 text-slate-200 border-white/15',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-[11px] text-slate-400 whitespace-nowrap font-mono-tabular">
                        {formatDateTimeAr(log.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {log.actorIsOwner && (
                            <Crown className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                          )}
                          <span className="font-bold text-white">
                            {log.actorDisplayName || log.actorEmail}
                          </span>
                          {log.actorPlatformCode && (
                            <span className="text-[10px] font-mono-tabular text-[#FACC15] bg-black/40 px-1.5 py-0.5 rounded border border-white/10">
                              {log.actorPlatformCode}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">{log.actorEmail}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-100 leading-relaxed min-w-[240px]">
                        {log.summaryAr}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-[11px] text-slate-300 whitespace-nowrap">
                        {log.targetId || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
