# Güvenlik ve Tehdit Analizi

Referanslar: OWASP ASVS 4.0, OWASP Cheat Sheet Series. Yöntem: STRIDE varlık bazlı analiz.

## 1. Korunan varlıklar
- Öğrenci kişisel verileri: öğrenci no, telefon, e-posta, GNO, **transkript** (özel dosya)
- Eğitmen ücret/hakediş verileri
- Jüri puanları, sonuçlar, yarışma teması (açıklanma zamanına kadar gizli)
- Hesaplar, oturumlar, tek kullanımlık token'lar
- Oyun dosyaları ve platformun bütünlüğü

## 2. Tehdit → Önlem tablosu

| # | Tehdit (STRIDE) | Senaryo | Önlem | Kod |
|---|---|---|---|---|
| T1 | Spoofing | Parola tahmini / credential stuffing | bcrypt(12), IP+e-posta hız sınırı (15 dk'da 20/10), 5 hatalı denemede 15 dk kilit, genel hata mesajı, zamanlama eşitleme | `lib/auth.ts`, `lib/ratelimit.ts` |
| T2 | Spoofing | Oturum çalma | 256-bit rastgele token, DB'de yalnızca SHA-256 özeti, `HttpOnly; Secure; SameSite=Lax` çerez, 7 gün ömür, oturum iptali (çıkış, şifre değişimi, pasifleştirme, "diğer oturumları kapat") | `lib/auth.ts` |
| T3 | Spoofing | Geçici şifre / sıfırlama bağlantısının yeniden kullanımı | Token'lar süreli (30 dk / 48 sa), hash'li saklanır, `updateMany(usedAt:null)` ile atomik tek kullanım; ilk girişte zorunlu şifre değişimi, eski hash geçersiz | `consumeToken`, `changePasswordAction` |
| T4 | Elevation | Yetkisiz etkinliğe/API'ye erişim | Her sayfa `eventPage()`, her action `eventAction()` / `requireAdmin()` / `requireTeamAccess()` ile sunucu tarafında; rol bilgisi istemciden alınmaz | `lib/authz.ts`, `lib/event-context.ts` |
| T5 | Info disclosure / IDOR-BOLA | Başkasının transkriptini, ücretini, puanını kimlik tahminiyle okumak | Kimlikler cuid (tahmin edilemez) **ve** her sorguda sahiplik: `record.eventId === eventId`, `payout.userId === me`, `juryId === me`; dosya servisi sahiplik/rol kontrolü | `api/files/[id]`, `lib/file-access.ts`, `server/*` |
| T6 | Tampering | Başka jürinin puanını değiştirmek / gönderilmiş değerlendirmeyi değiştirmek | `juryId` oturumdan alınır; `SUBMITTED` inceleme yazmaya kapalı | `server/jury.ts` |
| T7 | Tampering | SQL injection | Prisma parametreli sorgular; ham SQL yok | — |
| T8 | Tampering | XSS | React otomatik escape; kullanıcı HTML'i render edilmez; e-posta şablonlarında değişkenler `escapeHtml`; e-posta önizleme `sandbox` iframe; dosya servisi `CSP: sandbox` + `nosniff` | `lib/mail.ts`, `api/files` |
| T9 | Tampering | CSRF | Server Actions yalnızca POST + Origin/Host eşleşmesi (Next.js yerleşik); çerez `SameSite=Lax`; durum değiştiren GET yok (QR yoklama bile buton ile POST) | — |
| T10 | Tampering | Zararlı dosya yükleme | Uzantıya değil **magic byte**'a göre tür tespiti, tür bazlı beyaz liste ve boyut sınırı (transkript yalnızca PDF ≤10 MB), PDF'de JavaScript/Launch/EmbeddedFile, görüntüde script imzası taraması, diskte rastgele ad (yol enjeksiyonu yok), kullanıcı kotası, özel/genel dizin ayrımı | `lib/files.ts` |
| T11 | Elevation | HTML5 oyunun oturum çerezini/DOM'u ele geçirmesi | Oyunlar ayrı origin'den (`GAME_ORIGIN`; Render ücretsiz demoda tek alan adı olduğundan aynı origin, izolasyon sandbox ile sağlanır) ve `sandbox="allow-scripts"` (allow-same-origin YOK) iframe'de; yanıt başlığında `CSP: sandbox allow-scripts`; ZIP açmada path traversal, dosya sayısı/boyut ve uzantı sınırları; oyun dosyası sunucuda çalıştırılmaz | `lib/game-sandbox.ts`, `app/play` |
| T12 | Info disclosure | Yarışma temasının erken okunması | Tema yalnızca sunucuda `now >= themeRevealAt` iken döndürülür; HTML/JSON'a hiç yazılmaz | `server/jam.ts`, `api/events/[id]/jam-theme` |
| T13 | Repudiation | Kritik işlemin inkârı | `AuditLog`: giriş, şifre, kabul/ret, manuel seçim, hakediş düzeltme, yoklama değişikliği, takım değişikliği, sertifika iptali, rol atama; IP hash'lenmiş | `lib/audit.ts` |
| T14 | DoS | Form/API seli, oylama manipülasyonu | DB tabanlı **atomik** hız sınırlama (giriş, kayıt, şifre sıfırlama, oy, belge doğrulama, dosya/oyun servisi, dışa aktarma, medya yükleme/yorum/bildirim, soru-cevap, destek talebi, cron); oyda unique kısıt + IP hash sınırı | `lib/ratelimit.ts` |
| T14b | Spoofing | `X-Forwarded-For` sahteleyerek IP bazlı sınırı aşmak | İstemcinin yazabildiği soldaki değerler yok sayılır; IP, güvenilir vekilin eklediği sağdan `TRUSTED_PROXY_HOPS`'uncu değerdir | `lib/request.ts` |
| T15 | Info disclosure | Hata mesajlarından bilgi sızması | `safeAction` beklenmeyen hataları genel mesajla döner; `poweredByHeader:false`; hesap varlığı sızdırmayan kayıt/sıfırlama mesajları | `lib/errors.ts` |
| T16 | Info disclosure | Loglarda kişisel veri | Audit `data` alanına şifre/token/telefon/öğrenci no yazılmaz; IP SHA-256 ile maskelenir | `lib/request.ts` |
| T17 | Info disclosure | Arşivde kişisel veri | Arşiv ve genel sayfalar yalnızca ad/takım/oyun gösterir; e-posta, telefon, öğrenci no, GNO, transkript, ücret yayımlanmaz | `app/(public)/arsiv` |
| T18 | Info disclosure | Gizli anahtar sızıntısı | `.env` git'e girmez (`.gitignore`), `.env.example` şablon; gizliler yalnızca sunucuda `process.env` | `.gitignore` |
| T19 | Tampering | Formül enjeksiyonu (CSV) | `=,+,-,@` ile başlayan hücreler `'` ile nötrlenir | `lib/csv.ts` |
| T21 | Info disclosure | Kısıtlı medyanın / yayınlanmamış oyunun dosya URL'siyle okunması | Dosya servisi her istekte bağlı kaydın güncel durumunu uygular: `EVENT` gönderi → yalnızca etkinlik üyeleri; gizlenmiş gönderi → organizatör/yönetici + sahibi (diğerlerine 404); yayınlanmamış oyun ZIP'i → takım, organizatör, jüri (kesin sürüm). Kısıtlı yanıtlar `private, no-store`; genel medya kısa ömürlü önbellek (sonradan gizlenebilir). Silinen gönderinin dosyası diskten de silinir | `lib/file-access.ts`, `server/media.ts` |
| T22 | Elevation | Zamanlanmış iş uç noktasının yetkisiz tetiklenmesi | `/api/cron` yalnızca `Authorization: Bearer <CRON_SECRET>` ile; sabit zamanlı karşılaştırma (SHA-256 özetleri), token URL'de taşınmaz, gizli anahtar yoksa uç nokta kapalı (401), IP başına dakikada 12 istek; işler idempotent | `api/cron`, `server/cron.ts` |
| T23 | Spoofing | Zayıf/eksik imza anahtarı | `SESSION_SECRET` üretimde yoksa veya <32 karakterse kullanım anında hata | `lib/crypto.ts` |
| T20 | DoS | Harici servis kesintisi (GitHub, SMTP) | GitHub: 5 sn timeout + önbellek + zarif hata; SMTP: outbox + yeniden deneme, iş kaydı korunur | `server/github.ts`, `lib/mail.ts` |

## 3. HTTP güvenlik başlıkları
`next.config.mjs`: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` ve genel **Content-Security-Policy**:

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self' data: https://fonts.gstatic.com;
connect-src 'self'; worker-src 'self' blob:; frame-src 'self' <GAME_ORIGIN> https://www.youtube-nocookie.com;
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

- `'unsafe-inline'` (script): Next.js'in satır içi önyükleme betikleri için gereklidir (nonce kullanılmıyor); `'unsafe-eval'` ve `ws:` yalnızca geliştirmede eklenir.
- Google Fonts alan adları yalnızca etkinlik temasının yazı tipi için açıktır. `frame-src`: izole oyun origin'i ve tanıtım videosu gömmesi.
- Başlık `src/middleware.ts` içinde çalışma anında üretilir; `GAME_ORIGIN` sunucunun ortamından okunur.
- Dosya servisi (`/api/files`) ve oyun servisi (`/play`) genel CSP yerine kendi daha sıkı `sandbox` CSP'lerini verir. Üretimde HTTPS reverse proxy (Vercel/Caddy/Nginx) zorunlu.

## 4. Kişisel veri politikası
- Transkriptler `storage/private` altında, yalnızca sahibine ve ilgili etkinliğin organizatörlerine açık.
- Saklama: arşivlenmiş etkinliğin sonuç tarihinden itibaren saklama süresi (varsayılan 365 gün, yönetim panelinden 30–3650 gün ayarlanır) dolunca transkript dosyaları ve transkriptten ayrıştırılan veriler **Sistem yönetimi › Veri saklama** ekranından onayla silinir (`src/server/retention.ts`, denetim kaydı `RETENTION_PURGE`). Başvuru kaydı ve puanlar korunur; hâlâ başka bir başvuruda kullanılan dosya silinmez. Kullanıcı hesabı silindiğinde başvuru ve dosyalar cascade/SetNull ile kaldırılır.
- Görseller (medya, kapak, logo) yüklenirken yeniden kodlanır: EXIF/GPS konum meta verisi ve görüntüye eklenmiş gizli baytlar atılır; çözümlenemeyen görsel reddedilir.
- Medya görünürlüğü: `PUBLIC` (arşiv ve canlı duvar) / `EVENT` (yalnızca etkinlik üyeleri); moderasyon ile gizlenebilir. Kural yalnızca listelerde değil **dosya URL'sinde de** uygulanır (T21).
- Geliştirme ve testlerde yalnızca **sentetik veri** (`prisma/seed.ts`) kullanılır.

## 5. Bağımlılık kontrolü
`npm audit --audit-level=high` CI adımında çalıştırılır (`.github/workflows/ci.yml`; tip kontrolü ve testlerle birlikte her push/PR'da); sürümler `package-lock.json` ile sabitlenir.
