'use client';

import GrantAccessModal from '@/components/modals/GrantAccessModal';
import StaffFormModal from '@/components/modals/StaffFormModal';
import LoadingState from '@/components/LoadingState';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import useGrantUser from '@/hooks/useGrantUserHook';
import useRevokeUser from '@/hooks/useRevokUserHook';
import { useSessionsUsers } from '@/hooks/useSessionsUsers';
import { isAssignableRole, ROLE_LABELS } from '@/lib/roles';
import { cn } from '@/lib/utils';
import type { IUserPopulated } from '@/types/user';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Search,
  ShieldCheck,
  UserPlus,
  UserRoundCheck,
  UserRoundX,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SectionShell } from './shared';

/** Jadvalda bir sahifada ko'pi bilan 15 ta xodim */
const PAGE_SIZE = 15;
type StatusFilter = 'all' | 'active' | 'pending';

const fullName = (u: IUserPopulated) =>
  [u.personal?.fName, u.personal?.name, u.personal?.sName].filter(Boolean).join(' ');
const initials = (u: IUserPopulated) =>
  ((u.personal?.fName?.[0] ?? '') + (u.personal?.name?.[0] ?? '')).toUpperCase() || '?';
const isAdminRow = (u: IUserPopulated) => u.job?.roleName === 'admin' || u.job?.roleName === 'superAdmin';
const roleLabel = (u: IUserPopulated) =>
  u.job?.roleName && (isAssignableRole(u.job.roleName) || u.job.roleName === 'admin') ?
    ROLE_LABELS[u.job.roleName as keyof typeof ROLE_LABELS]
  : (u.job?.roleName ?? '—');

