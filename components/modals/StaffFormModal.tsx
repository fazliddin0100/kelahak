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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { districtGroupsFor } from '@/lib/uzDistricts';
import type { IUserPopulated } from '@/types/user';
import { Building2, Eye, EyeOff, Loader2, UserPlus, UserRoundPen } from 'lucide-react';
import { useState, type FormEvent } from 'react';

type Values = {
  fName: string;
  name: string;
  sName: string;
  district: string;
  department: string;
  position: string;
  militaryRank: string;
  login: string;
  password: string;
};

const EMPTY: Values = {
  fName: '',
  name: '',
  sName: '',
  district: '',
  department: '',
  position: '',
  militaryRank: '',
  login: '',
  password: '',
};

const fromUser = (u: IUserPopulated): Values => ({
  fName: u.personal?.fName ?? '',
  name: u.personal?.name ?? '',
  sName: u.personal?.sName ?? '',
  district: u.personal?.district ?? '',
  department: u.job?.department ?? '',
  position: u.job?.position ?? '',
  militaryRank: u.job?.militaryRank ?? '',
  login: u.login ?? '',
  password: '',
});

type Props = {
  /** null — yopiq; 'new' — yangi xodim; user — tahrirlash */
  target: IUserPopulated | 'new' | null;
  /** Admin viloyati va shahobchasi */
  me: { province: string; shahobcha: string } | null;
  onClose: () => void;
  onSaved: () => void;
};

/** Shahobcha admini: xodim qo'shish yoki uning barcha ma'lumotlarini (login va parol ham) o'zgartirish */
export default function StaffFormModal({ target, me, onClose, onSaved }: Props) {
  return (
    <Dialog open={target !== null} onOpenChange={(v) => !v && onClose()}>
      {target !== null && (
        <StaffForm key={target === 'new' ? 'new' : target.userId} target={target} me={me} onClose={onClose} onSaved={onSaved} />
      )}
    </Dialog>
  );
}

function StaffForm({ target, me, onClose, onSaved }: Omit<Props, 'target'> & { target: IUserPopulated | 'new' }) {
  const isNew = target === 'new';
  const initial = isNew ? EMPTY : fromUser(target);
  const [v, setV] = useState<Values>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const province = isNew ? (me?.province ?? '') : (target.personal?.province ?? me?.province ?? '');
  const groups = districtGroupsFor(province);
  // Eski xodimlarda ro'yxatda yo'q hudud bo'lishi mumkin — u ham ko'rinib tursin
  const knownDistrict = groups.some((g) => g.items.includes(v.district));

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isNew) {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(v),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'Xodimni qo‘shib bo‘lmadi');
        toast.success(data.message || 'Xodim qo‘shildi');
      } else {
        // Shaxsiy va ish ma'lumotlari
        const profileKeys = ['fName', 'name', 'sName', 'district', 'department', 'position', 'militaryRank'] as const;
        const profile = Object.fromEntries(profileKeys.filter((k) => v[k] !== initial[k]).map((k) => [k, v[k]]));
        if (Object.keys(profile).length > 0) {
          const res = await fetch(`/api/users/${target.userId}/profile`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(profile),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.message || 'Ma’lumotlarni saqlab bo‘lmadi');
        }
        // Login va/yoki yangi parol
        const creds: Record<string, string> = {};
        if (v.login.trim().toLowerCase() !== initial.login) creds.login = v.login.trim().toLowerCase();
        if (v.password) creds.password = v.password;
        if (Object.keys(creds).length > 0) {
          const res = await fetch(`/api/users/${target.userId}/credentials`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(creds),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.message || 'Login/parolni saqlab bo‘lmadi');
        }
        if (Object.keys(profile).length === 0 && Object.keys(creds).length === 0) {
          onClose();
          return;
        }
        toast.success('Ma’lumotlar saqlandi');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setBusy(false);
    }
  };

  const Icon = isNew ? UserPlus : UserRoundPen;

  return (
    <DialogContent className="flex max-h-[92vh] flex-col sm:max-w-2xl">
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4" autoComplete="off">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-5 text-primary" />
            {isNew ? 'Ro‘yxatdan o‘tkazish — yangi xodim' : 'Xodim ma’lumotlarini tahrirlash'}
          </DialogTitle>
          <DialogDescription>
            {isNew ?
              'Xodim sizning shahobchangizga biriktiriladi va darhol tizimga kira oladi.'
            : 'Barcha ma’lumotlarni o‘zgartirish mumkin. Parol maydonini bo‘sh qoldirsangiz parol o‘zgarmaydi.'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          {/* Shahobcha va viloyat — o'zgarmaydi */}
          <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200">
            <Building2 className="size-4 shrink-0 text-slate-400" />
            <span className="min-w-0 truncate">
              <b className="font-medium text-slate-800">
                {me?.shahobcha || (target !== 'new' ? target.job?.shahobcha : '') || '—'}
              </b>
              {province ? ` · ${province}` : ''}
            </span>
          </div>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Shaxsiy ma’lumotlar</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="sf-fname" label="Familiya" value={v.fName} onChange={set('fName')} />
              <Field id="sf-name" label="Ism" value={v.name} onChange={set('name')} />
              <Field id="sf-sname" label="Otasining ismi" value={v.sName} onChange={set('sName')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sf-district">Hudud (shahar yoki tuman)</Label>
              <Select value={v.district || undefined} onValueChange={(d) => setV((p) => ({ ...p, district: d }))}>
                <SelectTrigger id="sf-district" className="w-full">
                  <SelectValue placeholder="Hududni tanlang" />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  {!knownDistrict && v.district && <SelectItem value={v.district}>{v.district}</SelectItem>}
                  {groups.map((g) => (
                    <SelectGroup key={g.title}>
                      <SelectLabel>{g.title}</SelectLabel>
                      {g.items.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Ish joyi</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="sf-dep" label="Bo‘lim" value={v.department} onChange={set('department')} />
              <Field id="sf-pos" label="Lavozim" value={v.position} onChange={set('position')} />
              <Field id="sf-rank" label="Unvon" value={v.militaryRank} onChange={set('militaryRank')} />
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Tizimga kirish</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                id="sf-login"
                label="Login"
                value={v.login}
                onChange={set('login')}
                placeholder="masalan: aliyev_v"
                hint={!isNew ? 'O‘zgarsa, xodimning ochiq sessiyalari yopiladi.' : 'Kichik lotin harflari, raqam, _ va -'}
              />
              <div className="space-y-1.5">
                <Label htmlFor="sf-pass">{isNew ? 'Parol' : 'Yangi parol'}</Label>
                <div className="relative">
                  <Input
                    id="sf-pass"
                    type={showPw ? 'text' : 'password'}
                    value={v.password}
                    onChange={set('password')}
                    autoComplete="new-password"
                    placeholder={isNew ? '' : 'O‘zgartirmaslik uchun bo‘sh qoldiring'}
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                    className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-600">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            </div>
          </fieldset>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Bekor qilish
          </Button>
          <Button type="submit" disabled={busy} className="gap-2">
            {busy && <Loader2 className="size-4 animate-spin" />}
            {isNew ? 'Xodimni qo‘shish' : 'Saqlash'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input id={props.id} value={props.value} onChange={props.onChange} placeholder={props.placeholder} autoComplete="off" />
      {props.hint && <p className="text-xs text-slate-500">{props.hint}</p>}
    </div>
  );
}
