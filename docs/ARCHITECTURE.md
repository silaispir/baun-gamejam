# Mimari ve Veri Modeli

## 1. Teknoloji seçimleri ve gerekçeleri

| Katman | Seçim | Gerekçe |
|---|---|---|
| Uygulama | **Next.js 15 (App Router) + React 19** | Sunucu bileşenleri ile veri erişimi sunucuda kalır (gizli veri istemciye gitmez); Server Actions yerleşik CSRF korumalı (Origin kontrolü); tek repo ile UI + API. |
| Dil | **TypeScript (strict)** | Uçtan uca tip güvenliği; Prisma tipleri doğrudan UI'a akar. |
| ORM / DB | **Prisma + ilişkisel DB** (geliştirmede SQLite, üretimde PostgreSQL) | Parametreli sorgular (SQL injection'a karşı), migrasyon, tip üretimi, transaction. SQLite kurulum gerektirmez; `provider` değişikliğiyle PostgreSQL'e geçilir. |
| Doğrulama | **Zod** | Aynı şema hem form doğrulama hem JSON yapılandırma doğrulaması için. |
| Stil | **Tailwind CSS** + CSS değişkenleri | Açık/koyu tema ve etkinlik bazlı dinamik tema aynı token sistemiyle. |
| Parola | **bcrypt (cost 12)** | Yavaş, tuzlu özet. |
| PDF | **pdf-lib + fontkit** (DejaVu Sans) | Sunucuda saf JS ile sertifika/rapor PDF'i, Türkçe karakter desteği. |
| E-posta | **nodemailer + Outbox tablosu** | İş kaydı ile e-posta aynı transaction'da kuyruğa yazılır; SMTP kesintisi iş kaydını bozmaz. |

## 2. Katmanlı yapı

```
src/
  app/                 → Arayüz katmanı (sayfalar, route handler'lar)
    (public)/          → Herkese açık: ana sayfa, etkinlik, oyunlar, arşiv, belge doğrulama
    (auth)/            → Giriş, kayıt, şifre sıfırlama, aktivasyon
    panel/             → Rol bazlı panel
      e/[eventId]/...  → Etkinlik çalışma alanı (bölümler src/lib/nav.ts)
      admin/...        → Sistem yönetimi
    api/               → Dosya servisi, CSV/PDF dışa aktarma, sertifika PDF, zamanlanmış iş tetikleyicisi (§ 6)
    play/              → İzole HTML5 oyun servisi (ayrı origin)
  server/              → İş mantığı katmanı ("use server" action'lar + saf iş fonksiyonları)
  lib/                 → Altyapı / veri erişimi: db, auth, authz, event-context, files, mail, audit, ratelimit, csv, settings
  components/          → Tekrar kullanılabilir UI bileşenleri (ui/ ortak tasarım sistemi)
prisma/                → Şema, migrasyonlar, seed (sentetik veri)
tests/                 → Birim + entegrasyon testleri (Vitest)
```

- **Arayüz** yalnızca `server/` fonksiyonlarını ve `lib/` okuyucularını çağırır.
- **İş mantığı** (`server/*`) her action'da: Zod doğrulama → sunucu tarafı yetki (`eventAction`, `requireAdmin`, `requireTeamAccess`) → kaynak sahipliği kontrolü → transaction → audit → `revalidatePath`.
- **Merkezi hata yönetimi**: `safeAction` (src/lib/errors.ts) — `AppError` kullanıcıya gösterilir; Prisma P2002 → "mükerrer kayıt"; Zod hataları alan bazında; beklenmeyen hatalar loglanır ama istemciye ayrıntı verilmez.
- **Zamanlanmış işler** (`src/server/cron.ts`): planlı duyuruların dağıtımı, süresi dolan davetlerin işlenmesi + boşalan kontenjan kadar yedeğin çağrılması, e-posta kuyruğunun (yeniden denemeler dahil) gönderimi. İki tetikleyici aynı işi çalıştırır: süreç içi zamanlayıcı (`src/instrumentation.ts`, `CRON_INTERVAL_MIN` dakikada bir, varsayılan 5) ve token korumalı `/api/cron` (harici cron). Adımlar koşullu `updateMany` ile sahiplenildiğinden ikisi birlikte çalışsa da çift gönderim olmaz.
- **Uzun işlemler**: e-posta gönderimi `kickOutbox()` ile istek yanıtından sonra arka planda; başarısızlar üstel bekleme ile yeniden denenir. GitHub API çağrıları 5 sn timeout ile ve sonuç önbelleğe alınır; GitHub kesintisinde sistem çalışmaya devam eder.
- **Ortamlar**: `.env` (geliştirme), `.env.test`, üretim ortam değişkenleri. Gizli anahtarlar yalnızca sunucuda (`process.env`), istemci paketine `NEXT_PUBLIC_` önekiyle hiçbir gizli değer konmaz.

## 3. Dinamik yapılandırma (kodda sabit değer yok)

Etkinlik bazlı tüm kurallar veritabanında tutulur ve panelden düzenlenir; JSON alanları Zod şemasıyla doğrulanır (`src/lib/settings.ts`):

| Ayar | Yer |
|---|---|
| Kontenjanlar, onay süresi, tarihler | `Event` kolonları |
| Öncelikler (2./3. sınıf bonusu, önceki ret bonusu) | `Event.selectionConfig` |
| Başvuru alanları ve zorunlulukları | `FormField` |
| Seçim ve jüri kriterleri, ağırlıklar, puan aralıkları | `Criterion` (scope SELECTION / JURY) |
| Takım kuralları | `Event.teamConfig` |
| Devam eşiği, geç/mazeretli katsayıları, geç sayılma süresi (dk) | `Event.attendanceConfig` |
| Yaratıcı girdi türleri/sayıları/son tarih | `Event.creativeConfig` |
| Ücret tarifeleri | `RateCard` |
| Sertifika koşulları | `Event.certificateConfig` |
| Görsel tema (versiyonlu) | `EventTheme` |
| E-posta şablonları | `EmailTemplate` (genel + etkinliğe özel) |

## 3.1 Aday puanlama formülü (Modül 04)

Her `SELECTION` kriterinin bir **kaynağı** vardır:

| Kaynak | Değer (0-100) |
|---|---|
| `MANUAL` | Organizatörlerin **bağımsız** puanlarının ortalaması → `(ort − min) / (maks − min) × 100` |
| `GITHUB` | GitHub API özeti: depo sayısı (≤20 → 35 p) + son aktivite (≤30 gün 30 p, ≤180 gün 20 p, ≤1 yıl 10 p) + dil çeşitliliği (≤4 → 20 p) + takipçi (≤20 → 15 p). Veri yoksa 0 |
| `GPA` | `GNO / 4 × 100` (GNO transkriptten okunur) |
| `PROG` | Transkriptteki programlama derslerinin (programlama, algoritma, veri yapıları, nesneye yönelik, veritabanı, işletim sistemleri, web/mobil, yapay zekâ, oyun…) **son denemelerinin** AKTS ağırlıklı ortalaması `/ 4 × 100`. Transkript yoksa 0 |

Kriterin bir **kategorisi** de vardır (`ALL | PROGRAMMER | DESIGNER`): örn. "Programlama dersleri" ve "GitHub" yalnızca programcı adaylarına uygulanır; ağırlık toplamı her aday için kendi kategorisine uygulanan kriterlerden hesaplanır.

`Temel puan = Σ(ağırlık × değer) / Σ ağırlık`, `Toplam = temel + sınıf önceliği bonusu (selectionConfig.priorityYears, varsayılan 2. ve 3. sınıf) + önceki ret bonusu`.
Sıralama: toplam ↓, GNO ↓, başvuru zamanı ↑. Kategori kontenjanı kadar aday **Asil**, kalanı **Yedek** önerilir; manuel karar gerekçe ister ve denetim kaydına yazılır.
### 3.2 Transkriptten otomatik başvuru bilgileri

Başvuru formu ad soyad, öğrenci no, fakülte/bölüm, sınıf ve GNO **sormaz**. Öğrencinin yüklediği e-Devlet "Not Döküm Belgesi" PDF'inin metin katmanı `unpdf` ile çıkarılır ve `src/server/transcript.ts` (`parseBaunTranscript`) ile ayrıştırılır:
öğrenci no, ad/soyad, eğitim birimi, program, öğrenim durumu, sınıf/dönem, GNO, başarılan kredi, belge tarihi, barkod ve tüm ders satırları (kod, ad, dönem, Z/S, kredi, AKTS, harf notu).
Kurallar: belge Balıkesir Üniversitesi not döküm belgesi olmalı, öğrenim durumu "Aktif Öğrenci" olmalı, hazırlık sınıfı başvuramaz, öğrenci no hesaptaki numara / `numara@ogr…` e-postasıyla eşleşmeli.
Fakülte/program sistemdeki listeyle Türkçe-harf duyarsız eşlenir, yoksa eklenir. Ayrıştırılan veri `Application.transcriptData` (JSON) alanında saklanır; **T.C. kimlik no ve doğum tarihi okunmaz/saklanmaz**.
Metin katmanı taklit edilebileceğinden organizatör, detay sayfasındaki barkodla turkiye.gov.tr/belge-dogrulama üzerinden doğrulayıp "öğrenci doğrulandı" işaretler.
Seed ve testler aynı düzende **sentetik** transkript üretir (`src/server/transcript-synth.ts`).

Önceki ret tespiti: aynı öğrenci numarası veya kullanıcıyla başka etkinlikte `REJECTED` başvuru varsa başvuru anında `previouslyRejected = true`.

## 4. ER diyagramı

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ AuthToken : has
  User ||--o{ EventRole : "rol (etkinlik bazlı)"
  Event ||--o{ EventRole : ""
  Event ||--o{ EventTheme : "versiyonlu tema"
  Event ||--o{ Faq : ""
  Event ||--o{ Sponsor : ""
  Event ||--o{ FormField : "dinamik alan"
  Event ||--o{ Criterion : "SELECTION/JURY"
  Event ||--o{ Application : ""
  User ||--o{ Application : ""
  Faculty ||--o{ Department : ""
  Faculty ||--o{ Application : ""
  Department ||--o{ Application : ""
  Application ||--o{ ApplicationScore : "organizatör puanı"
  Application ||--o{ ApplicationNote : "özel not"
  Application ||--o| Invitation : "kabul daveti"
  Criterion ||--o{ ApplicationScore : ""
  Event ||--o{ TrainingSession : ""
  TrainingSession ||--o{ TrainingStaff : "eğitmen/yardımcı"
  TrainingSession ||--o{ Material : ""
  TrainingSession ||--o{ Question : ""
  TrainingSession ||--o{ SessionFeedback : ""
  TrainingSession ||--o{ Attendance : ""
  TrainingSession ||--o{ AttendanceToken : "süreli QR"
  TrainingSession ||--o{ Payout : "hakediş (snapshot)"
  Event ||--o{ RateCard : "tarife"
  Attendance ||--o{ AttendanceHistory : "değişiklik geçmişi"
  Event ||--o{ CreativeInput : ""
  Event ||--o{ TeamGeneration : "oluşturma geçmişi"
  Event ||--o{ Team : ""
  Team ||--o{ TeamMember : ""
  Team ||--o{ TeamTask : ""
  Team ||--o{ Devlog : ""
  Team ||--o{ SupportTicket : ""
  Team ||--o| Game : ""
  Game ||--o{ GameSubmission : "sürümler"
  Game ||--o{ JuryReview : ""
  Game ||--o{ JuryScore : ""
  Criterion ||--o{ JuryScore : ""
  Game ||--o{ Vote : "halkın favorisi"
  Event ||--o{ Award : ""
  Event ||--o{ Announcement : ""
  User ||--o{ Notification : ""
  Event ||--o{ MediaPost : ""
  MediaPost ||--o{ MediaLike : ""
  MediaPost ||--o{ MediaComment : ""
  MediaPost ||--o{ MediaReport : ""
  Event ||--o{ Certificate : ""
  Event ||--o{ BudgetItem : ""
  Event ||--o{ Equipment : ""
  Event ||--o{ MealPlan : ""
  Event ||--o{ OrgTask : ""
```

### Bütünlük kısıtları (mükerrer kayıtlar DB seviyesinde engellenir)

| Kısıt | Amaç |
|---|---|
| `Application @@unique([eventId, userId])`, `@@unique([eventId, studentNo])` | Mükerrer başvuru |
| `EventRole @@unique([eventId, userId, role])` | Aynı rolün iki kez verilmesi |
| `Attendance @@unique([sessionId, userId])` | Mükerrer yoklama |
| `Vote @@unique([eventId, voterId])` | Kişi başı tek oy (eş zamanlı isteklerde de) |
| `JuryScore @@unique([gameId, juryId, criterionId])`, `JuryReview @@unique([gameId, juryId])` | Jüri başına tek değerlendirme |
| `ApplicationScore @@unique([applicationId, organizerId, criterionId])` | Organizatör başına bağımsız puan |
| `Payout @@unique([sessionId, userId])` | Oturum başına tek hakediş |
| `GameSubmission @@unique([gameId, version])` | Sürüm numarası çakışması |
| `CreativeInput @@unique([eventId, userId, kind, index])` | Girdi tekrarı |
| `Certificate.code @unique`, `@@unique([eventId, userId, type, title])` | Belge tekilliği |
| `AuthToken.tokenHash @unique` + atomik `updateMany(usedAt:null)` | Tek kullanımlık token |
| `EventTheme @@unique([eventId, version])` | Tema versiyonları |

İndeksler: sık filtrelenen alanlar (`Application[eventId,status,category]`, `TrainingSession[eventId,startsAt]`, `Notification[userId,readAt]`, `EmailOutbox[status,nextTryAt]`, `AuditLog[eventId,createdAt]` …).

### Eş zamanlılık ve transaction'lar
- **Son kontenjan**: kabul işlemi transaction içinde koşullu güncelleme + güncelleme sonrası yeniden sayım; kota aşılırsa rollback. SQLite yazmaları serileştirir; PostgreSQL'de aynı kod `Serializable` izolasyonla çalışır.
- **Tek kullanımlık token / davet onayı / duyuru dağıtımı / e-posta gönderimi**: `updateMany({ where: { ..., durum: beklenen } })` + `count === 1` kontrolü (optimistic lock).
- **Oylar ve yoklama**: unique kısıt; ikinci istek P2002 ile reddedilir.
- **Hakediş**: onay anındaki süre ve tarife `Payout` satırına kopyalanır; tarife değişimi onaylı kayıtları etkilemez; düzeltmeler gerekçe ile `AuditLog`'a.
- **Geçmiş etkinlik bütünlüğü**: tema versiyonları güncellenmez (yeni satır), arşivlenmiş etkinlik yazma işlemlerine kapalı (`assertNotArchived`), etkinlik kopyalama yeni kayıtlar üretir.

## 5. Yetki matrisi

Roller etkinlik bazlıdır (`EventRole`); bir kişi aynı anda birden fazla role sahip olabilir. Sistem yöneticisi (`User.systemRole = ADMIN`) tüm etkinliklerde yetkilidir. **Tüm kontroller sunucu tarafındadır**; menü gizleme yalnızca kullanılabilirlik içindir.

| İşlem | Admin | Organizatör | Eğitmen | Yrd. Eğitmen | Jüri | Katılımcı | Başvuru sahibi | Ziyaretçi |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Etkinlik oluştur / kopyala | ✔ | | | | | | | |
| Etkinlik ayarları, tema, roller | ✔ | ✔ | | | | | | |
| Kullanıcı etkinleştir/pasifleştir | ✔ | | | | | | | |
| Yayındaki etkinlik / arşiv / oyunlar | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Başvuru yap / güncelle (süre içinde) | | | | | | | ✔ (doğrulanmış BAÜN e-postası) | |
| Başvuruları ve transkriptleri gör | ✔ | ✔ | | | | | yalnızca kendi | |
| Puanla / not al / seç / kabul et | ✔ | ✔ | | | | | | |
| Katılım onayla / reddet | | | | | | | ✔ (kendi daveti) | |
| Eğitim planla | ✔ | ✔ | | | | | | |
| Materyal ekle, soru yanıtla | ✔ | ✔ | ✔ (kendi oturumu) | ✔ (kendi oturumu) | | | | |
| Materyal gör, soru sor, eğitimi değerlendir | ✔ | ✔ | ✔ | ✔ | | ✔ | | |
| Tarife, hakediş onayı, ödeme | ✔ | ✔ | | | | | | |
| Hakediş görüntüle | ✔ | ✔ (tümü) | yalnızca kendi | yalnızca kendi | | | | |
| QR / manuel yoklama | ✔ | ✔ | ✔ (kendi oturumu) | ✔ (kendi oturumu) | | | | |
| QR ile yoklamaya katıl, devamını gör | | | | | | ✔ | | |
| Yaratıcı girdi gir | | | | | | ✔ (son tarihe kadar) | | |
| Başkasının yaratıcı girdisini gör | ✔ | ✔ | | | | yalnızca takım arkadaşları (takım oluştuktan sonra) | | |
| Takım oluştur / düzenle | ✔ | ✔ | | | | | | |
| Takım çalışma alanı | ✔ | ✔ | | | | ✔ (aktif üye) | | |
| Destek talebi aç / yanıtla | | ✔ yanıt | ✔ yanıt | ✔ yanıt | | ✔ aç | | |
| Yarışma temasını gör (açıklanmadan önce) | ✔ | ✔ | | | | | | |
| Oyun teslim et | | | | | | ✔ (son tarihe kadar) | | |
| Oyun yayınla | ✔ | ✔ | | | | | | |
| Jüri puanı ver | | | | | ✔ (yalnızca kendi) | | | |
| Jüri kriterleri, sonuç, ödül | ✔ | ✔ | | | | | | |
| Halkın favorisi oyu | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (kendi takımı hariç) | ✔ | |
| Duyuru oluştur | ✔ | ✔ | | | | | | |
| Medya paylaş / beğen / yorumla / bildir | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | | |
| Medya moderasyonu | ✔ | ✔ | | | | | | |
| Sertifika tanımla / iptal | ✔ | ✔ | | | | | | |
| Kendi sertifikası (PDF) | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | | |
| Sertifika doğrula | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Bütçe, envanter, raporlar | ✔ | ✔ | | | | | | |
| Denetim kayıtları, e-posta kuyruğu | ✔ | | | | | | | |

## 6. API (HTTP uç noktaları)

Durum değiştiren işlemlerin tamamı **Server Action**'dır (`src/server/*`, yalnızca POST + Origin denetimi); aşağıdaki route handler'lar dosya/rapor sunumu ve makine tetikleyicisi içindir. Hepsi sunucu tarafında yetki denetler ve hız sınırlıdır (aşımda `429`).

| Yol | Yöntem | Kimlik / yetki | Amaç | Yanıt |
|---|---|---|---|---|
| `/api/files/[id]` | GET | Dosya türüne göre (`src/lib/file-access.ts`): görseller (logo/kapak) herkese; transkript → sahibi + etkinlik organizatörü; materyal → etkinliğin eğitim üyeleri; medya → gönderi görünürlüğü (herkese / etkinlik üyeleri / gizliyse organizatör + sahibi); oyun ZIP'i → yayınlandıysa herkese, değilse takım + organizatör + jüri (kesin sürüm) | Yüklenen dosyayı sunar | Dosya baytları; `CSP: sandbox`, `nosniff`; kısıtlı içerik `private, no-store`. `401` oturum yok, `403` yetkisiz, `404` yok/gizli |
| `/api/certificates/[code]/pdf` | GET | Oturum; belge sahibi veya etkinlik organizatörü | Sertifika PDF'i (QR doğrulama kodlu) | `application/pdf`; iptal edilmişse `410`, yetkisizde `404` |
| `/api/events/[eventId]/jam-theme` | GET | Herkese açık; açıklanma zamanından önce tema yalnızca organizatör/yöneticiye | Yarışma teması ve açıklanma zamanı (geri sayım bileşeni yoklar) | JSON `{ revealed, theme, revealAt }` — zamanı gelmeden `theme: null` |
| `/api/events/[eventId]/applications/export` | GET | Oturum; etkinlik organizatörü / yönetici | Başvuru listesi CSV (transkript dosyası içermez; denetim kaydı `APPLICATIONS_EXPORTED`) | `text/csv` (UTF-8 BOM, formül enjeksiyonu nötrlenmiş) |
| `/api/events/[eventId]/budget/export` | GET | Oturum; organizatör / yönetici | Maliyet (gelir/gider) raporu CSV | `text/csv` |
| `/api/events/[eventId]/payouts/export` | GET | Oturum; organizatör / yönetici | Hakediş listesi CSV (denetim kaydı `PAYOUT_EXPORT`) | `text/csv` |
| `/api/events/[eventId]/reports/[type]` | GET | Oturum; organizatör / yönetici | Raporlar: `applications-summary`, `attendance`, `payouts`, `teams`, `jury`, `budget` (CSV) ve `summary.pdf` (yönetim özeti). İsteğe bağlı `?kategori=PROGRAMMER\|DESIGNER` | `text/csv` veya `application/pdf`; bilinmeyen tür `404` |
| `/api/cron` | GET, POST | `Authorization: Bearer <CRON_SECRET>` (veya `X-Cron-Secret`); oturum çerezi kullanılmaz; gizli anahtar tanımsızsa kapalı | Zamanlanmış işleri çalıştırır: planlı duyurular, davet süresi dolumu + yedek çağrısı, e-posta kuyruğu | JSON `{ ok, events, announcements, invitationsExpired, waitlistInvited, emailsSent, emailsFailed, errors, ms }`; hatalı/eksik token `401` |
| `/play/[submissionId]/[...path]` | GET | Anonim (çerez okumaz/yazmaz); yalnızca yayınlanmış oyunların veya jüriye kesinleşmiş sürümlerin dosyaları | Çıkarılmış HTML5 oyun paketinin statik dosyaları (izole origin, sandbox iframe) | Dosya baytları; `CSP: sandbox allow-scripts …`, `nosniff`; aksi hâlde `404` |

Örnek (harici cron):

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<alan-adı>/api/cron
# {"ok":true,"events":4,"announcements":1,"invitationsExpired":2,"waitlistInvited":2,"emailsSent":5,"emailsFailed":0,"errors":0,"ms":412}
```

Hız sınırları (IP veya kullanıcı başına): dosya servisi 900/dk, `/play` 3000/5 dk, tema 240/dk, sertifika PDF ve dışa aktarmalar 60/10 dk, cron 12/dk. İstemci IP'si `TRUSTED_PROXY_HOPS` ile güvenilir vekilden alınır (`src/lib/request.ts`).