const UsersPage = () => {
  const { users, me, loading, refetch } = useSessionsUsers();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(0);
  const { revokeUser, loadingIds } = useRevokeUser(refetch);
  const { grantUser, loadingIds: grantLoadingIds } = useGrantUser(refetch);
  const [grantTarget, setGrantTarget] = useState<IUserPopulated | null>(null);
  const [formTarget, setFormTarget] = useState<IUserPopulated | 'new' | null>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return (users ?? []).filter((u) => {
      if (status === 'active' && !u.job?.isUserTrue) return false;
      if (status === 'pending' && u.job?.isUserTrue) return false;
      if (!q) return true;
      return [fullName(u), u.login, u.personal?.district, u.job?.department, u.job?.position, u.job?.militaryRank]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [users, search, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const rows = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const pendingCount = (users ?? []).filter((u) => !u.job?.isUserTrue).length;

  return (
    <SectionShell
      title="Foydalanuvchilar"
      description={me?.shahobcha ? `${me.shahobcha} xodimlari` : 'Shahobcha xodimlari'}
      icon={Users}
      iconClassName="bg-violet-500/10 text-violet-600">
      <div className="space-y-4 p-5">
        {/* Asboblar qatori */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="F.I.Sh, login, hudud, bo‘lim yoki lavozim..."
              aria-label="Xodimni qidirish"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
          </div>
          <div className="flex h-10 shrink-0 items-center rounded-lg bg-slate-100 p-1" role="group" aria-label="Holat">
            {(
              [
                ['all', `Hammasi ${users?.length ?? 0}`],
                ['active', 'Ruxsat bor'],
                ['pending', `Kutmoqda${pendingCount ? ` ${pendingCount}` : ''}`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={status === k}
                onClick={() => {
                  setStatus(k);
                  setPage(0);
                }}
                className={cn(
                  'h-8 rounded-md px-3 text-xs font-medium transition',
                  status === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                )}>
                {label}
              </button>
            ))}
          </div>
          <Button onClick={() => setFormTarget('new')} className="h-10 shrink-0 gap-2">
            <UserPlus className="size-4" />
            Yangi xodim qo‘shish
          </Button>
        </div>

        {loading ?
          <LoadingState message="Foydalanuvchilar yuklanmoqda..." />
        : <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <Table className="min-w-[980px]">
              <TableHeader className="bg-slate-50/80">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 pl-4 text-[11px] uppercase tracking-wider text-slate-500">№</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Xodim</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Hudud</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Bo‘lim</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Lavozim</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Rol</TableHead>
                  <TableHead className="text-[11px] uppercase tracking-wider text-slate-500">Holat</TableHead>
                  <TableHead className="pr-4 text-right text-[11px] uppercase tracking-wider text-slate-500">Amallar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8} className="py-12 text-center">
                      <Users className="mx-auto mb-2 size-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">Xodim topilmadi</p>
                      <p className="text-xs text-slate-400">
                        {users?.length ? 'Qidiruv yoki filtrni o‘zgartiring.' : '«Yangi xodim qo‘shish» tugmasi bilan qo‘shing.'}
                      </p>
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((u, i) => {
                  const approved = Boolean(u.job?.isUserTrue);
                  const admin = isAdminRow(u);
                  return (
                    <TableRow key={u.userId}>
                      <TableCell className="pl-4 text-xs tabular-nums text-slate-400">{current * PAGE_SIZE + i + 1}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary" aria-hidden>
                            {initials(u)}
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-[240px] truncate font-medium text-slate-900">{fullName(u) || '—'}</p>
                            <p className="truncate font-mono text-xs text-slate-500">{u.login || '—'}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[170px] truncate text-slate-600">{u.personal?.district || '—'}</TableCell>
                      <TableCell className="max-w-[160px] truncate text-slate-600">{u.job?.department || '—'}</TableCell>
                      <TableCell className="max-w-[200px]">
                        <p className="truncate text-slate-700">{u.job?.position || '—'}</p>
                        <p className="truncate text-xs text-slate-400">{u.job?.militaryRank}</p>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {roleLabel(u)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
                            approved ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          )}>
                          <span className={cn('size-1.5 rounded-full', approved ? 'bg-emerald-500' : 'bg-amber-500')} />
                          {approved ? 'Ruxsat bor' : 'Kutmoqda'}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4">
                        {admin ?
                          <p className="text-right text-xs text-slate-400">SuperAdmin boshqaradi</p>
                        : <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8 text-slate-500 hover:text-primary"
                              title="Ma’lumotlarni tahrirlash"
                              aria-label={`${fullName(u)} ma’lumotlarini tahrirlash`}
                              onClick={() => setFormTarget(u)}>
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={grantLoadingIds.has(u.userId)}
                              onClick={() => setGrantTarget(u)}
                              className={cn(
                                'h-8 gap-1.5',
                                approved ? 'text-primary' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              )}>
                              {approved ?
                                <ShieldCheck className="size-3.5" />
                              : <UserRoundCheck className="size-3.5" />}
                              {approved ? 'Huquqlar' : 'Ruxsat'}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              disabled={loadingIds.has(u.userId) || !approved}
                              onClick={() => revokeUser(u.userId)}
                              className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Tizimdan chiqarish (ruxsatni olish)"
                              aria-label={`${fullName(u)} ni tizimdan chiqarish`}>
                              <UserRoundX className="size-4" />
                            </Button>
                          </div>
                        }
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {/* Sahifalash: 15 tadan */}
            <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {filtered.length === 0 ?
                  '0 ta'
                : `${current * PAGE_SIZE + 1}–${Math.min(filtered.length, (current + 1) * PAGE_SIZE)} / ${filtered.length} ta xodim`}
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="size-8" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Oldingi sahifa">
                    <ChevronLeft className="size-4" />
                  </Button>
                  {Array.from({ length: pageCount }, (_, p) => p)
                    .filter((p) => p === 0 || p === pageCount - 1 || Math.abs(p - current) <= 1)
                    .map((p, idx, arr) => (
                      <span key={p} className="flex items-center">
                        {idx > 0 && p - arr[idx - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
                        <Button
                          variant={p === current ? 'default' : 'ghost'}
                          size="sm"
                          className="h-8 min-w-8 px-2 text-xs"
                          aria-current={p === current ? 'page' : undefined}
                          onClick={() => setPage(p)}>
                          {p + 1}
                        </Button>
                      </span>
                    ))}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    disabled={current >= pageCount - 1}
                    onClick={() => setPage(current + 1)}
                    aria-label="Keyingi sahifa">
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        }
      </div>

      <GrantAccessModal
        user={grantTarget}
        onClose={() => setGrantTarget(null)}
        onSubmit={grantUser}
        busy={!!grantTarget && grantLoadingIds.has(grantTarget.userId)}
      />
      <StaffFormModal target={formTarget} me={me} onClose={() => setFormTarget(null)} onSaved={refetch} />
    </SectionShell>
  );
};

export default UsersPage;
