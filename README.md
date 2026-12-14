# BAÜN Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu

Balıkesir Üniversitesi bünyesinde düzenlenen oyun geliştirme kampı ve Game Jam etkinliklerini **başvurudan arşive** kadar yöneten, yıllar boyunca yeniden kullanılabilir, yapılandırılabilir web uygulaması.
*İleri İnternet Programlama — Dönem Projesi*

**Canlı:** https://baun-gamejam.onrender.com — giriş sayfasındaki demo düğmeleriyle her rol tek tıkla denenebilir (ücretsiz plan: 15 dk boşta kalınca uyur, ilk açılış ~1 dk sürebilir).

## Özellikler (modüller)

| # | Modül | Öne çıkanlar |
|---|---|---|
| 01 | Kullanıcı ve yetki | 8 rol, etkinlik bazlı çoklu rol, çoklu organizatör, hesap etkinleştir/pasifleştir, şifre değiştir/sıfırla, oturum iptali |
| 02 | Etkinlik ve tema | Taslak/yayın/arşiv, aynı yılda çoklu etkinlik, önceki etkinlikten kopyalama, **versiyonlu tema** (logo, kapak, renk, font, düzen), SSS, sponsor, geri sayım, yayın önizlemesi |
| 03 | Başvuru | Yalnızca doğrulanmış BAÜN e-postası, transkript (PDF ≤10 MB, içerik kontrolü), dinamik alanlar/zorunluluklar, mükerrer engeli, süre içinde güncelleme, e-posta |
| 04 | Değerlendirme ve seçim | Filtreleme, transkript inceleme, GitHub API özeti, bağımsız organizatör puanları + özel notlar, dinamik ağırlıklı kriterler, 2./3. sınıf ve önceki ret önceliği, asil/yedek, gerekçeli manuel seçim, CSV |
| 05 | Kabul ve onay | Kontenjan korumalı transaction, onay son tarihi, süresi dolan davetler, yedekten davet, e-posta outbox + yeniden deneme |
| 06 | Eğitim kampı | Takvim, çoklu eğitmen, değişiklik bildirimi, materyal (not/sunum/PDF/kod/video/bağlantı), soru-cevap, değerlendirme |
| 07 | Ücret / hakediş | Kişi ve oturum bazlı tarifeler, gerçekleşen süre onayı, otomatik hesap, snapshot ile korunan onaylı hakediş, düzeltme denetimi, rapor |
| 08 | Yoklama | Süreli QR + manuel, mükerrer engeli, geç/mazeretli, yapılandırılabilir eşik, uyarılar, değişiklik geçmişi |
| 09 | Yaratıcı girdiler | 2 kavram, 2 renk, 1 cümle (yapılandırılabilir), takım kurulana kadar gizli |
| 10 | Takım oluşturma | Kural tabanlı dengeli rastgele atama, ön izleme, yeniden oluşturma, gerekçeli değişiklik, geçmiş |
| 11 | Game Jam | Zamanında otomatik tema açıklama (erken erişim yok), geri sayım, süre uzatma, görevler, devlog, destek talepleri, izleme |
| 12 | Oyun teslimi | Sürümlü teslim, son tarih kontrolü, kesin sürüm, organizatör onayıyla yayın, **izole HTML5 oynatma** |
| 13 | Jüri | Dinamik kriterler/ağırlıklar, taslak/gönderim, korunan değerlendirmeler, eşitlik kuralları, ödüller, planlı sonuç açıklama, halkın favorisi |
| 14 | Duyuru ve bildirim | Rol bazlı, planlı yayın, uygulama içi + e-posta, okunma durumu, şablonlar, hatırlatmalar |
| 15 | Medya | Fotoğraf/video, beğeni, yorum, etiket, bildir/moderasyon, albüm, canlı duvar, **görsel optimizasyonu** (WebP, en fazla 1920 px, EXIF/konum silme) |
| 16 | Sertifika | Koşula bağlı otomatik tanımlama, PDF (Türkçe font), QR doğrulama, iptal |
| 17 | Sponsor ve bütçe | Nakdi/ayni destek, gelir/gider, otomatik eğitmen maliyeti, envanter, **takım çalışma alanı tahsisi**, ikram, görev dağılımı |
| 18 | Arşiv | Kendi temasını koruyan kalıcı sayfalar, kişisel veri içermez, yıla göre arama |
| 19 | Raporlar | Grafikler, filtreler, yıllar arası karşılaştırma, CSV ve PDF |
| 24 | Kişisel veri | Yetki kontrollü transkript erişimi, **yapılandırılabilir saklama süresi ve onaylı transkript temizliği** (Veri saklama ekranı) |

