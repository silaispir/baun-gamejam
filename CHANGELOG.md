# Sürüm Notları

Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) esinlidir; sürümler [Anlamsal Sürümleme](https://semver.org/lang/tr/) ile numaralanır.
Her sürüm git'te `vX.Y.Z` etiketiyle işaretlidir.

## [Yayınlanmadı]

### Eklenenler
- **Jam masası**: ana sayfada eskiz, prototip ve oyun aşamalarından geçen, çizilip oynanabilen küçük bir oyun (klavye, fare ve dokunmatik).
- Jam masasının kahramanı animasyonlu piksel bir kız; bilgisayarda klavyeyle, telefonda ekrandaki yön düğmeleriyle oynanır, oyun alanından çıkınca oyun durur.
- Sekme simgesi.

### Düzeltilenler
- Üst menü 1024–1280 piksel genişlikte iki satıra düşmüyor.
- Elle değiştirilmemiş demo etkinlik temaları açılışta yeni bir sürümle kampüs yazı tipine geçer; eski sürüm korunur.

### Değişenler
- **Piksel kampüs tasarımı**: ana sayfa, etkinlik, oyunlar, arşiv, giriş/kayıt ve bütün panel sayfaları tek bir piksel dünyada. Ana sayfada
  jam'in 48 saati sarılabilir; panelde kampüs o anki saate göre aydınlanır. Ayrıntı: docs/DESIGN.md.
- Etkinlik temalarına "Jersey 15" yazı tipi eklendi; yeni etkinliklerin varsayılan teması kampüs renkleridir.

### Kaldırılanlar
- three.js bağımlılığı ve 3B jam dünyası.

## [1.7.0] — 2026-12-14

### Güvenlik
- **Medya dosyası görünürlüğü** (şartname 15, 24): dosya servisi artık gönderinin güncel durumunu uygular — "yalnızca etkinlik
  üyeleri" gönderilerinin dosyaları yalnızca etkinlik üyelerine, moderasyonla gizlenen gönderiler yalnızca organizatör/yönetici ve
  gönderi sahibine açılır; kısıtlı içerik `private, no-store` ile döner. Gönderi silinince dosya kaydı ve diskteki dosya da silinir.
- **Yayınlanmamış oyun ZIP'leri** herkese açık değildir: yayına kadar yalnızca takım üyeleri, organizatörler ve (kesin sürüm için) jüri indirebilir.
- **Genel Content-Security-Policy** (şartname 23): tüm sayfalarda `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`,
  `frame-src` yalnızca izole oyun origin'i + youtube-nocookie. `/api/files` ve `/play` kendi daha sıkı sandbox CSP'lerini korur.
- **Vekil farkındalıklı hız sınırlama** (şartname 22, 23): istemci IP'si X-Forwarded-For'un güvenilir (sağdaki) değerinden alınır
  (`TRUSTED_PROXY_HOPS`); sayaç artık atomiktir (koşullu tek UPDATE). Dosya servisi, `/play`, tema ve dışa aktarma uçları ile
  medya yükleme/yorum/bildirim, soru-cevap ve destek talebi işlemlerine sınır eklendi.
- `SESSION_SECRET` üretimde yoksa veya 32 karakterden kısaysa kullanım anında hata verir (sessiz "dev" anahtarı yok).
- Hesap kilidi süresi dolduktan sonraki ilk hatalı deneme hesabı yeniden kilitlemez (sayaç sıfırlanır).

### Eklenenler
- **Zamanlayıcı** (şartname 5, 14, 21): planlı duyurular, e-posta kuyruğu yeniden denemeleri ve davet süresi dolumu + yedek çağrısı artık
  sayfa açılmasını beklemez. Süreç içi zamanlayıcı (`src/instrumentation.ts`, `CRON_INTERVAL_MIN`) ve token korumalı
  `GET/POST /api/cron` (`CRON_SECRET`).
- "Başvuru son tarihi" hatırlatması; jüri hatırlatması artık e-posta da gönderir; "Devam durumu uyarısı" e-posta şablonu panelden düzenlenebilir.
- "Geç sayılma süresi" etkinlik ayarı (varsayılan 15 dk; önceden kodda sabitti).
- CI iş akışı (`.github/workflows/ci.yml`): tip kontrolü, testler, `npm audit`.
- Belgeler: API uç noktaları (docs/ARCHITECTURE.md § 6), PostgreSQL yedekleme/geri yükleme (README).

### Düzeltilenler
- Önceki etkinlikten kopyalamada kriterlerin kaynağı (GitHub/GNO/otomatik) ve kategorisi kopyalanmıyordu.
- Gönderilmiş jüri değerlendirmesi varken kriter ağırlığı değiştirilebiliyor, nihai puanlar sessizce değişiyordu; artık engellenir.
- Hakediş onayı, ödemesi ve düzeltmesinde denetim kaydı işlemle aynı transaction'da yazılır.

## [1.6.0] — 2026-12-10

### Eklenenler
- **Takım çalışma alanı tahsisi** (şartname 17): organizatör her takıma salon/laboratuvar/masa atar; aynı alan iki takıma verilemez,
  takım üyelerine bildirim gider, katılımcının takım sayfasında görünür. Yeni migrasyon (SQLite + PostgreSQL).
- **Görsel optimizasyonu** (şartname 15, 25): yüklenen fotoğraflar en fazla 1920 px'e küçültülür ve WebP'ye çevrilir;
  EXIF/GPS konum meta verisi silinir, bozuk görseller reddedilir.
- **Kişisel veri saklama** (şartname 24): Sistem yönetimi › Veri saklama ekranı; arşivlenmiş etkinliklerde süresi dolan
  transkriptler önizlenir ve onayla silinir, işlem denetim kaydına yazılır. Saklama süresi panelden ayarlanır.
- 4 yeni birim/entegrasyon testi (toplam 37).

### Değişenler
- Etkinlik banner'ındaki piksel sahne yerine tema renklerinde "48 saat" kadranı.
- Kapaksız oyunlarda piksel desen yerine katmanlı vektör manzara kapağı.
- Jam stüdyosundaki örnek oyun sahnesi zenginleştirildi (ışık hüzmeleri, yüzen adalar, saat kulesi, fenerli gezgin).

## [1.5.0] — 2026-12-10

### Değişenler
- **Kahraman yeniden tasarlandı:** piksel mini oyun ve maskot kaldırıldı. Yerine özgün **Jam stüdyosu** tanıtımı geldi:
  örnek bir takımın 48 saati eskiz → gri kutu prototip → bitmiş oyun olarak canlanır; zaman çizelgesi sürüklenebilir,
  duraklatılabilir, klavyeyle sarılabilir. Arka plan sade ızgara ve süzülen renk ışıkları.
- **Süreç haritası** sadeleşti: robot, jeton ve kilitler yerine parlayan ilerleme işaretçisi, ilerleme çubuğu ve tarih etiketleri.
- Özellik kutusundaki oyun önizlemesi ve kapanış bölümü yeni görsel dile uyarlandı (süzülen takım rolleri).
- Piksel yazı tipi kaldırıldı; tüm metinler okunaklı yazı tiplerinde.

### Düzeltilenler
- Başlıktaki "Panelim" düğmesinde oluşan boşluk.

## [1.4.0] — 2026-12-10

### Eklenenler
- **Yeni ana sayfa deneyimi:** maskot Bit ile oynanabilir piksel kampüs (otomatik oynanış + kullanıcı kontrolü, başarım bildirimleri,
  isteğe bağlı 8-bit ses, gündüz/gece teması), kayan anahtar kelime şeridi, sayarak gelen rakamlar.
- **Kaydırmaya bağlı seviye haritası:** süreç bölümü sabitlenir; kaydırdıkça Bit seviyeden seviyeye yürür, yol çizilir, örnek ekranlar değişir.
- **Roller vitrini** (katılımcı / organizatör / eğitmen / jüri ekran önizlemeleri) ve **özellik kutuları** (kendi canlandırmalarıyla, imleci izleyen ışık).
- Oyun kartlarında 3B eğilme, etkinlik satırlarında yükselme, akıcı SSS, kapanış çağrısı; sayfa üstünde okuma ilerleme çubuğu.
- Oyun galerisi, arşiv ve etkinlik sayfasında kaydırınca belirme.
- 2 yeni uçtan uca test (mini oyun, roller/SSS) ve güncellenen seviye haritası testi → toplam 26.

### Düzeltilenler
- Mobilde başlıktaki "Panelim" düğmesinin taşması.

## [1.3.0] — 2026-12-10

### Eklenenler
- **Ana sayfada oyun kimliği:** gerçek istatistikleri skor tablosu gibi gösteren sakin piksel "oyun ekranı" şeridi; öne çıkan etkinlik kartında piksel sahne.
- **Süreç = 5 seviye:** öne çıkan etkinliğin aşamasına göre tamamlandı / şu an / kilitli kartlar ve dolan ilerleme çubuğu.
- **Başarımlar:** katılımcı paneline gerçek verilerden hesaplanan 10 rozet ve ilerleme göstergeleri.
- **Hareket sistemi:** sayfa geçişleri, kart yükselme, düğme basma, sıralı giriş, kaydırınca belirme, açılır menü ve çekmece animasyonları;
  tek süre/eğri ölçeği; `prefers-reduced-motion` ile tamamen kapanır.
- 3 yeni uçtan uca test (başarımlar, seviye çizelgesi, hareketi azalt) → toplam 24.

## [1.2.0] — 2026-12-10

### Eklenenler
- **Render ile canlıya alma:** `render.yaml` Blueprint (web servisi + PostgreSQL, Frankfurt), `build:render` / `start:render` komutları.
- **PostgreSQL desteği:** tek kaynak şemadan üretilen `prisma/postgres/schema.prisma` ve PostgreSQL migrasyonu (`prisma/postgres/migrations`).
- `prisma/boot.ts`: boş veritabanında sentetik demo verisini yükler; kalıcı diski olmayan ortamda silinen sentetik transkript dosyalarını yeniden üretir.
- Üretim provası: `TEST_DATABASE_URL` ile birim/entegrasyon testleri ve `E2E_BASE_URL` ile uçtan uca testler herhangi bir veritabanına/adrese karşı çalışır.

### Değişenler
- Uygulama adresi tek yerden (`src/lib/app-url.ts`): `APP_URL` → `RENDER_EXTERNAL_URL` → yerel.
- Metin aramaları PostgreSQL'de büyük/küçük harf duyarsız (`src/lib/db-search.ts`).

### Doğrulama
- PostgreSQL 16 üzerinde: 33/33 birim+entegrasyon (eş zamanlı kabul ve oy testleri dahil), 21/21 uçtan uca test,
  yönetici oturumuyla 649 adres taraması (192 CSV/PDF/dosya ucu dahil) hatasız, disk silinmesi sonrası 65/65 transkript yeniden üretimi.

## [1.1.0] — 2026-12-10

### Eklenenler
- **Otomatik uçtan uca testler** (Playwright, `npm run test:e2e`): 21 senaryo; genel site, belge doğrulama, kimlik doğrulama,
  rol/etkinlik bazlı yetki (kabul testleri 06–07, 11, 18, 22), güvenlik başlıkları, koyu tema, mobil menü ve klavye kullanımı.
  Ayrı ve her çalıştırmada sıfırlanan `prisma/e2e.db` kullanır; demo verisine dokunmaz.
- **Ölçümlü performans testi** (`npm run test:perf`): 10 uç nokta × 200 istek, 20 eş zamanlı bağlantı; p50/p95/p99, istek/sn
  ve hata sayısı `docs/PERFORMANCE.md` ve `tests/perf-report.json` dosyalarına yazılır; eşik aşılırsa çıkış kodu 1.
- Bu sürüm notları dosyası.

### Değişenler
- `docs/TEST_REPORT.md` güncellendi: üç test katmanı, güncel sayılar (33 + 21), kabul testi eşlemesinde Playwright referansları.
- Vitest yalnızca `tests/` klasörünü tarar (Playwright dosyalarıyla çakışmaz).

## [1.0.0] — 2026-12-09

İlk tam sürüm: PDF'teki 01–20 işlev maddelerinin tamamı, güvenlik ve belgeler.

### Arayüz
- Kurumsal-editoryal tasarım sistemi, slate palet, birleşik uyarı/ikon kalıpları.
- Panel navigasyonu: koyu yan menü, etkinlik çalışma alanı seçici, süreç grupları (Başvuru ve seçim, Eğitim kampı, Game Jam,
  Kapanış, Yapılandırma), mobil çekmece, konum çubuğu, 5 adımlı aşama çubuğu.
- Rol bazlı genel bakış: organizatör için "Bekleyen işler", katılımcı/eğitmen/jüri için "Benim durumum" kartları.
- Jüri listesinde kapak görseli ve jürinin kendi ağırlıklı puanı; yönetici listelerinde duyarlı satır düzeni ve Türkçe denetim etiketleri.
- Oyun detay sayfası vitrin düzeni; etkinlik genel bakışında tema renkli animasyonlu piksel banner (`prefers-reduced-motion` ile durur).
- Koyu mod: etkinlik temaları koyu modda site paletine uyar, koyu marka renkleri okunur olacak şekilde otomatik açılır.
- Yükleniyor, hata ve 404 sayfaları; mobil genel site menüsü.

### Başvuru ve seçim
- e-Devlet not dökümünden sınıf, GNO ve bölüm bilgilerinin otomatik okunması (TC kimlik no saklanmaz).
- Otomatik GitHub ve GNO kriterleri, toplu GitHub tarama, programlama dersleri kriteri, kategoriye özel kriterler, puan dökümü.
- Giriş sayfasında tek tıkla demo hesapları (`DEMO_MODE`).

## [0.1.0] — 2026-12-08

### Eklenenler
- Altyapı: Prisma şeması (ilişkisel, indeksli, benzersizlik kısıtları), oturum tabanlı kimlik doğrulama, rol/etkinlik/kaynak
  bazlı yetkilendirme, dosya ve e-posta (outbox) servisleri.
- Tüm modüller: başvuru, seçim, kabul, eğitim, hakediş, yoklama, yaratıcı girdi, takım, Game Jam, oyun teslimi, jüri, duyuru,
  medya, sertifika, sponsor/bütçe, arşiv, raporlar.
- Birim ve entegrasyon testleri; mimari, güvenlik ve test belgeleri; sentetik seed (5 örnek etkinlik).

[1.6.0]: https://github.com/silaispir/baun-gamejam/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/silaispir/baun-gamejam/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/silaispir/baun-gamejam/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/silaispir/baun-gamejam/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/silaispir/baun-gamejam/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/silaispir/baun-gamejam/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/silaispir/baun-gamejam/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/silaispir/baun-gamejam/releases/tag/v0.1.0
