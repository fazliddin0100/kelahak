import { buildKatReport } from '@/lib/crypto/uz/katReport';
import { requireSuperAdmin } from '@/lib/superadminAuth';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Kriptomodul nazorat misollari: standart qiymatlari va hozir hisoblangan natijalar. */
export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(buildKatReport(), { headers: { 'Cache-Control': 'no-store' } });
}
