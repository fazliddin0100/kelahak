/**
 * Minimal PDF yozuvchi: har bir sahifa — bitta JPEG rasm (A4, 210×297 mm).
 * Tashqi kutubxonasiz; brauzerda ishlaydi.
 */

const A4_W = 595.28; // pt
const A4_H = 841.89; // pt

export type PdfPageImage = {
  /** JPEG baytlari */
  jpeg: Uint8Array;
  width: number;
  height: number;
};

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function pdfString(value: string): string {
  // Faqat ASCII metadata; boshqa belgilar olib tashlanadi
  return `(${value.replace(/[^\x20-\x7e]/g, '').replace(/([\\()])/g, '\\$1')})`;
}

export function imagesToPdf(pages: PdfPageImage[], title = 'Mezon hujjat'): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? enc.encode(part) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, body: () => void) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
    body();
    push('\nendobj\n');
  };

  // 1 — katalog, 2 — sahifalar, 3 — ma'lumot; har sahifaga 3 obyekt (sahifa, mazmun, rasm)
  const pageIds = pages.map((_, i) => 4 + i * 3);
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  object(2, () => push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`));
  object(3, () => push(`<< /Title ${pdfString(title)} /Producer (Mezon) >>`));

  pages.forEach((page, i) => {
    const pageId = pageIds[i];
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    // Rasm A4 kengligiga moslanadi, yuqoridan joylashadi
    const drawH = Math.min(A4_H, (page.height / page.width) * A4_W);
    const content = `q ${A4_W.toFixed(2)} 0 0 ${drawH.toFixed(2)} 0 ${(A4_H - drawH).toFixed(2)} cm /Im0 Do Q`;
    object(pageId, () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] ` +
          `/Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`
      )
    );
    object(contentId, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    object(imageId, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`
      );
      push(page.jpeg);
      push('\nendstream');
    });
  });

  const lastId = 3 + pages.length * 3;
  const xref = size;
  push(`xref\n0 ${lastId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= lastId; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${lastId + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
