import { logAdminAction, loginOf } from '@/lib/auditLog';
import { isValidDbId } from '@/lib/dbId';
import connectToDatabase, { prisma } from '@/lib/prisma';
import { requireSuperAdmin } from '@/lib/superadminAuth';
import { NextRequest, NextResponse } from 'next/server';

/** Userning tizimdagi ish izlari — bular bo'lsa user o'chirilmaydi (tarix buzilmasin) */
async function workHistory(userId: string) {
  const [documents, signatures, forwarded, nomeklatura, files] = await Promise.all([
    prisma.document.count({ where: { ownerId: userId } }),
    prisma.documentSignature.count({ where: { userId } }),
    prisma.document.count({ where: { forwardedById: userId } }),
    prisma.nomeklatura.count({ where: { OR: [{ ownerId: userId }, { creatorId: userId }] } }),
    prisma.file.count({ where: { userUploadId: userId } }),
  ]);
  return { documents, signatures, forwarded, nomeklatura, files };
}

/**
 * Userni butunlay o'chirish (SuperAdmin). Faqat ish tarixi yo'q userlar: hujjat, E-IMZO imzosi,
 * yo'naltirish, ish jildi yoki fayli bo'lsa — o'chirilmaydi, o'rniga ruxsatini bekor qilish kerak
 * (aks holda boshqalarning hujjatlaridagi imzo tarixi yo'qoladi).
 * Birga o'chadi: shaxsiy ma'lumot, login, lavozim, sessiyalar, sertifikatlar, E-IMZO kompyuterlari.
 */
export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const check = await requireSuperAdmin(request);
  if (check instanceof NextResponse) return check;
  try {
    const { id } = await context.params;
    if (!isValidDbId(id)) return NextResponse.json({ message: "Noto'g'ri ID" }, { status: 400 });
    if (id === check.userId) {
      return NextResponse.json({ message: 'O‘zingizni o‘chira olmaysiz' }, { status: 400 });
    }

    await connectToDatabase();
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        auth: { select: { login: true } },
        personal: { select: { fName: true, name: true, sName: true } },
        job: { select: { role: { select: { role: true } }, shahobcha: { select: { name: true } } } },
      },
    });
    if (!user) return NextResponse.json({ message: 'Foydalanuvchi topilmadi' }, { status: 404 });
    if (user.job?.role?.role === 'superAdmin') {
      return NextResponse.json({ message: 'SuperAdmin ni o‘chirib bo‘lmaydi' }, { status: 403 });
    }

    const h = await workHistory(id);
    const parts = [
      h.documents && `${h.documents} ta hujjat`,
      h.signatures && `${h.signatures} ta E-IMZO imzosi`,
      h.forwarded && `${h.forwarded} ta yo‘naltirish`,
      h.nomeklatura && `${h.nomeklatura} ta ish jildi`,
      h.files && `${h.files} ta fayl`,
    ].filter(Boolean);
    if (parts.length > 0) {
      return NextResponse.json(
        {
          message:
            `Bu userning tizimda ish tarixi bor (${parts.join(', ')}). Tarix buzilmasligi uchun uni o‘chirib bo‘lmaydi — ` +
            'o‘rniga «Bekor» tugmasi bilan ruxsatini bekor qiling.',
          code: 'HAS_HISTORY',
          history: h,
        },
        { status: 409 }
      );
    }

    const fullName = [user.personal?.fName, user.personal?.name, user.personal?.sName].filter(Boolean).join(' ');
    const login = user.auth?.login ?? (await loginOf(id));
    await prisma.user.delete({ where: { id } });
    await logAdminAction(
      request,
      check.userId,
      `SuperAdmin userni o'chirdi: ${login} (${fullName || '-'}; ${user.job?.shahobcha?.name ?? 'shahobchasiz'})`
    );
    return NextResponse.json({ message: `«${fullName || login}» o‘chirildi` });
  } catch (e) {
    console.error('Userni o‘chirishda xato:', e);
    return NextResponse.json({ message: 'Server xatosi' }, { status: 500 });
  }
}