## Hızlı başlangıç

Gereksinim: Node.js 20+.

```powershell
npm install
copy .env.example .env      # SESSION_SECRET'ı uzun rastgele bir değerle değiştirin
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Uygulama: http://localhost:3000 — HTML5 oyunlar izolasyon için `GAME_ORIGIN` (varsayılan http://127.0.0.1:3000) üzerinden yüklenir.

### Demo hesaplar (sentetik veri, şifre: `Demo12345!`)

| Rol | E-posta |
|---|---|
| Sistem yöneticisi | admin@balikesir.edu.tr |
| Organizatör | organizator@balikesir.edu.tr |
| Eğitmen | egitmen@balikesir.edu.tr |
| Yardımcı eğitmen | yardimci@balikesir.edu.tr |
| Jüri | juri@example.com |
| Katılımcı (Jam aşamasındaki etkinlik) | katilimci@ogr.balikesir.edu.tr |
| Başvuru sahibi | ogrenci@ogr.balikesir.edu.tr |

### Örnek etkinlikler
1. **Bahar Game Jam 2027** — başvurular açık
2. **Kış Kampı & Game Jam 2026** — Game Jam aşamasında (eğitimler, yoklama, takımlar, teslimler)
3. **BAÜN Game Jam 2025** — tamamlanmış (sonuçlar, ödüller, sertifikalar)
4. **BAÜN Game Jam 2024** — arşivlenmiş
5. **Yaz Oyun Okulu 2027** — taslak (yayın önizlemesi)

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build && npm start` | Üretim derlemesi |
| `npm test` | Birim + entegrasyon testleri (ayrı `test.db`, JSON rapor: `tests/report.json`) |
| `npm run build && npm run test:e2e` | Playwright uçtan uca testleri (kurulu Chrome, ayrı `e2e.db`, port 3100) |
| `npm run test:perf` | Ölçümlü performans testi (`npm start` açıkken) → `docs/PERFORMANCE.md` |
| `npm run typecheck` | TypeScript kontrolü |
| `npm run db:seed` | Sentetik demo verisi |
| `npm run backup` / `npm run backup -- --restore backups/<klasör>` | Yedekleme / geri yükleme (SQLite; ayrıntı aşağıda) |

## Zamanlanmış işler

Planlı duyuruların yayını, e-posta kuyruğunun yeniden denemeleri ve süresi dolan davetlerin işlenip sıradaki yedeğin çağrılması kullanıcı sayfa açmasa da çalışır (`src/server/cron.ts`):

