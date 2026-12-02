'use client';

import { toCanvas } from 'html-to-image';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import DocumentRenderer from '@/components/DocumentRenderer';
import {
  extractAttachmentIds,
  getPopulatedAttachments,
  toAttachmentDocument,
} from '@/lib/attachmentDocuments';
import { ensureSenderFromAuthor } from '@/lib/ensureDocumentParties';
import { dataUrlToBytes, imagesToPdf, type PdfPageImage } from '@/lib/pdf/imagesToPdf';
import type { DocumentType } from '@/types/document';

/** A4: balandlik / kenglik */
const A4_RATIO = 297 / 210;
/** ~200 dpi: chop etishga yetarli, fayl hajmi o'rtacha */
const PIXEL_RATIO = 2;

async function fetchDocument(id: string): Promise<DocumentType | null> {
  const res = await fetch(`/api/documents/${id}`, { credentials: 'include', cache: 'no-store' });
  if (!res.ok) return null;
  return (await res.json()) as DocumentType;
}

/** Hujjat va ilovalari — ekranda ko'rinadigan shaklda (document-open bilan bir xil) */
async function loadDocumentWithAttachments(documentId: string) {
  const raw = await fetchDocument(documentId);
  if (!raw) throw new Error('Hujjatni yuklab bo‘lmadi');
  const main = ensureSenderFromAuthor(raw as unknown as Record<string, unknown>) as unknown as DocumentType;
  const ids = extractAttachmentIds(main.attachmentText);
  let attachments = getPopulatedAttachments(main);
  if (ids.length && attachments.length !== ids.length) {
    const loaded = await Promise.all(
      ids.map(async (id) => toAttachmentDocument(await fetchDocument(id)))
    );
    attachments = loaded.filter((d): d is DocumentType => d !== null);
  }
  return { main, attachments };
}

// requestAnimationFrame emas: yashirin tabda to'xtab qoladi (foydalanuvchi boshqa tabga o'tsa ham PDF tayyorlansin)
const nextFrame = () => new Promise<void>((r) => setTimeout(r, 16));

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);

async function waitForRender(container: HTMLElement) {
  await nextFrame();
  await nextFrame();
  // Shrift va rasmlar (QR logotipi) tayyor bo'lishini kutamiz — lekin cheksiz emas
  const images = Array.from(container.querySelectorAll('img'));
  await withTimeout(
    Promise.all([
      document.fonts?.ready,
      ...images.map((img) => (img.complete ? null : img.decode().catch(() => null))),
    ]),
    3000
  );
  await new Promise((r) => setTimeout(r, 150));
}

/** Uzun sahifa (A4 dan baland) bir nechta A4 ga bo'linadi */
function sliceToPages(canvas: HTMLCanvasElement): PdfPageImage[] {
  const pageH = Math.round(canvas.width * A4_RATIO);
  const pages: PdfPageImage[] = [];
  // Kichik ortiqcha (chegara, yaxlitlash) alohida sahifa bo'lmasin
  const count = Math.max(1, Math.ceil((canvas.height - pageH * 0.02) / pageH));
  for (let i = 0; i < count; i++) {
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = pageH;
    const ctx = slice.getContext('2d');
    if (!ctx) throw new Error('Canvas mavjud emas');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, i * pageH, canvas.width, pageH, 0, 0, canvas.width, pageH);
    pages.push({
      jpeg: dataUrlToBytes(slice.toDataURL('image/jpeg', 0.92)),
      width: slice.width,
      height: slice.height,
    });
  }
  return pages;
}

/**
 * Hujjatni barcha rekvizitlari (sarlavha, grif, rezolyutsiya, imzolar va QR, ro'yxat raqami)
 * bilan PDF qiladi. Ilovalar keyingi sahifalarda.
 */
export async function buildDocumentPdf(documentId: string): Promise<Blob> {
  const { main, attachments } = await loadDocumentWithAttachments(documentId);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: '210mm',
    background: '#ffffff',
    pointerEvents: 'none',
  });
  document.body.appendChild(host);
  const root = createRoot(host);
  // Tab yashirin bo'lsa brauzer requestAnimationFrame ni to'xtatadi (html-to-image ham undan foydalanadi):
  // eksport davomida uni taymerga almashtiramiz, oxirida tiklaymiz
  const originalRaf = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb: FrameRequestCallback) =>
    document.hidden ? window.setTimeout(() => cb(performance.now()), 16) : originalRaf.call(window, cb);

  try {
    flushSync(() => {
      root.render(
        <div>
          {[main, ...attachments].map((doc, i) => (
            <div key={doc._id || i} data-pdf-doc>
              <DocumentRenderer document={doc} embedded />
            </div>
          ))}
        </div>
      );
    });
    await waitForRender(host);

    const pageNodes = Array.from(host.querySelectorAll<HTMLElement>('[data-pdf-doc]')).map(
      (wrap) => wrap.querySelector<HTMLElement>('div[class~="min-h-[297mm]"]') ?? wrap
    );

    const pages: PdfPageImage[] = [];
    for (const node of pageNodes) {
      const canvas = await toCanvas(node, {
        pixelRatio: PIXEL_RATIO,
        backgroundColor: '#ffffff',
        skipFonts: true,
        cacheBust: true,
        style: { boxShadow: 'none', margin: '0' },
      });
      pages.push(...sliceToPages(canvas));
    }

    return imagesToPdf(pages, main.title || 'Hujjat');
  } finally {
    window.requestAnimationFrame = originalRaf;
    root.unmount();
    host.remove();
  }
}

/** PDF ni yaratib, brauzerda fayl sifatida yuklab beradi */
export async function exportDocumentPdf(documentId: string, fileName: string): Promise<void> {
  const blob = await buildDocumentPdf(documentId);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
