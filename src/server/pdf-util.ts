import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export function hexToRgb(hex: string | null | undefined, fallback = "#7c3aed") {
  const h = /^#[0-9a-fA-F]{6}$/.test(hex ?? "") ? hex! : fallback;
  return rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
}

/** Türkçe karakter destekli DejaVu fontlarıyla yeni PDF. */
export async function newPdf() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "assets", "fonts");
  const [reg, bold] = await Promise.all([readFile(path.join(dir, "DejaVuSans.ttf")), readFile(path.join(dir, "DejaVuSans-Bold.ttf"))]);
  const font = await pdf.embedFont(reg, { subset: true });
  const fontBold = await pdf.embedFont(bold, { subset: true });
  return { pdf, font, fontBold };
}