- **Süreç içi zamanlayıcı** — sunucu açıldığında kendiliğinden başlar (`src/instrumentation.ts`) ve `CRON_INTERVAL_MIN` dakikada bir (varsayılan 5; `0` = kapalı) çalışır. Ek kurulum gerekmez.
- **Harici tetikleyici** — `GET`/`POST /api/cron`, `Authorization: Bearer <CRON_SECRET>` başlığıyla. Uyuyan (Render ücretsiz plan) veya birden çok kopya çalışan barındırmada önerilir; işler idempotent olduğundan ikisi birlikte kullanılabilir.

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<alan-adı>/api/cron
```

`CRON_SECRET` boşsa uç nokta kapalıdır (401). Yanıt, işlenen kayıt sayılarını JSON olarak döndürür. Tüm uç noktalar: [docs/ARCHITECTURE.md § 6](docs/ARCHITECTURE.md).

## Yedekleme ve geri yükleme

Yedeklenecek iki şey vardır: **veritabanı** ve **`storage/`** klasörü (transkriptler, materyaller, oyun paketleri, medya). İkisi birlikte, aynı anda alınmalıdır.

**Geliştirme / tek sunucu (SQLite)** — `scripts/backup.ts`:

```powershell
npm run backup                                   # backups/<zaman damgası>/ → db.sqlite + storage/ + manifest.json
npm run backup -- --restore backups/<klasör>     # geri yükleme (önce uygulamayı durdurun)
```

**Üretim (PostgreSQL)** — `pg_dump` / `pg_restore` (istemci sürümü sunucu sürümünden eski olmamalı):

```bash
# Yedek: özel (sıkıştırılmış) biçim + dosyalar
pg_dump -Fc --no-owner --no-acl "$DATABASE_URL" > gamejam-$(date +%F).dump
tar -czf storage-$(date +%F).tar.gz storage/

# Geri yükleme (uygulama durdurulmuş olmalı): mevcut nesneleri silip yedekten kurar
pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" gamejam-2026-12-14.dump
tar -xzf storage-2026-12-14.tar.gz
npx prisma migrate deploy --schema prisma/postgres/schema.prisma   # yedekten sonra eklenen migrasyonlar varsa uygular
```

- Render: `DATABASE_URL` olarak veritabanının **External Database URL** değerini kullanın (panel › veritabanı › Connections). Ücretli planlarda Render ayrıca günlük otomatik yedek ve zamana dönüş (PITR) sunar.
- Düzenli yedek için aynı komutları sistem cron'una / zamanlanmış göreve bağlayın ve dökümü sunucu dışında saklayın; geri yüklemeyi ayrı bir veritabanında periyodik olarak deneyin.
- Yedekler kişisel veri (transkript, iletişim bilgisi) içerir: şifreli saklayın, saklama süresi politikasını (Sistem yönetimi › Veri saklama) yedeklere de uygulayın.

## Canlıya alma (üretim) — Render

Canlı adres: **https://baun-gamejam.onrender.com** (Render, Frankfurt · web servisi + PostgreSQL)

Depo kökündeki [`render.yaml`](render.yaml) bir Render Blueprint'idir: web servisi (Node 20) ve PostgreSQL veritabanı birlikte, Frankfurt bölgesinde oluşturulur.

1. Render hesabında **New → Blueprint** → bu GitHub deposunu seçin → **Apply**.
2. Render şunları otomatik yapar:
   - Derleme: `npm ci && npm run build:render` (PostgreSQL şemasını üretir, Prisma istemcisini PostgreSQL için oluşturur, `next build`)
   - Başlatma: `npm run start:render` → `prisma migrate deploy` (PostgreSQL migrasyonları, `prisma/postgres/migrations`) → `prisma/boot.ts` → `next start`
   - `SESSION_SECRET` ve `CRON_SECRET` Render tarafından rastgele üretilir; `DATABASE_URL` veritabanından bağlanır. Depoda gizli bilgi yoktur.
   - HTTPS ve TLS sertifikası Render tarafından sağlanır; `APP_URL` verilmezse Render'ın `RENDER_EXTERNAL_URL` değeri kullanılır.
3. İlk açılışta veritabanı boş olduğu için `prisma/boot.ts` sentetik demo verisini yükler (5 örnek etkinlik, demo hesaplar).
4. `master` dalına her push otomatik yeniden dağıtım başlatır.

**Veritabanı sağlayıcısı:** Geliştirme SQLite (`prisma/schema.prisma`), üretim PostgreSQL. Tek kaynak şema korunur: `npm run db:pg-schema` PostgreSQL şemasını üretir.
Şema değiştiğinde PostgreSQL migrasyonu: `npx prisma migrate diff --from-schema-datamodel <eski> --to-schema-datamodel prisma/postgres/schema.prisma --script`.
Üretim provası yerelde yapılabilir (Docker): `TEST_DATABASE_URL=postgresql://… npm test` ve sunucu açıkken `E2E_BASE_URL=http://… npm run test:e2e`.

