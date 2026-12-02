import { type NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, isAuthError, type ApiAuthSession } from '@/lib/apiAuth';
import connectToDatabase, { prisma } from '@/lib/prisma';
import { findDocumentById, isValidDbId } from '@/lib/db/document';
import { logAdminAction } from '@/lib/auditLog';
import { canHandlePrintRequest } from '@/lib/printRequests';
import { createChallenge, hasSigningCertificate, SIGN_CERT_REQUIRED_MESSAGE } from '@/lib/eimzo/challenge';
import { isDeviceRequired } from '@/lib/eimzo/device';
import { computeDocumentHash, DocumentSignError, verifyDocumentSignRequest } from '@/lib/eimzo/documentSign';

export const runtime = 'nodejs';

const notFound = () => NextResponse.json({ message: 'So‘rov topilmadi' }, { status: 404 });

/** Tasdiqlangan so'rov, uni shu xodim ko'rib chiqa oladi */
async function loadApprovedRequest(id: string, auth: ApiAuthSession) {
  const req = isValidDbId(id) ? await prisma.printRequest.findUnique({ where: { id } }) : null;
  if (
    !req ||
    !canHandlePrintRequest(req, {
      userId: auth.userId,
      role: auth.role,
      province: auth.user.personal?.province,
    })
  ) {
    return { error: notFound() };
  }
  if (req.status !== 'approved') {
    return { error: NextResponse.json({ message: 'Avval so‘rovni tasdiqlang' }, { status: 409 }) };
  }
  return { req };
}

/**
 * Yuklashdan oldin: E-IMZO bilan tasdiqlash so'rovi (challenge).
 * Yuklovchi o'z kaliti parolini kiritib, shu hujjat xeshini imzolaydi.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await connectToDatabase();
    const auth = await requireApiAuth(request);
    if (isAuthError(auth)) return auth;
    const { id } = await params;
    const { req, error } = await loadApprovedRequest(id, auth);
    if (error) return error;

    if (!(await hasSigningCertificate(auth.userId))) {
      return NextResponse.json({ message: SIGN_CERT_REQUIRED_MESSAGE, code: 'EIMZO_CERT_REQUIRED' }, { status: 403 });
    }
    const document = await findDocumentById(req.documentId);
    const contentHash = await computeDocumentHash(req.documentId);
    if (!document || !contentHash) return NextResponse.json({ message: 'Hujjat topilmadi' }, { status: 404 });

    const challenge = await createChallenge(auth.userId, `print:${req.id}`);
    return NextResponse.json({
      required: true,
      purpose: 'print',
      documentId: req.documentId,
      title: document.title ?? '',
      contentHash,
      challengeId: challenge.id,
      nonce: challenge.nonce,
      expiresAt: challenge.expiresAt.toISOString(),
      deviceRequired: await isDeviceRequired(auth.userId),
    });
  } catch (error) {
    console.error('Chop etish challenge xatosi:', error);
    return NextResponse.json({ message: 'Server xatosi' }, { status: 500 });
  }
}

/** E-IMZO tasdig'ini tekshiradi; to'g'ri bo'lsa yuklash qayd etiladi va ruxsat beriladi */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await connectToDatabase();
    const auth = await requireApiAuth(request);
    if (isAuthError(auth)) return auth;
    const { id } = await params;
    const { req, error } = await loadApprovedRequest(id, auth);
    if (error) return error;

    const body = await request.json().catch(() => ({}));
    let verified;
    try {
      verified = await verifyDocumentSignRequest(request, auth.userId, req.documentId, body.eimzo, `print:${req.id}`);
    } catch (err) {
      if (err instanceof DocumentSignError) {
        return NextResponse.json({ message: err.message, code: err.code }, { status: err.status });
      }
      throw err;
    }

    const document = await findDocumentById(req.documentId);
    await prisma.printRequest.update({
      where: { id: req.id },
      data: { downloadCount: { increment: 1 }, lastDownloadAt: new Date() },
    });
    await logAdminAction(
      request,
      auth.userId,
      `Hujjat PDF ko'rinishida yuklandi (E-IMZO bilan tasdiqlangan): so'rov ${req.id}, hujjat ${req.documentId}, ` +
        `sertifikat ${verified.fingerprint256.slice(0, 16)}, kompyuter ${verified.device?.deviceId ?? '—'}`
    );

    const base = `hujjat-${document?.registrationIndex ?? req.documentId.slice(-6)}`;
    return NextResponse.json({ documentId: req.documentId, fileName: `${base}.pdf` });
  } catch (error) {
    console.error('Chop etish yuklash xatosi:', error);
    return NextResponse.json({ message: 'Server xatosi' }, { status: 500 });
  }
}
