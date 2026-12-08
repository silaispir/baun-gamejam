import "server-only";
import nodemailer from "nodemailer";
import { db } from "./db";

/**
 * Outbox deseni: e-posta önce DB'ye yazılır (iş kaydıyla aynı transaction içinde yazılabilir),
 * sonra ayrı süreçte gönderilir. SMTP hatası iş kaydını (ör. kabul) asla geri almaz;
 * başarısız gönderimler üstel bekleme ile yeniden denenir.
 */
export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function renderTemplate(body: string, vars: Record<string, string>) {
  return body.replace(/\{\{(\w+)\}\}/g, (_, k) => escapeHtml(vars[k] ?? ""));
}

export function layoutEmail(title: string, inner: string) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#0f0f1a;color:#e4e4e7;border-radius:16px">
  <div style="font-weight:700;font-size:13px;letter-spacing:.08em;color:#a78bfa">BAÜN GAME JAM</div>
  <h2 style="margin:8px 0 16px;color:#fff">${escapeHtml(title)}</h2>
  <div style="line-height:1.6;font-size:15px">${inner}</div>
  <p style="margin-top:24px;font-size:12px;color:#71717a">Bu e-posta Balıkesir Üniversitesi Game Jam Yönetim Platformu tarafından gönderilmiştir.</p></div>`;
}

type Tx = Pick<typeof db, "emailOutbox" | "emailTemplate">;

/** Şablon anahtarıyla kuyruğa ekler. Etkinliğe özel şablon yoksa genel şablon, o da yoksa varsayılan metin. */
export async function queueEmail(
  p: { to: string; template: string; eventId?: string | null; vars: Record<string, string>; fallbackSubject: string; fallbackBody: string },
  tx: Tx = db,
) {
  const tpl =
    (p.eventId ? await tx.emailTemplate.findFirst({ where: { eventId: p.eventId, key: p.template } }) : null) ??
    (await tx.emailTemplate.findFirst({ where: { eventId: null, key: p.template } }));
  const subject = renderTemplate(tpl?.subject ?? p.fallbackSubject, p.vars);
  const body = renderTemplate(tpl?.body ?? p.fallbackBody, p.vars).replace(/\n/g, "<br/>");
  return tx.emailOutbox.create({ data: { to: p.to, subject, html: layoutEmail(subject, body), template: p.template } });
}

let transporter: nodemailer.Transporter | null = null;
function getTransport() {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else {
    // Geliştirme: gerçek gönderim yok, JSON olarak "gönderilir" (outbox panelinden içerik görülebilir)
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

/** Bekleyen e-postaları gönderir. Cron / yönetim paneli / arka plan tetikleyicisi çağırır. */
export async function processOutbox(limit = 20) {
  const now = new Date();
  const batch = await db.emailOutbox.findMany({ where: { status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 5 }, nextTryAt: { lte: now } }, take: limit, orderBy: { createdAt: "asc" } });
  let sent = 0, failed = 0;
  for (const m of batch) {
    // Basit kilit: aynı mesajın iki işçi tarafından gönderilmesini engelle
    const lock = await db.emailOutbox.updateMany({ where: { id: m.id, attempts: m.attempts }, data: { attempts: { increment: 1 } } });
    if (lock.count !== 1) continue;
    try {
      if (process.env.MAIL_SIMULATE_FAILURE === "1") throw new Error("Simulated SMTP failure");
      await getTransport().sendMail({ from: process.env.MAIL_FROM ?? "noreply@example.com", to: m.to, subject: m.subject, html: m.html });
      await db.emailOutbox.update({ where: { id: m.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
      sent++;
    } catch (e) {
      const backoffMin = Math.pow(2, m.attempts + 1);
      await db.emailOutbox.update({ where: { id: m.id }, data: { status: "FAILED", lastError: e instanceof Error ? e.message.slice(0, 300) : "error", nextTryAt: new Date(Date.now() + backoffMin * 6e4) } });
      failed++;
    }
  }
  return { sent, failed };
}

/** İstek yanıtını bekletmeden arka planda gönderim tetikler (uzun işlem isteği engellemez). */
export function kickOutbox() {
  setTimeout(() => { processOutbox().catch(() => {}); }, 0);
}
