# Sürüm Notları

Biçim [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) esinlidir; sürümler [Anlamsal Sürümleme](https://semver.org/lang/tr/) ile numaralanır.
Her sürüm git'te `vX.Y.Z` etiketiyle işaretlidir.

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

[1.1.0]: https://github.com/silaispir/baun-gamejam/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/silaispir/baun-gamejam/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/silaispir/baun-gamejam/releases/tag/v0.1.0
