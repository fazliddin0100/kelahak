'use client';

import LoadingState from '@/components/LoadingState';
import type { KatCase, KatReport, KatSection } from '@/lib/crypto/uz/katReport';
import { cn } from '@/lib/utils';
import { CheckCircle2, FlaskConical, Keyboard, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import CryptoManualCheck from './crypto-manual';
import useSWR from 'swr';
import { SaSectionShell } from './shared';

function Hex({ value, tone }: { value: string; tone?: 'ok' | 'bad' }) {
  return (
    <code
      className={cn(
        'block break-all rounded bg-slate-50 px-2 py-1 font-mono text-[12px] leading-5 text-slate-800',
        tone === 'ok' && 'bg-emerald-50 text-emerald-900',
        tone === 'bad' && 'bg-red-50 text-red-900'
      )}>
      {value}
    </code>
  );
}

function CaseCard({ c }: { c: KatCase }) {
  const ok = c.outputs.every((o) => o.ok);
  return (
    <div className="rounded-lg border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div>
          <p className="text-sm font-semibold text-slate-800">{c.title}</p>
          <p className="text-xs text-slate-500">{c.source}</p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
            ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
          )}>
          {ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
          {ok ? 'Mos keldi' : 'Mos kelmadi'}
        </span>
      </div>
      <div className="space-y-3 px-4 py-3">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Kirish qiymatlari</p>
          <dl className="grid gap-1.5 sm:grid-cols-[220px_1fr]">
            {c.inputs.map((f) => (
              <div key={f.label} className="contents">
                <dt className="pt-1 text-xs text-slate-600">{f.label}</dt>
                <dd>
                  <Hex value={f.value} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Chiqish qiymatlari</p>
          <div className="space-y-2">
            {c.outputs.map((o) => (
              <div key={o.label} className="grid gap-1.5 sm:grid-cols-[220px_1fr]">
                <div className="flex items-start gap-1.5 pt-1 text-xs text-slate-700">
                  {o.ok ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />
                  )}
                  {o.label}
                </div>
                <div className="space-y-1">
                  <div className="grid grid-cols-[72px_1fr] items-start gap-2">
                    <span className="pt-1 text-[11px] text-slate-500">Standartda</span>
                    <Hex value={o.expected} />
                  </div>
                  <div className="grid grid-cols-[72px_1fr] items-start gap-2">
                    <span className="pt-1 text-[11px] text-slate-500">Hisoblandi</span>
                    <Hex value={o.actual} tone={o.ok ? 'ok' : 'bad'} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ s }: { s: KatSection }) {
  const outs = s.cases.flatMap((c) => c.outputs);
  const passed = outs.filter((o) => o.ok).length;
  return (
    <div className="space-y-3 border-t border-slate-100 px-5 py-5 first:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          {s.standard} — {s.algorithm}
        </h3>
        <span className={cn('text-xs font-medium', passed === outs.length ? 'text-emerald-700' : 'text-red-700')}>
          {passed} / {outs.length} mos
        </span>
      </div>
      {s.note && <p className="text-xs leading-5 text-slate-600">{s.note}</p>}
      {s.params && (
        <details className="rounded-lg border border-slate-200 px-4 py-2">
          <summary className="cursor-pointer text-xs font-medium text-slate-700">Parametrlar</summary>
          <dl className="mt-2 grid gap-1.5 sm:grid-cols-[220px_1fr]">
            {s.params.map((f) => (
              <div key={f.label} className="contents">
                <dt className="pt-1 text-xs text-slate-600">{f.label}</dt>
                <dd>
                  <Hex value={f.value} />
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="space-y-3">
        {s.cases.map((c) => (
          <CaseCard key={c.source + c.title} c={c} />
        ))}
      </div>
    </div>
  );
}

const fetcher = (url: string) =>
  fetch(url, { credentials: 'include', cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error(`Server javobi: ${r.status}`);
    return r.json() as Promise<KatReport>;
  });

function StandardKat() {
  const { data: report, error: swrError, isValidating: loading, mutate } = useSWR('/api/superadmin/crypto-kat', fetcher, {
    revalidateOnFocus: false,
  });
  const error = swrError ? (swrError instanceof Error ? swrError.message : 'Yuklab bo‘lmadi') : null;
  const load = () => mutate();

  if (loading && !report) return <LoadingState fullScreen message="Nazorat misollari hisoblanmoqda..." />;

  const allOk = report ? report.passed === report.total : false;

  return (
    <SaSectionShell
      title="Kriptomodul nazorat misollari"
      description="O‘zMSt 270, 285, 286 standartlaridagi sinov qiymatlari va kriptomodul hozir hisoblagan natijalar"
      icon={FlaskConical}
      actions={
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60">
          <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          Qayta tekshirish
        </button>
      }>
      {error && <p className="px-5 py-4 text-sm text-red-700">{error}</p>}
      {report && (
        <>
          <div
            className={cn(
              'flex flex-wrap items-center gap-x-6 gap-y-1 border-b px-5 py-3 text-sm',
              allOk ? 'border-emerald-100 bg-emerald-50 text-emerald-900' : 'border-red-100 bg-red-50 text-red-900'
            )}>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {allOk ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
              {report.passed} / {report.total} qiymat standartga mos
            </span>
            <span className="text-xs">Hisoblash vaqti: {report.ms} ms</span>
            <span className="text-xs">Tekshirilgan: {new Date(report.generatedAt).toLocaleString('uz-UZ')}</span>
            <span className="text-xs">Tizim S-bloki: {report.systemSBox ? 'sozlangan' : 'sozlanmagan'} (bu yerda ishlatilmaydi)</span>
          </div>
          {report.sections.map((s) => (
            <Section key={s.standard + s.algorithm} s={s} />
          ))}
        </>
      )}
    </SaSectionShell>
  );
}

export default function SuperAdminCryptoKat() {
  const [tab, setTab] = useState<'standard' | 'manual'>('standard');
  const tabs = [
    { id: 'standard' as const, label: 'Standart nazorat misollari', Icon: FlaskConical },
    { id: 'manual' as const, label: 'Qo‘lda tekshirish', Icon: Keyboard },
  ];
  return (
    <div>
      <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6">
        <div role="tablist" className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                tab === id ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-50'
              )}>
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'standard' ? (
        <StandardKat />
      ) : (
        <SaSectionShell
          title="Kriptomodulni qo‘lda tekshirish"
          description="Qiymatlarni kiriting: kirish qiymatlari tekshiriladi, natija hisoblanadi va kutilgan qiymat bilan solishtiriladi"
          icon={Keyboard}>
          <CryptoManualCheck />
        </SaSectionShell>
      )}
    </div>
  );
}
