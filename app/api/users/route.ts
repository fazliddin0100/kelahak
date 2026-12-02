// app/api/users/route.ts
import { createShahobchaUser, parseNewUser } from '@/lib/adminCreateUser';
import { logAdminAction } from '@/lib/auditLog';
import connectToDatabase, { prisma } from '@/lib/prisma';
import { findUsersForAdmin } from '@/lib/adminScope';
import {
  findUserById,
  serializeJobForAdminList,
  serializePersonal,
} from '@/lib/db/user';
import { requireAdminOperator } from '@/lib/userAccess';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const adminCheck = await requireAdminOperator(request);
    if (adminCheck instanceof NextResponse) return adminCheck;

    const admin = await findUserById(adminCheck.userId);
    if (!admin) {
      return NextResponse.json(
        { error: 'Foydalanuvchi topilmadi' },
        { status: 404 }
      );
    }

    if (!admin.personal) {
      return NextResponse.json(
        { error: 'Personal topilmadi' },
        { status: 404 }
      );
    }

    const users = await findUsersForAdmin(admin);

    const result = users.map((u) => ({
      userId: u.id,
      login: u.auth?.login ?? '',
      personal: u.personal ? serializePersonal(u.personal) : null,
      job:
        u.job ?
          {
            ...serializeJobForAdminList(u.job),
            permissions: u.job.role?.permissions ?? [],
            shahobcha: u.job.shahobcha?.name ?? '',
          }
        : null,
    }));

    // Xodim qo'shish oynasi uchun: admin viloyati (hududlar ro'yxati) va shahobchasi
    const myShahobcha =
      admin.job?.shahobchaId ?
        await prisma.shahobcha.findUnique({ where: { id: admin.job.shahobchaId }, select: { name: true, province: true } })
      : null;
    return NextResponse.json(
      {
        users: result,
        me: { province: myShahobcha?.province ?? admin.personal.province, shahobcha: myShahobcha?.name ?? '' },
      },
      { status: 200 }
    );
  } catch (err) {
    console.log(err);
    return NextResponse.json(
      { error: 'Serverda xatolik yuz berdi!' },
      { status: 500 }
    );
  }
}

/**
 * Shahobcha admini: o'z shahobchasi uchun yangi xodim qo'shish (ochiq ro'yxatdan o'tish o'rniga).
 * Viloyat va shahobcha adminnikidan olinadi; xodim darhol tizimga kira oladi.
 */
export async function POST(request: NextRequest) {
  try {
    const adminCheck = await requireAdminOperator(request);
    if (adminCheck instanceof NextResponse) return adminCheck;
    await connectToDatabase();
    const admin = await findUserById(adminCheck.userId);
    const shahobchaId = admin?.job?.shahobchaId;
    const shahobcha =
      shahobchaId ? await prisma.shahobcha.findUnique({ where: { id: shahobchaId }, select: { id: true, name: true, province: true } }) : null;
    if (!admin || !shahobcha) {
      return NextResponse.json(
        { message: 'Siz shahobchaga biriktirilmagansiz — xodim qo‘shish faqat shahobcha admini uchun.' },
        { status: 403 }
      );
    }

    const parsed = parseNewUser(await request.json().catch(() => null), shahobcha.province);
    if ('error' in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });

    const created = await createShahobchaUser({ input: parsed.value, province: shahobcha.province, shahobcha });
    if ('error' in created) return NextResponse.json({ message: created.error }, { status: created.status });

    const v = parsed.value;
    await logAdminAction(
      request,
      adminCheck.userId,
      `Shahobcha admini xodim qo'shdi: ${v.login} (${v.fName} ${v.name} ${v.sName}; ${shahobcha.name}; ${v.district}; ${v.position})`
    );
    return NextResponse.json(
      { message: `«${v.fName} ${v.name}» qo‘shildi. U «${v.login}» logini bilan tizimga kira oladi.`, userId: created.userId },
      { status: 201 }
    );
  } catch (err) {
    console.error('Xodim qo‘shishda xato:', err);
    return NextResponse.json({ message: 'Serverda xatolik yuz berdi' }, { status: 500 });
  }
}
