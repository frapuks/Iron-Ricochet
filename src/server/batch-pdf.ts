import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";

const MM = 72 / 25.4;
const PAGE_W = 210 * MM;
const PAGE_H = 297 * MM;
const CELL = 45 * MM;
const COLS = 4;
const ROWS = 6;
const PER_PAGE = COLS * ROWS;
const GRID_X = (PAGE_W - COLS * CELL) / 2;
const GRID_BOTTOM = 10 * MM; // header lives in the larger top margin
const QR_SIZE = 33 * MM;

export type LayoutCell = { page: number; x: number; y: number; code: string };

/** Cell positions (PDF points, origin bottom-left, y = bottom of the cell), row by row from the top. */
export function layoutBatch(codes: string[]): LayoutCell[] {
  return codes.map((code, i) => {
    const page = Math.floor(i / PER_PAGE);
    const slot = i % PER_PAGE;
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    return {
      page,
      x: GRID_X + col * CELL,
      y: GRID_BOTTOM + (ROWS - 1 - row) * CELL,
      code,
    };
  });
}

/** The QR matrix drawn on the PDF (also used by tests). */
export function qrModules(url: string): { size: number; isDark(row: number, col: number): boolean } {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  return {
    size: qr.modules.size,
    isDark: (row, col) => qr.modules.get(row, col) === 1,
  };
}

export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "lot";
}

/** Replaces characters the standard (WinAnsi) font cannot encode. */
function encodable(text: string, font: PDFFont): string {
  const supported = new Set(font.getCharacterSet());
  return Array.from(text, (ch) => (supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");
}

export async function renderBatchPdf(
  batch: { name: string },
  codes: string[],
  appUrl: string,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const cells = layoutBatch(codes);
  const pageCount = Math.max(1, Math.ceil(codes.length / PER_PAGE));
  const host = encodable(new URL(appUrl).host, regular);
  const title = encodable(batch.name, bold);
  const cut = rgb(0.8, 0.8, 0.8);

  for (let p = 0; p < pageCount; p++) {
    const page = pdf.addPage([PAGE_W, PAGE_H]);
    page.drawText(title, { x: GRID_X, y: PAGE_H - 11 * MM, size: 10, font: bold, maxWidth: 140 * MM });
    const label = `page ${p + 1} / ${pageCount}`;
    page.drawText(label, {
      x: PAGE_W - GRID_X - regular.widthOfTextAtSize(label, 9),
      y: PAGE_H - 11 * MM,
      size: 9,
      font: regular,
    });

    for (const cell of cells.filter((c) => c.page === p)) {
      page.drawRectangle({
        x: cell.x,
        y: cell.y,
        width: CELL,
        height: CELL,
        borderColor: cut,
        borderWidth: 0.5,
      });
      const qr = qrModules(`${appUrl}/j/${cell.code}?scan=1`);
      const step = QR_SIZE / qr.size;
      const qrX = cell.x + (CELL - QR_SIZE) / 2;
      const qrTop = cell.y + CELL - 4 * MM;
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (!qr.isDark(r, c)) continue;
          page.drawRectangle({
            x: qrX + c * step,
            y: qrTop - (r + 1) * step,
            width: step,
            height: step,
            color: rgb(0, 0, 0),
          });
        }
      }
      const codeW = bold.widthOfTextAtSize(cell.code, 9);
      page.drawText(cell.code, { x: cell.x + (CELL - codeW) / 2, y: cell.y + 5 * MM, size: 9, font: bold });
      const hostW = regular.widthOfTextAtSize(host, 6.5);
      page.drawText(host, { x: cell.x + (CELL - hostW) / 2, y: cell.y + 2 * MM, size: 6.5, font: regular });
    }
  }
  return pdf.save();
}
