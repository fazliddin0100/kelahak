'use client';

import { Building2 } from 'lucide-react';
import { useMemo, useState } from 'react';

export type ShahobchaRef = {
  id: string;
  name: string;
  province: string;
} | null;

/** Shahobchaga biriktirilmagan userlar (superadmin, eski yozuvlar) */
const NONE = '__none';
const ALL = '__all';

export const shahobchaKey = (s: ShahobchaRef) => s?.id ?? NONE;
export const shahobchaLabel = (s: ShahobchaRef) => (s ? `${s.name} (${s.province})` : 'Shahobchaga biriktirilmagan');

type Option = { key: string; label: string; count: number };

/**
 * Ro'yxatni shahobchalar kesimida: tanlangan shahobcha bo'yicha filtr va
 * shahobcha bo'yicha tartib (bir shahobcha yozuvlari ketma-ket, sarlavha bilan ko'rsatish uchun).
 */
export function useShahobchaGroups<T extends { shahobcha: ShahobchaRef }>(items: T[]) {
  const [selected, setSelected] = useState<string>(ALL);

  const { options, sorted } = useMemo(() => {
    const map = new Map<string, Option & { sort: string }>();
    for (const it of items) {
      const key = shahobchaKey(it.shahobcha);
      const o = map.get(key);
      if (o) o.count++;
      else
        map.set(key, {
          key,
          label: shahobchaLabel(it.shahobcha),
          count: 1,
          // Biriktirilmaganlar oxirida
          sort: it.shahobcha ? `0${it.shahobcha.province}\u0000${it.shahobcha.name}` : '1',
        });
    }
    const opts = [...map.values()].sort((a, b) => a.sort.localeCompare(b.sort, 'uz'));
    const order = new Map(opts.map((o, i) => [o.key, i]));
    const rows = items
      .map((it, i) => ({ it, i }))
      .sort((a, b) => order.get(shahobchaKey(a.it.shahobcha))! - order.get(shahobchaKey(b.it.shahobcha))! || a.i - b.i)
      .map((x) => x.it);
    return { options: opts.map(({ sort: _s, ...o }) => o), sorted: rows };
  }, [items]);

  const active = selected === ALL || options.some((o) => o.key === selected) ? selected : ALL;
  const rows = useMemo(
    () => (active === ALL ? sorted : sorted.filter((it) => shahobchaKey(it.shahobcha) === active)),
    [sorted, active],
  );

  return { options, selected: active, setSelected, rows, total: items.length };
}

export function ShahobchaSelect({
  options,
  value,
  total,
  onChange,
}: {
  options: Option[];
  value: string;
  total: number;
  onChange: (v: string) => void;
}) {
  return (
    <label className="relative flex w-full shrink-0 items-center sm:w-72">
      <Building2 className="pointer-events-none absolute left-3 size-4 text-slate-400" />
      <span className="sr-only">Shahobcha bo‘yicha saralash</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full appearance-none truncate rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-700 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20">
        <option value={ALL}>Barcha shahobchalar ({total})</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label} ({o.count})
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-[10px] text-slate-400">▼</span>
    </label>
  );
}

/** Jadvalda shahobcha sarlavhasi qatori (guruh boshlanganda) */
export function ShahobchaGroupRow({
  shahobcha,
  count,
  colSpan,
}: {
  shahobcha: ShahobchaRef;
  count: number;
  colSpan: number;
}) {
  return (
    <tr className="bg-slate-100/80">
      <td colSpan={colSpan} className="px-3 py-1.5 text-[11px] font-semibold text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <Building2 className="size-3.5 text-primary" />
          {shahobchaLabel(shahobcha)}
          <span className="rounded-full bg-white px-1.5 font-medium tabular-nums text-slate-500 ring-1 ring-slate-200">
            {count}
          </span>
        </span>
      </td>
    </tr>
  );
}

/** Sahifadagi qatorlarni guruh sarlavhalari bilan: sarlavha har bir shahobcha boshida (va sahifa boshida) */
export function withGroupHeaders<T extends { shahobcha: ShahobchaRef }>(pageRows: T[], allRows: T[]) {
  // Sarlavhadagi son — joriy filtr/qidiruvdan keyin shu shahobchada qolgan yozuvlar
  const counts = new Map<string, number>();
  for (const r of allRows) counts.set(shahobchaKey(r.shahobcha), (counts.get(shahobchaKey(r.shahobcha)) ?? 0) + 1);
  const out: ({ kind: 'header'; shahobcha: ShahobchaRef; count: number; key: string } | { kind: 'row'; row: T })[] = [];
  let prev: string | null = null;
  for (const row of pageRows) {
    const key = shahobchaKey(row.shahobcha);
    if (key !== prev)
      out.push({
        kind: 'header',
        shahobcha: row.shahobcha,
        count: counts.get(key) ?? 0,
        key: `h-${key}`,
      });
    out.push({ kind: 'row', row });
    prev = key;
  }
  return out;
}
