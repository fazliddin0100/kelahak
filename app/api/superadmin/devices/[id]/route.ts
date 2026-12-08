import { isIP } from 'node:net';
import { logAdminAction } from '@/lib/auditLog';
import { normalizeMac } from '@/lib/eimzo/mac';
import connectToDatabase, { prisma } from '@/lib/prisma';
import { requireSuperAdmin } from '@/lib/superadminAuth';
import { NextRequest, NextResponse } from 'next/server';

/**
 * E-IMZO kompyuterining MAC va IP manzilini qo'lda o'zgartirish (tarmoq kartasi almashganda).
 * Qurilma kaliti, disk va fleshka tekshiruvi o'zgarmaydi — boshqa kompyuter bo'lsa, «Bekor qilish» kerak.
 * Body: { primaryMac, ip, reason }. IP faqat ma'lumot uchun (imzoda tekshirilmaydi).
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireSuperAdmin(request);
  if (check instanceof NextResponse) return check;
  const { id } = await params;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ message: 'So‘rov noto‘g‘ri' }, { status: 400 });

    const primaryMac = normalizeMac(body.primaryMac);
    if (!primaryMac) {
      return NextResponse.json(
        { message: 'MAC manzil noto‘g‘ri. Namuna: AC-72-89-00-D1-42 (ipconfig /all → «Физический адрес»)' },
        { status: 400 }
      );
    }
    const ip = typeof body.ip === 'string' ? body.ip.trim() : '';
    if (ip && (ip.length > 45 || !isIP(ip))) {
      return NextResponse.json({ message: 'IP manzil noto‘g‘ri. Namuna: 192.168.100.25' }, { status: 400 });
    }
    const reason =
      typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 200) : 'Tarmoq kartasi almashtirildi';

    await connectToDatabase();
    const device = await prisma.userEimzoDevice.findUnique({
      where: { id },
      select: {
        status: true,
        hostname: true,
        primaryMac: true,
        macs: true,
        lastIp: true,
        user: { select: { auth: { select: { login: true } } } },
      },
    });
    if (!device) return NextResponse.json({ message: 'Kompyuter topilmadi' }, { status: 404 });
    if (device.status !== 'active') {
      return NextResponse.json({ message: 'Bekor qilingan kompyuterni o‘zgartirib bo‘lmaydi' }, { status: 409 });
    }
    if (device.primaryMac === primaryMac && device.lastIp === ip) {
      return NextResponse.json({ message: 'O‘zgarish yo‘q' }, { status: 400 });
    }

    // Yangi MAC kartalar ro'yxatiga ham qo'shiladi (alifbo tartibida, takrorsiz)
    const macs = [...new Set([...device.macs.split(',').filter(Boolean), primaryMac])].sort().join(',');
    await prisma.userEimzoDevice.update({
      where: { id },
      data: {
        primaryMac,
        macs,
        lastIp: ip,
        ...(device.primaryMac !== primaryMac ? { rejectedMacs: '' } : {}),
      },
    });

    const login = device.user.auth?.login ?? '';
    const changes = [
      device.primaryMac !== primaryMac ? `MAC ${device.primaryMac} → ${primaryMac}` : '',
      device.lastIp !== ip ? `IP ${device.lastIp || '-'} → ${ip || '-'}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    await logAdminAction(
      request,
      check.userId,
      `E-IMZO kompyuteri o'zgartirildi: ${login}; ${device.hostname || '-'}; ${changes}; sabab: ${reason}`
    );
    return NextResponse.json({ message: `«${login}» kompyuteri yangilandi: ${changes}` });
  } catch (e) {
    console.error('E-IMZO kompyuterini o‘zgartirishda xato:', e);
    return NextResponse.json({ message: 'Server xatosi' }, { status: 500 });
  }
}
