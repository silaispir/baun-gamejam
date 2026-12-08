/** Kullanıcıya gösterilebilir iş kuralı hatası. Diğer tüm hatalar genel mesajla maskelenir. */
export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "AppError";
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Bu işlem için yetkiniz yok.") {
    super(message, 403);
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Kayıt bulunamadı.") {
    super(message, 404);
  }
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Server action sarmalayıcı: merkezi hata yönetimi. Beklenmeyen hatalar loglanır, istemciye ayrıntı sızdırılmaz. */
export async function safeAction<T>(fn: () => Promise<ActionResult<T> | void>): Promise<ActionResult<T>> {
  try {
    const r = await fn();
    return r ?? { ok: true };
  } catch (e: unknown) {
    // Next.js redirect/notFound hatalarını yeniden fırlat
    if (e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_")) throw e;
    if (e instanceof AppError) return { ok: false, error: e.message };
    if (e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002") {
      return { ok: false, error: "Bu kayıt zaten mevcut (mükerrer kayıt engellendi)." };
    }
    if (e && typeof e === "object" && "issues" in e) {
      const issues = (e as { issues: { path: (string | number)[]; message: string }[] }).issues;
      const fieldErrors: Record<string, string> = {};
      for (const i of issues) fieldErrors[String(i.path[0] ?? "_")] = i.message;
      return { ok: false, error: issues[0]?.message ?? "Geçersiz veri.", fieldErrors };
    }
    console.error("[action-error]", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin." };
  }
}
