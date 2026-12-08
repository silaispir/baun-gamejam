# Kod kuralları (modül geliştiricileri için)

Stack: Next.js 15 App Router + React 19 + TypeScript (strict) + Prisma (SQLite dev) + Tailwind 3 + Zod. UI dili Türkçe.

## Katmanlar
- `prisma/schema.prisma` — veri modeli (DEĞİŞTİRMEYİN; eksik alan gerekirse rapor edin).
- `src/lib/*` — paylaşılan altyapı (db, auth, authz, event-context, files, mail, audit, csv, format, validators, settings, constants). DEĞİŞTİRMEYİN, yalnızca kullanın.
- `src/server/<modul>.ts` — iş mantığı + `"use server"` action'lar (her modül kendi dosyası/dosyaları).
- `src/app/...` — sayfalar (server component varsayılan), yalnızca gerektiğinde küçük `"use client"` bileşenleri `src/components/<modul>/` altında.

## Sayfa kalıbı (etkinlik çalışma alanı)
```tsx
// src/app/panel/e/[eventId]/<bolum>/page.tsx
import { eventPage } from "@/lib/event-context";
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER"]); // ctx.user, ctx.event, ctx.roles, ctx.is("JURY"), ctx.admin
  ...
}
```
Next 15: `params` ve `searchParams` Promise'tir — `await` edin.

## Server action kalıbı
```ts
"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";

export async function doThing(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), ... }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);   // SUNUCU TARAFI YETKİ — her action'da zorunlu
    assertNotArchived(ctx.event);
    // KAYNAK SAHİPLİĞİ (IDOR): id ile çekilen kaydın eventId'si d.eventId ile eşleşmeli!
    ...
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "X", entity: "Y", entityId: id });
    revalidatePath(`/panel/e/${d.eventId}/...`);
    return { ok: true, message: "Kaydedildi." };
  });
}
```
- Tüm girdiler Zod ile doğrulanır. Hata mesajları Türkçe.
- İş kuralı ihlali: `throw new AppError("...")`. Mükerrer kayıt Prisma P2002 → safeAction otomatik mesaj.
- Kota/sayaç/kilit gerektiren işler `db.$transaction(async (tx) => ...)` içinde; eş zamanlılıkta koşullu `updateMany({where:{..., status:"X"}})` + `count` kontrolü veya unique constraint kullanın.
- Para: kuruş (Int). Ekranda `fmtMoney`.
- Dosya yükleme: `saveUpload(file, kind, ownerId)` (`@/lib/files`) — tür/boyut/magic-byte kontrolü yapar. Erişim URL'si `fileUrl(id)`.
- E-posta: `queueEmail({...})` + `kickOutbox()` (`@/lib/mail`). Asla doğrudan SMTP.
- Bildirim: `db.notification.create({ data: { userId, title, body, link } })`.
- CSV: `toCsv` + `csvResponse` (`@/lib/csv`) bir route handler'da (`route.ts`), yetki kontrolüyle.
- Kullanıcı girdisi HTML olarak basılmaz (`dangerouslySetInnerHTML` YASAK). React zaten escape eder.
- Loglara/audit data'ya şifre, token, transkript, telefon, öğrenci no yazmayın.

## UI bileşenleri
Server: `@/components/ui` → `Card, CardHeader, CardBody, PageHeader, Badge, StatusBadge, Stat, EmptyState, Field, TableWrap, Tabs, Pagination, Avatar, ProgressBar, BarChart, DonutChart`.
Client: `@/components/ui/client` → `ActionForm` (action + yükleniyor/hata/başarı, `confirm` ile kritik işlem onayı, `resetOnSuccess`), `ActionButton` (tek tık, `fields` gizli alanlar, `confirm`), `SubmitButton`, `Countdown`, `CopyButton`, `FileInput`.
CSS sınıfları: `card, input, label, btn-primary, btn-secondary, btn-ghost, btn-danger, btn-sm, link, table`. Renkler: `bg-bg bg-surface bg-surface-2 border-border text-fg text-muted text-brand bg-brand text-accent text-success text-danger text-warning`.
Her liste için boş durum (`EmptyState`), her form için hata/başarı (`ActionForm`), yıkıcı işlemler için `confirm`.
Tablolar: `<TableWrap><table className="table">…</table></TableWrap>` kart içinde. Mobil uyum: grid'ler `sm:`/`lg:` kırılımlı.
Sabit etiketler: `@/lib/constants` (ROLE_LABEL, APP_STATUS_LABEL, ATTENDANCE_LABEL, …). Format: `@/lib/format` (fmtDate, fmtDateTime, fmtMoney, fmtMinutes, toLocalInput, slugify).
Etkinlik JSON ayarları: `parseCfg(schema, event.xxxConfig)` (`@/lib/settings`).

## Doğrulama
İşiniz bitince `npx tsc --noEmit` çalıştırın; YALNIZCA kendi dosyalarınızdaki hataları düzeltin (başka ajanlar paralel çalışıyor). Paylaşılan dosyaları değiştirmeyin; `npm install` yapmayın; git commit yapmayın; dev sunucusu başlatmayın.

## Ek kütüphaneler (kurulu)
- `fflate` — ZIP açma (`unzipSync`). HTML5 oyun paketleri için.
- `pdf-lib` + `@pdf-lib/fontkit` — PDF. Türkçe karakter için `assets/fonts/DejaVuSans.ttf` ve `DejaVuSans-Bold.ttf` gömün (`pdf.registerFontkit(fontkit)`; `readFile(path.join(process.cwd(),"assets/fonts/DejaVuSans.ttf"))`).
- `qrcode` — `QRCode.toDataURL(text)`.
- `lucide-react` ikonları.

## Rotalar
- Herkese açık sayfalar `src/app/(public)/...` (layout hazır: header+footer). Etkinlik teması: aktif `EventTheme`.
- Panel: `src/app/panel/...` (layout hazır). Etkinlik bölümleri: `src/app/panel/e/[eventId]/<key>/page.tsx` — key'ler `src/lib/nav.ts` içinde.