**Ücretsiz plan sınırlılıkları** (bilinçli tercih, sunum/değerlendirme ortamı):
- Servis 15 dakika istek almazsa uyur; ilk istek ~1 dakika sürebilir. Uyurken süreç içi zamanlayıcı da durur: planlı duyuruların tam zamanında çıkması için `/api/cron`'u harici bir zamanlayıcıyla (GitHub Actions, cron-job.org; ücretli planda `render.yaml`'daki Cron Job) tetikleyin.
- Kalıcı disk yoktur: kullanıcıların sonradan yüklediği dosyalar (transkript, oyun ZIP'i, medya) yeniden başlatmada silinir.
  Veritabanı kayıtları kalıcıdır; sentetik demo transkriptleri her açılışta `prisma/boot.ts` tarafından kayıtlı verilerden yeniden üretilir.
- Ücretsiz PostgreSQL 30 gün sonra sona erer; yeni veritabanı oluşturulup servis yeniden başlatılınca demo verisi kendiliğinden yüklenir.
- Tek alan adı olduğundan `GAME_ORIGIN` ayrı değildir; HTML5 oyunlar yine `sandbox="allow-scripts"` (allow-same-origin yok) iframe ve
  `CSP: sandbox` başlığıyla opak origin'de çalışır, oturum çerezine erişemez. Kalıcı üretimde ayrı alt alan adı önerilir.
- Ücretli plana geçişte: web servisine disk ekleyip `storage/` klasörüne bağlayın, `GAME_ORIGIN` için ayrı bir alan adı tanımlayın.

**Başka bir sunucuda:** `npm run build:render` ve `npm run start:render` herhangi bir Node 20 + PostgreSQL ortamında aynı şekilde çalışır;
HTTPS için ters vekil (Caddy/Nginx) kullanın ve `storage/` klasörünü kalıcı diske bağlayın.

## Belgeler
- [Mimari, veri modeli, ER diyagramı, yetki matrisi](docs/ARCHITECTURE.md)
- [Güvenlik ve tehdit analizi](docs/SECURITY.md)
- [Test raporu](docs/TEST_REPORT.md)
- [Performans testi](docs/PERFORMANCE.md)
- [Sürüm notları](CHANGELOG.md)
- [Kod kuralları](docs/CONVENTIONS.md)

## Bilinen sınırlılıklar
- OBS entegrasyonu yoktur (şartname gereği varsayılmaz): öğrencilik durumu üniversite e-postası doğrulaması + organizatörün transkript incelemesiyle ("öğrenci durumu doğrulandı") teyit edilir.
- Başvuru için önce hesap gerekir; kabul edilen başvuru sahibinin mevcut hesabı katılım onayıyla **katılımcı** rolüne yükseltilir. Harici personel (eğitmen/jüri) hesapları süreli aktivasyon bağlantısıyla açılır.
- Zararlı dosya kontrolü imza/sezgisel düzeydedir; üretimde ClamAV gibi bir tarayıcı eklenmesi önerilir.
- Render ücretsiz planı: uyuma, kalıcı disk olmaması ve 30 günlük veritabanı (ayrıntı: Canlıya alma bölümü).
- Geliştirmede SMTP yoksa e-postalar gönderilmiş sayılır (JSON transport) ve içerikleri yönetim panelindeki e-posta kuyruğundan görülebilir.
