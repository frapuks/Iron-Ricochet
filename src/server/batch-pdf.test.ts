import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { generateTokenCode } from "@/lib/token-code";
import { cellLayout, layoutBatch, qrModules, renderBatchPdf, slugify } from "./batch-pdf";

const MM = 72 / 25.4;
const A4 = { w: 210 * MM, h: 297 * MM };
const CELL = 45 * MM;

function codes(n: number): string[] {
  const set = new Set<string>();
  while (set.size < n) set.add(generateTokenCode());
  return [...set];
}

describe("layoutBatch", () => {
  const cells = layoutBatch(codes(25));
  it("uses 24 cells on the first page and spills to a second", () => {
    expect(cells.filter((c) => c.page === 0)).toHaveLength(24);
    expect(cells.filter((c) => c.page === 1)).toHaveLength(1);
  });
  it("keeps every cell inside the printable area with a 10 mm margin", () => {
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(10 * MM - 1e-6);
      expect(c.y).toBeGreaterThanOrEqual(10 * MM - 1e-6);
      expect(c.x + CELL).toBeLessThanOrEqual(A4.w - 10 * MM + 1e-6);
      expect(c.y + CELL).toBeLessThanOrEqual(A4.h - 10 * MM + 1e-6);
    }
  });
  it("never overlaps", () => {
    for (const a of cells)
      for (const b of cells) {
        if (a === b || a.page !== b.page) continue;
        const overlap =
          a.x < b.x + CELL - 1e-6 && b.x < a.x + CELL - 1e-6 &&
          a.y < b.y + CELL - 1e-6 && b.y < a.y + CELL - 1e-6;
        expect(overlap).toBe(false);
      }
  });
});

describe("cellLayout", () => {
  const l = cellLayout();
  it("leaves a 4-module quiet zone above a version-4 QR code", () => {
    expect(l.topClearance / MM).toBeGreaterThanOrEqual((4 * 30) / 33 - 1e-6);
  });
  it("keeps at least 2.5 mm between the QR and the code text", () => {
    expect(l.gapQrToCode / MM).toBeGreaterThanOrEqual(2.5);
  });
  it("keeps the QR and the texts inside the 45 mm cell, host below the code", () => {
    expect(l.qrSize / MM).toBe(30);
    expect(l.qrTop).toBeLessThanOrEqual(CELL);
    expect(l.hostBaseline / MM).toBeGreaterThan(0.8);
    expect(l.hostTop).toBeLessThan(l.codeBaseline);
    expect(l.qrBottom).toBeGreaterThan(l.codeCapTop);
  });
});

describe("renderBatchPdf", () => {
  it("makes 2 pages for 25 codes and 1 for 24", async () => {
    const two = await PDFDocument.load(await renderBatchPdf({ name: "Lot" }, codes(25), "https://r.example"));
    expect(two.getPageCount()).toBe(2);
    const one = await PDFDocument.load(await renderBatchPdf({ name: "Lot" }, codes(24), "https://r.example"));
    expect(one.getPageCount()).toBe(1);
  });
  it("does not crash on characters outside WinAnsi", async () => {
    const bytes = await renderBatchPdf({ name: "Fête 🎉 日本 é" }, codes(3), "https://r.example");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

describe("qrModules", () => {
  it("produces a matrix that jsQR decodes back to the URL", () => {
    const url = "https://r.example/j/4F7K-2QXM-H8TB?scan=1";
    const qr = qrModules(url);
    const scale = 4;
    const quiet = 4;
    const side = (qr.size + quiet * 2) * scale;
    const data = new Uint8ClampedArray(side * side * 4).fill(255);
    for (let r = 0; r < qr.size; r++)
      for (let c = 0; c < qr.size; c++) {
        if (!qr.isDark(r, c)) continue;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i = (((r + quiet) * scale + dy) * side + (c + quiet) * scale + dx) * 4;
            data[i] = data[i + 1] = data[i + 2] = 0;
          }
      }
    expect(jsQR(data, side, side)?.data).toBe(url);
  });
});

describe("slugify", () => {
  it("normalizes names", () => {
    expect(slugify("Fête d'été #1")).toBe("fete-d-ete-1");
    expect(slugify("🎉")).toBe("lot");
  });
});
