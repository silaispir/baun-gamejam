import "server-only";
import QRCode from "qrcode";
import { rgb } from "pdf-lib";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { hexToRgb, newPdf } from "./pdf-util";

export async function buildCertificatePdf(c: {
  code: string; type: string; title: string; issuedAt: Date; userName: string; eventName: string; eventYear: number;
  theme: { primaryColor: string; accentColor: string; bgColor: string } | null;
}) {
  const { pdf, font, fontBold } = await newPdf();
  const W = 841.89, H = 595.28;
  const page = pdf.addPage([W, H]);
  const primary = hexToRgb(c.theme?.primaryColor);
  const accent = hexToRgb(c.theme?.accentColor, "#f59e0b");
  const dark = hexToRgb(c.theme?.bgColor, "#0b0b14");
  const ink = rgb(0.11, 0.11, 0.16);
  const muted = rgb(0.4, 0.4, 0.46);

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: primary, borderWidth: 6 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: accent, borderWidth: 1.5 });
  page.drawRectangle({ x: 18, y: H - 90, width: W - 36, height: 72, color: dark });
  page.drawRectangle({ x: 18, y: H - 94, width: W - 36, height: 4, color: accent });

  const center = (text: string, y: number, size: number, f = font, color = ink, maxW = W - 140) => {
    let s = size;
    while (f.widthOfTextAtSize(text, s) > maxW && s > 8) s -= 1;
    page.drawText(text, { x: (W - f.widthOfTextAtSize(text, s)) / 2, y, size: s, font: f, color });
  };

  center("BALIKESİR ÜNİVERSİTESİ", H - 55, 20, fontBold, rgb(1, 1, 1));
  center(`${c.eventName} • ${c.eventYear}`, H - 77, 11, font, rgb(0.85, 0.85, 0.9));
  center((CERT_TYPE_LABEL[c.type] ?? "Belge").toLocaleUpperCase("tr-TR"), H - 160, 30, fontBold, primary);
  center("Bu belge,", H - 205, 13, font, muted);
  center(c.userName, H - 255, 34, fontBold, ink, W - 160);
  const line = (W - 300) / 2;
  page.drawLine({ start: { x: line, y: H - 268 }, end: { x: W - line, y: H - 268 }, thickness: 1, color: accent });

  const body = c.type === "AWARD"
    ? `${c.eventName} etkinliğinde "${c.title}" ödülüne layık görüldüğünü belgelemek üzere düzenlenmiştir.`
    : c.type === "PARTICIPANT"
      ? `${c.eventName} etkinliğine başarıyla katıldığını belgelemek üzere düzenlenmiştir.`
      : `${c.eventName} etkinliğindeki değerli katkılarından dolayı teşekkür amacıyla düzenlenmiştir.`;
  center(body, H - 305, 13, font, ink, W - 170);

  const y0 = 85;
  page.drawText("Düzenlenme tarihi", { x: 70, y: y0 + 34, size: 9, font, color: muted });
  page.drawText(fmtDate(c.issuedAt), { x: 70, y: y0 + 16, size: 13, font: fontBold, color: ink });
  page.drawText("Belge kodu", { x: 70, y: y0 - 12, size: 9, font, color: muted });
  page.drawText(c.code, { x: 70, y: y0 - 28, size: 12, font: fontBold, color: ink });

  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const url = `${base}/dogrula/${c.code}`;
  const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: "M" });
  const qr = await pdf.embedPng(Buffer.from(dataUrl.split(",")[1]!, "base64"));
  const qs = 92;
  page.drawImage(qr, { x: W - 70 - qs, y: 52, width: qs, height: qs });
  const cap = "Doğrulamak için QR kodu okutun";
  page.drawText(cap, { x: W - 70 - qs / 2 - font.widthOfTextAtSize(cap, 8) / 2, y: 40, size: 8, font, color: muted });
  center(url, 52, 8, font, muted, 360);

  pdf.setTitle(`${CERT_TYPE_LABEL[c.type] ?? "Belge"} - ${c.code}`);
  pdf.setProducer("BAÜN Game Jam Platformu");
  return pdf.save();
}
