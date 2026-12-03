import { runManualCheck } from '@/lib/crypto/uz/katManual';
import { requireSuperAdmin } from '@/lib/superadminAuth';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const MAX_BODY = 256 * 1024;

function strings(x: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (x && typeof x === 'object' && !Array.isArray(x)) {
    for (const [k, v] of Object.entries(x)) if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/** Kriptomodulni qo'lda tekshirish: kiritilgan qiymatlar -> natija va kutilgan qiymat bilan solishtirish. Qiymatlar saqlanmaydi va jurnalga yozilmaydi. */
export async function POST(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const text = await request.text();
  if (text.length > MAX_BODY) return NextResponse.json({ error: 'So‘rov hajmi juda katta' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Noto‘g‘ri JSON' }, { status: 400 });
  }
  const b = (body ?? {}) as { op?: unknown; values?: unknown; expected?: unknown };
  if (typeof b.op !== 'string') return NextResponse.json({ error: 'Amal tanlanmagan' }, { status: 400 });
  try {
    const result = runManualCheck(b.op, strings(b.values), strings(b.expected));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Xato' }, { status: 400 });
  }
}
