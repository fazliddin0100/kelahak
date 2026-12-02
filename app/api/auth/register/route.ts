import { NextResponse } from 'next/server';

/**
 * Ochiq ro'yxatdan o'tish yopilgan. Xodimlarni shahobcha admini qo'shadi: POST /api/users
 * (lib/adminCreateUser.ts) — xodim avtomatik ravishda admin shahobchasiga biriktiriladi.
 */
export function POST() {
  return NextResponse.json(
    {
      message: 'Ro‘yxatdan o‘tish yopilgan. Tizimga qo‘shilish uchun shahobchangiz adminiga murojaat qiling.',
      code: 'REGISTRATION_CLOSED',
    },
    { status: 410 }
  );
}
