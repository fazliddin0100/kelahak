'use client';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import LoadingState from '@/components/LoadingState';
import { useSuperAdminUsers } from '@/hooks/useSuperAdminUsers';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/sonner';
import {
  Building2,
  CircleUserRound,
  Loader2,
  Search,
  Trash2,
  UserRoundCheck,
  UserRoundX,
  Users,
} from 'lucide-react';
import { ROLE_LABELS, type DbRole } from '@/lib/roles';
import { useMemo, useState } from 'react';
import { SaSectionShell } from './shared';

export default function SuperAdminUsers() {
  const { users, shahobchalar, loading, refetch } = useSuperAdminUsers();
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Tanlangan shahobcha: id, 'none' (shahobchasiz), 'all' (hammasi); null — avtomatik
  const [selected, setSelected] = useState<string | null>(null);

  // Shahobcha bo'yicha soni va ruxsat kutayotganlar
  const stats = useMemo(() => {
    const m = new Map<string, { total: number; pending: number }>();
    for (const u of users) {
      const k = u.job?.shahobchaId || 'none';
      const st = m.get(k) ?? { total: 0, pending: 0 };
      st.total++;
      if (!u.job?.isUserTrue) st.pending++;
      m.set(k, st);
    }
    return m;
  }, [users]);

  // Viloyat -> shahobchalar (tugmalar)
  const groups = useMemo(() => {
    const g = new Map<string, typeof shahobchalar>();
    for (const sh of shahobchalar) g.set(sh.province, [...(g.get(sh.province) ?? []), sh]);
    return [...g.entries()];
  }, [shahobchalar]);

  const firstWithUsers = shahobchalar.find((sh) => (stats.get(sh.id)?.total ?? 0) > 0)?.id;
  const current = selected ?? firstWithUsers ?? 'all';
  const currentName =
    current === 'all' ? 'Barcha shahobchalar'
    : current === 'none' ? 'Shahobchaga biriktirilmagan'
    : (shahobchalar.find((sh) => sh.id === current)?.name ?? '');

  const filtered = users.filter((u) => {
    if (current !== 'all' && (u.job?.shahobchaId || 'none') !== current) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const name = `${u.personal?.fName} ${u.personal?.name} ${u.personal?.sName}`.toLowerCase();
    return (
      name.includes(q) ||
      (u.job?.position ?? '').toLowerCase().includes(q) ||
      (u.job?.department ?? '').toLowerCase().includes(q) ||
      (u.job?.roleName ?? '').toLowerCase().includes(q)
    );
  });

  const grant = async (userId: string) => {
    setBusy(userId);
    try {
      const res = await fetch('/api/superadmin/users/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      toast.success('Ruxsat berildi');
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Xatolik');
    } finally {
      setBusy(null);
    }
  };

  const revoke = async (userId: string) => {
    setBusy(userId);
    try {
      const res = await fetch('/api/superadmin/users/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      toast.success('Ruxsat bekor qilindi');
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Xatolik');
    } finally {
      setBusy(null);
    }
  };

  // O'chirish (tasdiq oynasi orqali)
  const [toDelete, setToDelete] = useState<(typeof users)[number] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/superadmin/users/${encodeURIComponent(toDelete.userId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'O‘chirib bo‘lmadi');
      toast.success(data.message || 'O‘chirildi');
      setToDelete(null);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Xatolik');
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const pending = filtered.filter((u) => !u.job?.isUserTrue).length;

  return (
    <SaSectionShell
      title="Barcha foydalanuvchilar"
      description="Barcha viloyatlar — ruxsat berish / bekor qilish (SuperAdmin)"
      icon={Users}
      iconClassName="bg-slate-100 text-primary">
      <div className="p-5">
        {/* Shahobchalar — viloyat bo'yicha tugmalar */}
        {!loading && (
          <div className="mb-5 space-y-3">
            <div className="flex flex-wrap gap-2">
              <ShahobchaButton
                active={current === 'all'}
                onClick={() => setSelected('all')}
                label="Hammasi"
                total={users.length}
                pending={users.filter((u) => !u.job?.isUserTrue).length}
              />
              {(stats.get('none')?.total ?? 0) > 0 && (
                <ShahobchaButton
                  active={current === 'none'}
                  onClick={() => setSelected('none')}
                  label="Shahobchasiz"
                  total={stats.get('none')?.total ?? 0}
                  pending={stats.get('none')?.pending ?? 0}
                />
              )}
            </div>
            {groups.map(([province, list]) => (
              <div key={province}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{province}</p>
                <div className="flex flex-wrap gap-2">
                  {list.map((sh) => (
                    <ShahobchaButton
                      key={sh.id}
                      active={current === sh.id}
                      onClick={() => setSelected(sh.id)}
                      label={sh.name}
                      total={stats.get(sh.id)?.total ?? 0}
                      pending={stats.get(sh.id)?.pending ?? 0}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="F.I.Sh, lavozim, bo‘lim yoki rol..."
              aria-label="Foydalanuvchini qidirish"
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
          </div>
          <p className="text-sm text-slate-500">
            <span className="font-medium text-slate-700">{currentName}</span> · {filtered.length} ta
            {pending > 0 && (
              <>
                {' '}
                · <span className="font-semibold text-amber-600">{pending}</span>{' '}
                kutilmoqda
              </>
            )}
          </p>
        </div>

        {loading ?
          <LoadingState fullScreen message="Foydalanuvchilar yuklanmoqda..." />
        : <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="max-h-[calc(100vh-320px)] overflow-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3">№</th>
                    <th className="px-3 py-3">F.I.Sh</th>
                    {current === 'all' && <th className="px-3 py-3">Shahobcha</th>}
                    <th className="px-3 py-3">Lavozim</th>
                    <th className="px-3 py-3">Bo‘lim</th>
                    <th className="px-3 py-3">Rol</th>
                    <th className="px-3 py-3">Holat</th>
                    <th className="px-3 py-3 text-center">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-sm text-slate-500">
                        {search ? 'Qidiruv bo‘yicha hech kim topilmadi.' : 'Bu shahobchada hali foydalanuvchi yo‘q.'}
                      </td>
                    </tr>
                  )}
                  {filtered.map((u, i) => {
                    const ok = Boolean(u.job?.isUserTrue);
                    const isBusy = busy === u.userId;
                    return (
                      <tr key={u.userId} className="hover:bg-slate-50">
                        <td className="px-3 py-3 text-slate-500">{i + 1}</td>
                        <td className="px-3 py-3 font-medium">
                          <span className="flex items-center gap-2">
                            <CircleUserRound className="size-4 text-slate-400" />
                            {u.personal?.fName} {u.personal?.name} {u.personal?.sName}
                          </span>
                        </td>
                        {current === 'all' && (
                          <td className="px-3 py-3 text-slate-600">
                            {u.job?.shahobchaName || <span className="text-slate-400">—</span>}
                          </td>
                        )}
                        <td className="px-3 py-3 text-slate-600">{u.job?.position || '—'}</td>
                        <td className="px-3 py-3 text-slate-600">{u.job?.department || '—'}</td>
                        <td className="px-3 py-3">
                          <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                            {ROLE_LABELS[u.job?.roleName as DbRole] ?? u.job?.roleName ?? '—'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                              ok
                                ? 'bg-emerald-100 text-emerald-700 ring-emerald-200'
                                : 'bg-amber-100 text-amber-700 ring-amber-200'
                            )}>
                            {ok ? 'Ruxsat bor' : 'Kutilmoqda'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex justify-center gap-1">
                            {!ok ?
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                className="h-8 border-emerald-200 text-emerald-700"
                                onClick={() => grant(u.userId)}>
                                {isBusy ?
                                  <Loader2 className="size-3.5 animate-spin" />
                                : <UserRoundCheck className="size-3.5" />}
                                Ruxsat
                              </Button>
                            : <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  isBusy || u.job?.roleName === 'superAdmin'
                                }
                                className="h-8 border-red-200 text-red-600"
                                onClick={() => revoke(u.userId)}>
                                {isBusy ?
                                  <Loader2 className="size-3.5 animate-spin" />
                                : <UserRoundX className="size-3.5" />}
                                Bekor
                              </Button>
                            }
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isBusy || u.job?.roleName === 'superAdmin'}
                              className="h-8 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                              title="Userni o‘chirish"
                              aria-label={`${u.personal?.fName ?? ''} ${u.personal?.name ?? ''} ni o‘chirish`}
                              onClick={() => setToDelete(u)}>
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(v) => !v && !deleting && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="size-5 text-red-600" />
              Userni o‘chirasizmi?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-slate-600">
                <p>
                  <b className="text-slate-800">
                    {toDelete?.personal?.fName} {toDelete?.personal?.name} {toDelete?.personal?.sName}
                  </b>
                  {toDelete?.job?.shahobchaName ? ` (${toDelete.job.shahobchaName})` : ''} tizimdan butunlay
                  o‘chiriladi: login, shaxsiy ma’lumot, E-IMZO sertifikatlari va kompyuterlari. Bu amalni qaytarib
                  bo‘lmaydi.
                </p>
                <p>
                  Userning hujjatlari yoki imzolari bo‘lsa, tarix buzilmasligi uchun o‘chirilmaydi — bunda ruxsatini
                  bekor qiling.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Orqaga</AlertDialogCancel>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting} className="gap-2">
              {deleting && <Loader2 className="size-4 animate-spin" />}
              Ha, o‘chirish
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SaSectionShell>
  );
}

function ShahobchaButton({
  active,
  onClick,
  label,
  total,
  pending,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  total: number;
  pending: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition',
        active ?
          'border-primary bg-primary text-white shadow-sm'
        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
      )}>
      <Building2 className={cn('size-4', active ? 'text-white/80' : 'text-slate-400')} />
      <span className="max-w-[220px] truncate">{label}</span>
      <span
        className={cn(
          'rounded-full px-1.5 text-xs tabular-nums',
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
        )}>
        {total}
      </span>
      {pending > 0 && (
        <span
          title={`${pending} ta ruxsat kutmoqda`}
          className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold tabular-nums text-amber-700">
          {pending}
        </span>
      )}
    </button>
  );
}
