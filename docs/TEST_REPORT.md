# Test Raporu

Tarih: 2026-12-25 · Sonuç: **64 / 64 birim+entegrasyon**, **31 / 31 uçtan uca**, **performans eşiği karşılandı**

| Katman | Komut | Araç | Sonuç | Makine okunur çıktı |
|---|---|---|---|---|
| Birim + entegrasyon | `npm test` | Vitest, her çalıştırmada sıfırlanan ayrı `prisma/test.db` | 64 / 64 | `tests/report.json` |
| Uçtan uca (tarayıcı) | `npm run build && npm run test:e2e` | Playwright + kurulu Chrome, ayrı `prisma/e2e.db` (her çalıştırmada sıfırdan sentetik seed, port 3100) | 31 / 31 | `e2e/report.json` |
| Performans | `npm start` açıkken `npm run test:perf` | `scripts/perf.mjs` (10 uç nokta × 200 istek, 20 eş zamanlı) | Hata 0, tümü p95 ≤ 1000 ms | `tests/perf-report.json`, ayrıntı: [PERFORMANCE.md](PERFORMANCE.md) |

Testler gerçek öğrenci verisi kullanmaz: transkript testleri PDF'i test içinde sentetik olarak üretir, seed tamamen sentetiktir.

## Birim ve entegrasyon testleri (`tests/`)

