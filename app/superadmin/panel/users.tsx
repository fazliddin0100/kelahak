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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import LoadingState from '@/components/LoadingState';
import { useSuperAdminUsers, type SuperAdminShahobcha } from '@/hooks/useSuperAdminUsers';
import { ROLE_LABELS, type DbRole } from '@/lib/roles';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/sonner';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  UserRoundCheck,
  UserRoundX,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SaSectionShell } from './shared';

type StatusFilter = 'all' | 'active' | 'pending';
type UserRow = ReturnType<typeof useSuperAdminUsers>['users'][number];

const PAGE_SIZES = [10, 15, 25] as const;
const ALL = 'all';
const NONE = 'none';

const fullNameOf = (u: UserRow) =>
  [u.personal?.fName, u.personal?.name, u.personal?.sName].filter(Boolean).join(' ');
const initialsOf = (u: UserRow) =>
  ((u.personal?.fName?.[0] ?? '') + (u.personal?.name?.[0] ?? '')).toUpperCase() || '?';

// Avatar ranglari — F.I.Sh bo'yicha barqaror
const AVATAR_TONES = [
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-violet-100 text-violet-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-teal-100 text-teal-700',
];
const toneOf = (s: string) => AVATAR_TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];

export default function SuperAdminUsers() {
  const { users, shahobchalar, loading, refetch } = useSuperAdminUsers();
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [province, setProvince] = useState<string>(ALL);
  const [shahobcha, setShahobcha] = useState<string>(ALL);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [pageSize, setPageSize] = useState<number>(15);
  const [page, setPage] = useState(0);

  // Shahobcha bo'yicha soni va ruxsat kutayotganlar
  const stats = useMemo(() => {
    const m = new Map<string, { total: number; pending: number }>();
    for (const u of users) {
      const k = u.job?.shahobchaId || NONE;
      const st = m.get(k) ?? { total: 0, pending: 0 };
      st.total++;
      if (!u.job?.isUserTrue) st.pending++;
      m.set(k, st);
    }
    return m;
  }, [users]);

  const provinces = useMemo(() => [...new Set(shahobchalar.map((s) => s.province))], [shahobchalar]);
  const orgById = useMemo(() => new Map(shahobchalar.map((s) => [s.id, s])), [shahobchalar]);

  const resetPage = () => setPage(0);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return users.filter((u) => {
      const shId = u.job?.shahobchaId || NONE;
      if (shahobcha !== ALL && shId !== shahobcha) return false;
      if (shahobcha === ALL && province !== ALL && orgById.get(shId)?.province !== province) return false;
      if (status === 'active' && !u.job?.isUserTrue) return false;
      if (status === 'pending' && u.job?.isUserTrue) return false;
      if (!q) return true;
      return [fullNameOf(u), u.job?.position, u.job?.department, u.job?.roleName, u.job?.shahobchaName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [users, search, shahobcha, province, status, orgById]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  const rows = filtered.slice(current * pageSize, (current + 1) * pageSize);

  const totalActive = users.filter((u) => u.job?.isUserTrue).length;
  const totalPending = users.length - totalActive;

  const callAction = async (url: string, userId: string, okMessage: string) => {
    setBusy(userId);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      toast.success(okMessage);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Xatolik');
    } finally {
      setBusy(null);
    }
  };
  const grant = (userId: string) => callAction('/api/superadmin/users/grant', userId, 'Ruxsat berildi');
  const revoke = (userId: string) => callAction('/api/superadmin/users/revoke', userId, 'Ruxsat bekor qilindi');

  // O'chirish (tasdiq oynasi orqali)
  const [toDelete, setToDelete] = useState<UserRow | null>(null);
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

  const showOrgColumn = shahobcha === ALL;

  return (
    <SaSectionShell
      title="Barcha foydalanuvchilar"
      description="Shahobchalar kesimida — ruxsat berish, bekor qilish va o‘chirish (SuperAdmin)"
      icon={Users}
      iconClassName="bg-slate-100 text-primary"
      fill>
      <div className="space-y-4 p-5 md:flex md:min-h-0 md:flex-1 md:flex-col md:space-y-0 md:gap-4">
        {/* Qisqa statistika */}
        <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={Users} label="Jami foydalanuvchi" value={users.length} tone="slate" />
          <StatCard icon={ShieldCheck} label="Ruxsat bor" value={totalActive} tone="emerald" />
          <StatCard icon={Clock3} label="Ruxsat kutmoqda" value={totalPending} tone="amber" />
          <StatCard icon={Building2} label="Shahobchalar" value={shahobchalar.length} tone="sky" />
        </div>

        {/* Filtrlar — bitta qator */}
        <div className="flex shrink-0 flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2 lg:flex-row lg:items-center">
          <Select
            value={province}
            onValueChange={(v) => {
              setProvince(v);
              setShahobcha(ALL);
              resetPage();
            }}>
            <SelectTrigger className="h-9 w-full bg-white lg:w-48" aria-label="Viloyat">
              <SelectValue placeholder="Viloyat" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Barcha viloyatlar</SelectItem>
              {provinces.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <ShahobchaPicker
            value={shahobcha}
            onChange={(v) => {
              setShahobcha(v);
              resetPage();
            }}
            shahobchalar={province === ALL ? shahobchalar : shahobchalar.filter((s) => s.province === province)}
            stats={stats}
            showNone={(stats.get(NONE)?.total ?? 0) > 0}
          />

          <div className="flex h-9 shrink-0 items-center rounded-lg bg-white p-0.5 ring-1 ring-slate-200" role="group" aria-label="Holat">
            {(
              [
                ['all', 'Hammasi'],
                ['active', 'Ruxsat bor'],
                ['pending', 'Kutmoqda'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={status === k}
                onClick={() => {
                  setStatus(k);
                  resetPage();
                }}
                className={cn(
                  'h-8 rounded-md px-3 text-xs font-medium transition',
                  status === k ? 'bg-primary text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                )}>
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              placeholder="F.I.Sh, lavozim, bo‘lim yoki rol..."
              aria-label="Foydalanuvchini qidirish"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
          </div>
        </div>

        {loading ?
          <LoadingState message="Foydalanuvchilar yuklanmoqda..." />
        : <div className="overflow-hidden rounded-xl border border-slate-200 bg-white md:flex md:min-h-0 md:flex-col">
            <div className="overflow-auto md:min-h-0">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] shadow-[inset_0_-1px_0_rgb(226_232_240)] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3">№</th>
                    <th className="px-4 py-3">Foydalanuvchi</th>
                    {showOrgColumn && <th className="px-4 py-3">Shahobcha</th>}
                    <th className="px-4 py-3">Bo‘lim</th>
                    <th className="px-4 py-3">Rol</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3 text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center">
                        <Users className="mx-auto mb-2 size-8 text-slate-300" />
                        <p className="text-sm font-medium text-slate-600">Foydalanuvchi topilmadi</p>
                        <p className="text-xs text-slate-400">Filtrlarni o‘zgartirib ko‘ring.</p>
                      </td>
                    </tr>
                  )}
                  {rows.map((u, i) => {
                    const ok = Boolean(u.job?.isUserTrue);
                    const isBusy = busy === u.userId;
                    const isSuper = u.job?.roleName === 'superAdmin';
                    const name = fullNameOf(u);
                    return (
                      <tr key={u.userId} className="group transition-colors hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-xs tabular-nums text-slate-400">{current * pageSize + i + 1}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={cn(
                                'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                                toneOf(name)
                              )}
                              aria-hidden>
                              {initialsOf(u)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">{name || '—'}</p>
                              <p className="truncate text-xs text-slate-500">
                                {[u.job?.militaryRank, u.job?.position].filter(Boolean).join(' · ') || '—'}
                              </p>
                            </div>
                          </div>
                        </td>
                        {showOrgColumn && (
                          <td className="max-w-[220px] px-4 py-3">
                            <p className="truncate text-slate-700">{u.job?.shahobchaName || '—'}</p>
                            <p className="truncate text-xs text-slate-400">
                              {orgById.get(u.job?.shahobchaId ?? '')?.province ?? ''}
                            </p>
                          </td>
                        )}
                        <td className="max-w-[180px] truncate px-4 py-3 text-slate-600">{u.job?.department || '—'}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {ROLE_LABELS[u.job?.roleName as DbRole] ?? u.job?.roleName ?? '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
                              ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                            )}>
                            <span className={cn('size-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-amber-500')} />
                            {ok ? 'Ruxsat bor' : 'Kutmoqda'}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex items-center justify-end gap-1">
                            {!ok ?
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                className="h-8 gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                onClick={() => grant(u.userId)}>
                                {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <UserRoundCheck className="size-3.5" />}
                                Ruxsat
                              </Button>
                            : <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy || isSuper}
                                className="h-8 gap-1.5 border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                onClick={() => revoke(u.userId)}>
                                {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <UserRoundX className="size-3.5" />}
                                Bekor
                              </Button>
                            }
                            <Button
                              size="icon"
                              variant="ghost"
                              disabled={isBusy || isSuper}
                              className="size-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Userni o‘chirish"
                              aria-label={`${name} ni o‘chirish`}
                              onClick={() => setToDelete(u)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Sahifalash */}
            <div className="flex shrink-0 flex-col gap-3 border-t border-slate-200 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-slate-500">
                <span>
                  {filtered.length === 0 ?
                    '0 ta'
                  : `${current * pageSize + 1}–${Math.min(filtered.length, (current + 1) * pageSize)} / ${filtered.length} ta`}
                </span>
                <span className="text-slate-300">|</span>
                <label className="flex items-center gap-1.5">
                  <span className="text-xs">Sahifada</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      resetPage();
                    }}
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs outline-none focus:border-gold"
                    aria-label="Sahifadagi qatorlar soni">
                    {PAGE_SIZES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Pagination page={current} pageCount={pageCount} onPage={setPage} />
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
                  <b className="text-slate-800">{toDelete ? fullNameOf(toDelete) : ''}</b>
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

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone: 'slate' | 'emerald' | 'amber' | 'sky';
}) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    sky: 'bg-sky-50 text-sky-600',
  };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <span className={cn('flex size-9 items-center justify-center rounded-lg', tones[tone])}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-semibold tabular-nums leading-tight text-slate-900">{value.toLocaleString('uz-UZ')}</p>
        <p className="truncate text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

/** Ko'p (1000+) shahobcha uchun: qidiruvli ochiladigan ro'yxat, viloyat bo'yicha guruhlangan */
function ShahobchaPicker({
  value,
  onChange,
  shahobchalar,
  stats,
  showNone,
}: {
  value: string;
  onChange: (v: string) => void;
  shahobchalar: SuperAdminShahobcha[];
  stats: Map<string, { total: number; pending: number }>;
  showNone: boolean;
}) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => {
    const g = new Map<string, SuperAdminShahobcha[]>();
    for (const sh of shahobchalar) g.set(sh.province, [...(g.get(sh.province) ?? []), sh]);
    return [...g.entries()];
  }, [shahobchalar]);
  const selected = shahobchalar.find((s) => s.id === value);
  const label =
    value === ALL ? 'Barcha shahobchalar'
    : value === NONE ? 'Shahobchasiz'
    : (selected?.name ?? 'Shahobcha');
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <div className="flex min-w-0 items-center gap-1 lg:w-80">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Shahobcha"
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-sm outline-none hover:bg-slate-50 focus-visible:border-gold focus-visible:ring-2 focus-visible:ring-gold/20">
            <Building2 className="size-4 shrink-0 text-slate-400" />
            <span className={cn('min-w-0 flex-1 truncate', value === ALL && 'text-slate-500')}>{label}</span>
            {value !== ALL && value !== NONE && (
              <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">
                {stats.get(value)?.total ?? 0}
              </span>
            )}
            <ChevronsUpDown className="size-4 shrink-0 text-slate-400" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(92vw,380px)] p-0" align="start">
          {/* Aniq moslik: yozilgan har bir so'z nomdagi biror so'zning boshi bo'lishi kerak («7» → «17» emas) */}
          <Command
            filter={(itemValue, search) => {
              const words = itemValue.toLowerCase().split(/\s+/);
              const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
              return terms.every((t) => words.some((w) => w.startsWith(t))) ? 1 : 0;
            }}>
            <CommandInput placeholder="Shahobcha nomini yozing..." />
            <CommandList className="max-h-80">
              <CommandEmpty>Shahobcha topilmadi.</CommandEmpty>
              <CommandGroup>
                <PickerItem active={value === ALL} onSelect={() => choose(ALL)} label="Barcha shahobchalar" value="barcha hammasi" />
                {showNone && (
                  <PickerItem
                    active={value === NONE}
                    onSelect={() => choose(NONE)}
                    label="Shahobchasiz"
                    value="shahobchasiz biriktirilmagan"
                    total={stats.get(NONE)?.total}
                    pending={stats.get(NONE)?.pending}
                  />
                )}
              </CommandGroup>
              {groups.map(([province, list]) => (
                <CommandGroup key={province} heading={province}>
                  {list.map((sh) => (
                    <PickerItem
                      key={sh.id}
                      active={value === sh.id}
                      onSelect={() => choose(sh.id)}
                      label={sh.name}
                      value={`${sh.name} ${province}`}
                      total={stats.get(sh.id)?.total ?? 0}
                      pending={stats.get(sh.id)?.pending ?? 0}
                    />
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value !== ALL && (
        <button
          type="button"
          onClick={() => onChange(ALL)}
          aria-label="Shahobcha tanlovini tozalash"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-600">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

function PickerItem({
  active,
  onSelect,
  label,
  value,
  total,
  pending,
}: {
  active: boolean;
  onSelect: () => void;
  label: string;
  value: string;
  total?: number;
  pending?: number;
}) {
  return (
    <CommandItem value={value} onSelect={onSelect} className="gap-2">
      <Check className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-transparent')} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {total !== undefined && (
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">{total}</span>
      )}
      {!!pending && (
        <span
          title={`${pending} ta ruxsat kutmoqda`}
          className="shrink-0 rounded-full bg-amber-100 px-1.5 text-xs font-semibold tabular-nums text-amber-700">
          {pending}
        </span>
      )}
    </CommandItem>
  );
}

/** Raqamli sahifalash: 1 … 4 5 6 … 20 */
function Pagination({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (p: number) => void }) {
  if (pageCount <= 1) return null;
  const pages: (number | 'gap')[] = [];
  for (let p = 0; p < pageCount; p++) {
    if (p === 0 || p === pageCount - 1 || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== 'gap') pages.push('gap');
  }
  const btn =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <nav className="flex items-center gap-1" aria-label="Sahifalar">
      <button type="button" className={cn(btn, 'text-slate-600 hover:bg-slate-100')} disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Oldingi sahifa">
        <ChevronLeft className="size-4" />
      </button>
      {pages.map((p, i) =>
        p === 'gap' ?
          <span key={`g${i}`} className="px-1 text-slate-400">
            …
          </span>
        : <button
            key={p}
            type="button"
            onClick={() => onPage(p)}
            aria-current={p === page ? 'page' : undefined}
            className={cn(btn, p === page ? 'bg-primary text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')}>
            {p + 1}
          </button>
      )}
      <button
        type="button"
        className={cn(btn, 'text-slate-600 hover:bg-slate-100')}
        disabled={page >= pageCount - 1}
        onClick={() => onPage(page + 1)}
        aria-label="Keyingi sahifa">
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
