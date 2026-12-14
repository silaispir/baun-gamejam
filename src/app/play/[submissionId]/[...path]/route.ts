import { readFile } from "node:fs/promises";
import { db } from "@/lib/db";
import { GAME_CSP, MIME_BY_EXT, resolveGameFile, isValidSubmissionId } from "@/lib/game-sandbox";
import { effectiveFinalVersion } from "@/server/game-utils";
import { limitOr429 } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request";

/**
 * Çıkarılmış HTML5 oyun dosyalarını servis eder. ANONİMDİR: çerez okumaz/yazmaz.
 * Yalnızca yayınlanmış oyunların veya jüriye kesinleşmiş sürümlerin dosyaları sunulur.
 * Dosyalar sunucuda asla çalıştırılmaz; sıkı CSP + sandbox başlıkları ile statik bayt olarak döner.
 */
export const dynamic = "force-dynamic";

const baseHeaders = {
  "Content-Security-Policy": GAME_CSP,
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "Access-Control-Allow-Origin": "*", // opak origin'li (sandbox) iframe'in kendi varlıklarını fetch edebilmesi için
  "Referrer-Policy": "no-referrer",
};
const fail = (status: number, msg: string) => new Response(msg, { status, headers: { ...baseHeaders, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(_req: Request, { params }: { params: Promise<{ submissionId: string; path: string[] }> }) {
  // Bir oyun paketi en çok 500 dosya içerir; sınır normal oynanışı etkilemez, toplu taramayı keser.
  const limited = await limitOr429(`play:${await clientIp()}`, 3000, 300, baseHeaders);
  if (limited) return limited;
  const { submissionId, path: segs } = await params;
  if (!isValidSubmissionId(submissionId)) return fail(404, "Bulunamadı");
  const target = resolveGameFile(submissionId, segs ?? []);
  if (!target) return fail(404, "Bulunamadı");

  const sub = await db.gameSubmission.findUnique({
    where: { id: submissionId },
    include: { game: { include: { event: true, submissions: { select: { version: true } } } } },
  });
  if (!sub || !sub.html5Dir || sub.html5Dir !== submissionId) return fail(404, "Bulunamadı");
  const g = sub.game;
  const isFinal = effectiveFinalVersion(g, g.submissions, g.event) === sub.version;
  if (!g.published && !isFinal) return fail(404, "Bulunamadı");
  if (g.event.status === "DRAFT" && !isFinal) return fail(404, "Bulunamadı");

  let buf: Buffer;
  try { buf = await readFile(target.abs); } catch { return fail(404, "Bulunamadı"); }
  return new Response(new Uint8Array(buf), {
    headers: {
      ...baseHeaders,
      "Content-Type": MIME_BY_EXT[target.ext] ?? "application/octet-stream",
      "Content-Length": String(buf.length),
      "Cache-Control": g.published ? "public, max-age=300" : "private, no-store",
    },
  });
}
