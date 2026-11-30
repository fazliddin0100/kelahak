'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import LoadingState from '@/components/LoadingState';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { IJob, IPersonal, IUserPopulated } from '@/types/user';
import { Building2, Check, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

type Party = {
  userId: string;
  fullName: string;
  personal: { name: string; fName: string; sName: string; province: string };
  job: { position: string; militaryRank: string; organ: string; department: string };
  role: string;
};

type PartiesResponse = {
  me: string;
  myProvince: string;
  senders: Party[];
  provinces: { province: string; organizations: { id: string; name: string; users: Party[] }[] }[];
};

const ROLE_LABEL: Record<string, string> = {
  commander: 'Rahbar',
  deputyCommander: 'O‘rinbosar',
  departmentCommander: 'Bo‘lim boshlig‘i',
};

const toPopulated = (p: Party): IUserPopulated => ({
  userId: p.userId,
  personal: { ...p.personal } as IPersonal,
  job: { ...p.job, isUserTrue: true } as IJob,
});

const norm = (v: string) => v.toLowerCase().replace(/[‘’ʼʻ`]/g, "'");

interface BildirgiModalProps {
  open: boolean;
  onClose: () => void;
  /** Oldin tanlanganlar (oyna qayta ochilganda belgilangan holda turadi) */
  initialSenderId?: string;
  initialReceiverIds?: string[];
  onSave: (v: { sender: IUserPopulated | null; receivers: IUserPopulated[] }) => void;
}

/** Bildirgi: kim yozayotgani (o'z tashkiloti) va kimga — istalgan tashkilot rahbariyati, viloyat kesimida */
export default function BildirgiModal({ open, ...rest }: BildirgiModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && rest.onClose()}>
      {/* Har ochilishda yangidan: ro'yxat qayta yuklanadi */}
      {open && <BildirgiBody {...rest} />}
    </Dialog>
  );
}

function BildirgiBody({ onClose, initialSenderId, initialReceiverIds, onSave }: Omit<BildirgiModalProps, 'open'>) {
  const [data, setData] = useState<PartiesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [senderId, setSenderId] = useState('');
  const [receiverIds, setReceiverIds] = useState<string[]>([]);
  const [province, setProvince] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/users/bildirgi-parties', { credentials: 'include', cache: 'no-store' })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.message || 'Ro‘yxat yuklanmadi');
        return body as PartiesResponse;
      })
      .then((d) => {
        if (!active) return;
        setData(d);
        setSenderId(initialSenderId && d.senders.some((s) => s.userId === initialSenderId) ? initialSenderId : d.me);
        setReceiverIds(initialReceiverIds ?? []);
        setProvince(d.provinces[0]?.province ?? '');
      })
      .catch((e: Error) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // Oyna ochilganda bir marta yuklanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allRecipients = useMemo(() => {
    const m = new Map<string, Party & { org: string }>();
    for (const p of data?.provinces ?? [])
      for (const o of p.organizations) for (const u of o.users) m.set(u.userId, { ...u, org: o.name });
    return m;
  }, [data]);

  const visibleOrgs = useMemo(() => {
    const prov = data?.provinces.find((p) => p.province === province);
    if (!prov) return [];
    const q = norm(query.trim());
    if (!q) return prov.organizations;
    return prov.organizations
      .map((o) => ({
        ...o,
        users: norm(o.name).includes(q) ? o.users : o.users.filter((u) => norm(`${u.fullName} ${u.job.position}`).includes(q)),
      }))
      .filter((o) => o.users.length > 0);
  }, [data, province, query]);

  const toggle = (id: string) =>
    setReceiverIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = () => {
    const sender = data?.senders.find((s) => s.userId === senderId);
    const receivers = receiverIds.map((id) => allRecipients.get(id)).filter((u): u is Party & { org: string } => !!u);
    onSave({ sender: sender ? toPopulated(sender) : null, receivers: receivers.map(toPopulated) });
    onClose();
  };

  return (
    <>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bildirgi</DialogTitle>
          <DialogDescription>Bildirgini kim yozayotganini va kimga yozilayotganini tanlang.</DialogDescription>
        </DialogHeader>

        {loading ?
          <LoadingState message="Ro‘yxat yuklanmoqda..." className="py-2" />
        : error ?
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </p>
        : data && (
            <div className="flex min-h-0 flex-1 flex-col gap-4">
              {/* Kimdan */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor="bildirgi-sender">
                  Kimdan (bildirgini yozuvchi)
                </label>
                <Select value={senderId} onValueChange={setSenderId}>
                  <SelectTrigger id="bildirgi-sender" className="w-full">
                    <SelectValue placeholder="Tanlang" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.senders.map((u) => (
                      <SelectItem key={u.userId} value={u.userId}>
                        {u.job.militaryRank} {u.fullName} ({u.job.position})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Kimga */}
              <div className="flex min-h-0 flex-1 flex-col gap-1.5">
                <span className="text-sm font-medium">Kimga (qabul qiluvchi)</span>
                {data.provinces.length === 0 ?
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
                    Tizimda rahbar, o‘rinbosar yoki bo‘lim boshlig‘i roli berilgan tasdiqlangan xodim topilmadi.
                  </p>
                : <>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Select value={province} onValueChange={(v) => { setProvince(v); setQuery(''); }}>
                        <SelectTrigger className="w-full sm:w-56" aria-label="Viloyat">
                          <SelectValue placeholder="Viloyatni tanlang" />
                        </SelectTrigger>
                        <SelectContent>
                          {data.provinces.map((p) => {
                            const n = p.organizations.reduce((s, o) => s + o.users.length, 0);
                            return (
                              <SelectItem key={p.province} value={p.province}>
                                {p.province} ({n})
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Tashkilot, F.I.Sh. yoki lavozim..."
                          aria-label="Qabul qiluvchini qidirish"
                          className="h-9 w-full rounded-md border border-slate-200 pl-8 pr-3 text-sm outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
                        />
                      </div>
                    </div>

                    <div className="min-h-[180px] flex-1 overflow-y-auto rounded-lg border border-slate-200">
                      {visibleOrgs.length === 0 ?
                        <p className="px-3 py-4 text-center text-sm text-slate-500">Hech kim topilmadi.</p>
                      : visibleOrgs.map((o) => (
                          <div key={o.id}>
                            <p className="sticky top-0 z-10 flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                              <Building2 className="size-3.5 text-slate-500" />
                              {o.name}
                            </p>
                            <ul>
                              {o.users.map((u) => {
                                const on = receiverIds.includes(u.userId);
                                return (
                                  <li key={u.userId}>
                                    <button
                                      type="button"
                                      onClick={() => toggle(u.userId)}
                                      aria-pressed={on}
                                      className={cn(
                                        'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition hover:bg-slate-50',
                                        on && 'bg-sky-50 hover:bg-sky-50'
                                      )}>
                                      <span
                                        className={cn(
                                          'flex size-4 shrink-0 items-center justify-center rounded border',
                                          on ? 'border-primary bg-primary text-white' : 'border-slate-300'
                                        )}>
                                        {on && <Check className="size-3" />}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium text-slate-800">
                                          {u.job.militaryRank} {u.fullName}
                                        </span>
                                        <span className="block truncate text-xs text-slate-500">{u.job.position}</span>
                                      </span>
                                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                                        {ROLE_LABEL[u.role] ?? u.role}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))
                      }
                    </div>
                  </>
                }

                {receiverIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {receiverIds.map((id) => {
                      const u = allRecipients.get(id);
                      if (!u) return null;
                      return (
                        <span key={id} className="inline-flex items-center gap-1 rounded-full bg-sky-100 py-0.5 pl-2.5 pr-1 text-xs text-sky-900">
                          {u.fullName} · {u.org}
                          <button
                            type="button"
                            onClick={() => toggle(id)}
                            aria-label={`${u.fullName} ni olib tashlash`}
                            className="flex size-5 items-center justify-center rounded-full hover:bg-sky-200">
                            <X className="size-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )
        }

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button onClick={save} disabled={!senderId || receiverIds.length === 0}>
            Saqlash
          </Button>
        </DialogFooter>
      </DialogContent>
    </>
  );
}