| Dosya | Kapsam | Test |
|---|---|---|
| `tests/core.test.ts` | Birim | BAÜN e-posta alan adı doğrulama (alt alan adı hilesi dahil), telefon/öğrenci no/GitHub biçimi, CSV formül enjeksiyonu, dosya adı yol temizliği, e-posta şablonunda HTML escape, hata maskeleme, bozuk yapılandırmada varsayılanlar, geçersiz takım ayarı, etkinlik aşaması hesaplama (9) |
| `tests/db-rules.test.ts` | Entegrasyon (DB) | 01 mükerrer başvuru (kullanıcı + öğrenci no), 05 tek kullanımlık token **eş zamanlı iki istekte** bile bir kez, süresi dolmuş token, 09 mükerrer yoklama, 24 eş zamanlı 5 oyda tek kayıt, 20 yeni tema versiyonu eskisini değiştirmez (6) |
| `tests/business.test.ts` | İş kuralları | 10 takım üretimi (16+8 → 8×(2+1)), yetersiz tasarımcıda üretim reddi, deterministik seed; jüri ağırlıklı puan + eşitlikte halk oyu + taslak inceleme sayılmaz; ZIP path traversal (`../`, mutlak yol, `..\`); **02 son kontenjan için eş zamanlı iki kabulden yalnızca biri**; 04 kabulde e-posta outbox'a yazılır ve kabul kaydı korunur (7) |
| `tests/privacy.test.ts` | Kişisel veri + dosya | Büyük fotoğraf 1920 px'e küçültülür, WebP'ye çevrilir ve **EXIF/konum meta verisi silinir** · küçük görsel büyütülmez · imzası doğru ama bozuk görsel reddedilir · **saklama politikası**: süresi dolan arşiv etkinliğinin transkriptleri silinir, ayrıştırılmış veri temizlenir, başvuru kaydı korunur; süresi dolmamış etkinlik ve hâlâ kullanılan paylaşılan dosya silinmez |
| `tests/transcript.test.ts` | Birim + dosya | Not dökümünden kimlik/akademik bilgi/GNO okuma (**TC kimlik no saklanmaz**), ders satırları ve tekrar edilen dersler, AKTS ağırlıklı programlama puanı, başka üniversite/sahte belge reddi, aktif olmayan/hazırlık öğrencisi reddi, sentetik PDF'ten uçtan uca okuma (7) |
| `tests/auto-score.test.ts` | Birim | Aday değerlendirme otomatik kriterleri: GitHub puanı, GNO→100 ölçeği, programlama dersleri puanı, kategoriye özel kriterler (4) |

## Otomatik uçtan uca testler (`e2e/`, Playwright)

| Dosya | Senaryo |
|---|---|
| `genel-site.spec.ts` | Ana sayfa etkinlik ve oyunları listeler · Başvur düğmesi girişe yönlendirir ve `next` ile geri döner · oturumsuz `/panel` girişe yönlenir · tamamlanan etkinlik sonuçları ve arşiv sayfası · Türkçe 404 (HTTP 404) · **22** geçerli / iptal / olmayan belge doğrulama; iptal belgenin PDF'i oturumsuz **401**, yetkiliye **410** · güvenlik başlıkları (nosniff, X-Frame-Options, Referrer-Policy, HSTS) |
| `kimlik-yetki.spec.ts` | Hatalı şifre genel mesajla reddedilir · giriş/çıkış, çıkıştan sonra panel kapanır · **06–07** katılımcı 5 organizatör sayfasında `yetkisiz=1` uyarısına düşer · katılımcı başvuru CSV API'si **403** · **11** yarışma teması açıklanmadan `theme: null` · **18** eğitmen yalnızca kendi hakedişini görür, ücret yönetimine giremez · yönetici kullanıcı/denetim sayfalarını görür, organizatör göremez |
| `arayuz.spec.ts` | Koyu tema seçimi uygulanır ve yenilemede korunur · mobilde (375 px) üst menü açılır, bağlantı çalışır · mobil panel çekmecesi açılır, **Esc** ile kapanır · mobil devam durumu sayfasında yatay taşma yok · klavyeyle (Tab/Enter) giriş · katılımcı başarımları gerçek veriden · ana sayfa süreç haritası kaydırdıkça ilerler (1. → 3. aşama) ve şu anki aşamayı işaretler · kampüsün saati klavyeyle sarılır ve durdurulur · jam masasında çizilen bölüm prototipte ve oyunda oynanır, telefonda ekrandaki düğmelerle, bilgisayarda klavyeyle oynanır · üst menü 1024–1280 px arasında tek satırda kalır · binadaki odalar seçilir · rol sekmeleri ok tuşlarıyla değişir · SSS açılıp kapanır (aria-expanded) · **hareketi azalt** tercihinde animasyonlar kapanır ve tanıtım kendiliğinden oynamaz |

## Ek elle yapılan tarayıcı doğrulamaları — üretim derlemesi (`npm run build && npm start`)

| Senaryo | Sonuç |
|---|---|
| Admin oturumu ile 5 etkinlik × 38 bölüm/sekme + 22 genel/panel sayfası (212 URL) | Tümü 200, sunucu hatası yok |
| CSV/PDF dışa aktarma uçları (başvuru, hakediş, bütçe, 6 rapor türü, özet PDF) | 200 |
| Sertifika PDF (geçerli) / iptal edilmiş sertifika PDF | 200 `application/pdf` / **410** |
| Belge doğrulama sayfası (geçerli / iptal) | Doğru durum gösteriliyor |
| 06 Katılımcı başka öğrencinin transkriptini dosya kimliğiyle ister | **403** |
| 06 Katılımcı organizatör başvuru detayını URL ile açar | Erişim yok, veri yok |
| Katılımcı 5 etkinlikte ücret/seçim/başvuru/rapor sayfaları | Hiçbirinde veri sızıntısı yok |
| Katılımcı başvuru CSV dışa aktarma | **403** |
| Katılımcı takım çalışma alanında Devlog yayınlar | Kaydedildi, listede görünüyor |

## Kritik kabul testleri eşlemesi

"kabul" = `tests/kabul.test.ts` (gerçek sunucu fonksiyonları ve rota işleyicileri test veritabanında çağrılır).

| No | Beklenen | Doğrulama |
|---|---|---|
| 01 | Mükerrer başvuru engellenir | db-rules #1 (DB unique) + kabul #01 (`submitApplication`) |
| 02 | Son kontenjanda iki eş zamanlı kabul kotayı aşmaz | business "son kontenjan" |
| 03 | Önceki ret tanınır | kabul #03 (hesap ve öğrenci no üzerinden `previouslyRejected`) |
| 04 | E-posta hatasında kabul korunur, tekrar gönderilir | business #04 + kabul #04 (`processOutbox` yeniden deneme) |
| 05 | Geçici kimlik yeniden kullanılamaz | db-rules #5 |
| 06–07 | Başkasının transkriptine / yetkisiz etkinliğe erişim yok | kabul #06 (`/api/files/[id]` GET) + Playwright `kimlik-yetki.spec.ts` |
| 08–09 | Süresi dolmuş QR ve mükerrer yoklama reddedilir | kabul #08, #09 (`joinByQr`, eş zamanlı dahil) + db-rules #9 |
| 10 | Yetersiz tasarımcıda tutarsız takım yok | business #10 |
| 11 | Tema erken okunamaz | Playwright: `/api/events/:id/jam-theme` → `theme:null` (`getJamTheme`) |
| 12 | Ayrılan üyenin yetkileri güncellenir | kabul #12 (`memberLeft` → `requireTeamAccess` reddeder) |
| 13 | Süre sonrası teslim engellenir | kabul #13 (yükleme, düzenleme, kesin sürüm; 2 test) |
| 14 | Başka jürinin puanı değiştirilemez | kabul #14 (`saveReview`; SUBMITTED kilidi) |
| 15 | Hatalı ağırlıklar reddedilir | kabul #15 (jüri ve seçim kriterleri) |
| 16–17 | Onaylı hakediş korunur, düzeltme denetlenir | kabul #16, #17 (tarife değişimi + `AuditLog`) |
| 18 | Başkasının ücreti okunamaz | `hakedis` yalnızca `userId = me`; Playwright eğitmen senaryosu |
| 19 | Zararlı/izinsiz dosya reddedilir | kabul #19 (`saveUpload`, oyun paketi, `extractHtml5`; 3 test) |
| 20 | Yeni tema eskiyi etkilemez | db-rules #20 |
| 21 | GitHub kesintisinde sistem çalışır | kabul #21 (ağ hatası / 500, önbellek korunur) |
| 22 | İptal belge geçersiz | Playwright: doğrulama sayfası + PDF 410 |
| 23 | HTML5 oyun izole | kabul #23 (`/play` yanıtında sandbox CSP) + ayrı origin, sandbox iframe |
| 24 | Eş zamanlı oylar tutarlı | db-rules #24 + kabul #24 (`castVote` eş zamanlı; 2 test) |
