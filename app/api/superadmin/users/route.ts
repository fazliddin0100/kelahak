import connectToDatabase, { prisma } from '@/lib/prisma';
import { requireSuperAdmin } from '@/lib/superadminAuth';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const check = await requireSuperAdmin(request);
  if (check instanceof NextResponse) return check;

  try {
    await connectToDatabase();

    const users = await prisma.user.findMany({
      include: {
        personal: true,
        job: { include: { role: true, shahobcha: { select: { id: true, name: true, province: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    // Userlari bo'lmagan shahobchalar ham tugma bo'lib ko'rinishi uchun
    const shahobchalar = await prisma.shahobcha.findMany({
      select: { id: true, name: true, province: true },
      orderBy: [{ province: 'asc' }, { name: 'asc' }],
    });

    const result = users.map((u) => {
      const jobRaw = u.job;

      return {
        userId: u.id,
        personal: u.personal ?
          { ...u.personal, _id: u.personal.id }
        : null,
        job: jobRaw ?
          {
            position: jobRaw.position ?? '',
            organ: jobRaw.organ ?? '',
            department: jobRaw.department ?? '',
            militaryRank: jobRaw.militaryRank ?? '',
            isUserTrue: Boolean(jobRaw.isUserTrue),
            roleName: jobRaw.role?.role ?? 'user',
            shahobchaId: jobRaw.shahobchaId ?? null,
            shahobchaName: jobRaw.shahobcha?.name ?? '',
          }
        : null,
        createdAt: u.createdAt,
      };
    });

    return NextResponse.json({ users: result, shahobchalar });
  } catch {
    return NextResponse.json({ message: 'Server xatosi' }, { status: 500 });
  }
}
