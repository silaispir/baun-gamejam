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
    api/               → Dosya servisi, CSV/PDF dışa aktarma, sertifika PDF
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
| Devam eşiği, geç/mazeretli katsayıları | `Event.attendanceConfig` |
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
| `GPA` | `GNO / 4 × 100` |

`Temel puan = Σ(ağırlık × değer) / Σ ağırlık`, `Toplam = temel + sınıf önceliği bonusu (selectionConfig.priorityYears, varsayılan 2. ve 3. sınıf) + önceki ret bonusu`.
Sıralama: toplam ↓, GNO ↓, başvuru zamanı ↑. Kategori kontenjanı kadar aday **Asil**, kalanı **Yedek** önerilir; manuel karar gerekçe ister ve denetim kaydına yazılır.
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
