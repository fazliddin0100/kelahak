'use client';

import { KM_OPS, type KmField, type KmOp, type KmResult } from '@/lib/crypto/uz/katManualSpec';
import { cn } from '@/lib/utils';
import { AlertTriangle, CheckCircle2, Eraser, FileInput, Play, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';

const GROUPS = Array.from(new Set(KM_OPS.map((o) => o.group)));

function defaults(op: KmOp): Record<string, string> {
  const v: Record<string, string> = {};
  for (const f of op.fields) v[f.name] = f.kind === 'select' ? (f.options?.[0]?.value ?? '') : '';
  return v;
}

const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[12px] text-slate-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

function FieldInput({ f, value, onChange }: { f: KmField; value: string; onChange: (v: string) => void }) {
  if (f.kind === 'select') {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, 'font-sans')}>
        {f.options?.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  const multi = f.kind === 'sbox' || f.kind === 'text' || (f.kind === 'hex' && (f.max ?? 0) > 64);
  return multi ? (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={f.kind === 'sbox' ? 8 : 3}
      spellCheck={false}
      className={inputCls}
    />
  ) : (
    <input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoComplete="off" className={inputCls} />
  );
}

export default function CryptoManualCheck() {
  const [opId, setOpId] = useState(KM_OPS[0].id);
  const op = useMemo(() => KM_OPS.find((o) => o.id === opId) ?? KM_OPS[0], [opId]);
  const [values, setValues] = useState<Record<string, string>>(() => defaults(KM_OPS[0]));
  const [expected, setExpected] = useState<Record<string, string>>({});
  const [result, setResult] = useState<KmResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectOp = (id: string) => {
    const next = KM_OPS.find((o) => o.id === id) ?? KM_OPS[0];
    setOpId(next.id);
    setValues(defaults(next));
    setExpected({});
    setResult(null);
    setError(null);
  };

  const fillExample = () => {
    if (!op.example) return;
    setValues({ ...defaults(op), ...op.example.values });
    setExpected({ ...op.example.expected });
    setResult(null);
  };

  const clear = () => {
    setValues(defaults(op));
    setExpected({});
    setResult(null);
    setError(null);
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch('/api/superadmin/crypto-kat/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ op: op.id, values, expected }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || `Server javobi: ${r.status}`);
      setResult(data as KmResult);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : 'Tekshirib bo‘lmadi');
    } finally {
      setBusy(false);
    }
  };

  const visibleFields = op.fields.filter((f) => !f.showIf || values[f.showIf.field] === f.showIf.value);
  const checksOf = (name: string) => result?.inputChecks.filter((c) => c.field === name) ?? [];
  const outOf = (name: string) => result?.outputs.find((o) => o.name === name);
  const compared = result?.outputs.filter((o) => o.ok !== undefined) ?? [];
  const allMatch = compared.length > 0 && compared.every((o) => o.ok);

  return (
    <div className="space-y-5 px-5 py-5">
      <div className="grid gap-3 sm:grid-cols-[220px_1fr] sm:items-center">
        <label className="text-xs font-medium text-slate-700" htmlFor="km-op">
          Algoritm va amal
        </label>
        <select id="km-op" value={op.id} onChange={(e) => selectOp(e.target.value)} className={cn(inputCls, 'font-sans text-sm')}>
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {KM_OPS.filter((o) => o.group === g).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {op.example ? (
          <button
            type="button"
            onClick={fillExample}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <FileInput className="size-3.5" />
            Standart namunasini qo‘yish ({op.example.source})
          </button>
        ) : (
          <span className="text-xs text-slate-500">{op.note ?? 'Standartda raqamli misol yo‘q.'}</span>
        )}
        <button
          type="button"
          onClick={clear}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <Eraser className="size-3.5" />
          Tozalash
        </button>
      </div>

      <div className="rounded-lg border border-slate-200">
        <p className="border-b border-slate-100 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Kirish qiymatlari</p>
        <div className="space-y-3 px-4 py-3">
          {visibleFields.map((f) => {
            const cs = checksOf(f.name);
            return (
              <div key={f.name} className="grid gap-1.5 sm:grid-cols-[220px_1fr]">
                <label className="pt-1.5 text-xs text-slate-700">
                  {f.label}
                  {f.optional && <span className="text-slate-400"> (ixtiyoriy)</span>}
                </label>
                <div className="space-y-1">
                  <FieldInput f={f} value={values[f.name] ?? ''} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />
                  {f.hint && <p className="text-[11px] text-slate-500">{f.hint}</p>}
                  {cs.map((c) => (
                    <p key={c.label + c.message} className={cn('flex items-center gap-1 text-[11px]', c.ok ? 'text-emerald-700' : 'text-red-700')}>
                      {c.ok ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
                      {c.label !== f.label ? `${c.label}: ` : ''}
                      {c.message}
                    </p>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200">
        <p className="border-b border-slate-100 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Chiqish qiymatlari — kutilgan qiymatni kiritsangiz, hisoblangani bilan solishtiriladi
        </p>
        <div className="space-y-3 px-4 py-3">
          {op.outputs.map((o) => {
            const r = outOf(o.name);
            return (
              <div key={o.name} className="grid gap-1.5 sm:grid-cols-[220px_1fr]">
                <div className="flex items-start gap-1.5 pt-1.5 text-xs text-slate-700">
                  {r?.ok === true && <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />}
                  {r?.ok === false && <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />}
                  {o.label}
                </div>
                <div className="space-y-1">
                  <div className="grid grid-cols-[80px_1fr] items-start gap-2">
                    <span className="pt-1.5 text-[11px] text-slate-500">Kutilgan</span>
                    {o.kind === 'bool' ? (
                      <select
                        value={expected[o.name] ?? ''}
                        onChange={(e) => setExpected((s) => ({ ...s, [o.name]: e.target.value }))}
                        className={cn(inputCls, 'font-sans')}>
                        <option value="">— solishtirilmaydi —</option>
                        <option value="ha">ha</option>
                        <option value="yo‘q">yo‘q</option>
                      </select>
                    ) : (
                      <input
                        value={expected[o.name] ?? ''}
                        onChange={(e) => setExpected((s) => ({ ...s, [o.name]: e.target.value }))}
                        placeholder="ixtiyoriy"
                        spellCheck={false}
                        autoComplete="off"
                        className={inputCls}
                      />
                    )}
                  </div>
                  {r && (
                    <div className="grid grid-cols-[80px_1fr] items-start gap-2">
                      <span className="pt-1 text-[11px] text-slate-500">Hisoblandi</span>
                      <code
                        className={cn(
                          'block break-all rounded px-2 py-1 font-mono text-[12px] leading-5',
                          r.ok === true && 'bg-emerald-50 text-emerald-900',
                          r.ok === false && 'bg-red-50 text-red-900',
                          r.ok === undefined && 'bg-slate-50 text-slate-800'
                        )}>
                        {r.actual || '(bo‘sh)'}
                      </code>
                    </div>
                  )}
                  {r?.message && <p className={cn('text-[11px]', r.ok ? 'text-emerald-700' : 'text-red-700')}>{r.message}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60">
          <Play className="size-4" />
          {busy ? 'Hisoblanmoqda…' : 'Tekshirish'}
        </button>
        {error && <span className="text-sm text-red-700">{error}</span>}
        {result && !result.inputsOk && (
          <span className="inline-flex items-center gap-1.5 text-sm text-red-700">
            <AlertTriangle className="size-4" />
            Kirish qiymatlarida xato bor — natija hisoblanmadi
          </span>
        )}
        {result?.inputsOk && compared.length > 0 && (
          <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', allMatch ? 'text-emerald-700' : 'text-red-700')}>
            {allMatch ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
            {compared.filter((o) => o.ok).length} / {compared.length} chiqish qiymati kutilganga mos
          </span>
        )}
        {result?.inputsOk && compared.length === 0 && (
          <span className="text-sm text-slate-600">Natija hisoblandi (kutilgan qiymat kiritilmagan)</span>
        )}
        {result && <span className="text-xs text-slate-500">{result.ms} ms</span>}
      </div>
      <p className="text-[11px] text-slate-500">
        Kiritilgan qiymatlar serverda faqat hisoblash uchun ishlatiladi: saqlanmaydi va jurnalga yozilmaydi. Haqiqiy maxfiy kalitlarni kiritmang.
      </p>
    </div>
  );
}
