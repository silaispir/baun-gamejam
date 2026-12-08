# Test Raporu

Çalıştırma: `npm test` (Vitest; her çalıştırmada sıfırlanan ayrı `prisma/test.db`, makine okunur çıktı `tests/report.json`).
Tarih: 2026-12-08 · Sonuç: **22 / 22 başarılı**

## Otomatik testler

| Dosya | Kapsam | Test |
|---|---|---|
| `tests/core.test.ts` | Birim | BAÜN e-posta alan adı doğrulama (alt alan adı hilesi dahil), telefon/öğrenci no/GitHub biçimi, CSV formül enjeksiyonu, dosya adı yol temizliği, e-posta şablonunda HTML escape, hata maskeleme, bozuk yapılandırmada varsayılanlar, geçersiz takım ayarı, etkinlik aşaması hesaplama |
| `tests/db-rules.test.ts` | Entegrasyon (DB) | 01 mükerrer başvuru (kullanıcı + öğrenci no), 05 tek kullanımlık token **eş zamanlı iki istekte** bile bir kez, süresi dolmuş token, 09 mükerrer yoklama, 24 eş zamanlı 5 oyda tek kayıt, 20 yeni tema versiyonu eskisini değiştirmez |
| `tests/business.test.ts` | İş kuralları | 10 takım üretimi (16+8 → 8×(2+1)), yetersiz tasarımcıda üretim reddi, deterministik seed; jüri ağırlıklı puan + eşitlikte halk oyu + taslak inceleme sayılmaz; ZIP path traversal (`../`, mutlak yol, `..\`); **02 son kontenjan için eş zamanlı iki kabulden yalnızca biri**; 04 kabulde e-posta outbox'a yazılır ve kabul kaydı korunur |

## Uçtan uca (tarayıcı) doğrulama — üretim derlemesi (`npm run build && npm start`)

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

| No | Beklenen | Doğrulama |
|---|---|---|
| 01 | Mükerrer başvuru engellenir | db-rules #1 (DB unique) + başvuru action kontrolü |
| 02 | Son kontenjanda iki eş zamanlı kabul kotayı aşmaz | business "son kontenjan" |
| 03 | Önceki ret tanınır | Başvuruda `previouslyRejected`; seed'de 2025 retleri 2027 başvurularında işaretli |
| 04 | E-posta hatasında kabul korunur, tekrar gönderilir | business #04 + outbox yeniden deneme (`MAIL_SIMULATE_FAILURE=1` ile elle) |
| 05 | Geçici kimlik yeniden kullanılamaz | db-rules #5 |
| 06–07 | Başkasının transkriptine / yetkisiz etkinliğe erişim yok | E2E 403 |
| 08–09 | Süresi dolmuş QR ve mükerrer yoklama reddedilir | `joinByQr` süre kontrolü + db-rules #9 |
| 10 | Yetersiz tasarımcıda tutarsız takım yok | business #10 |
| 11 | Tema erken okunamaz | `/api/events/:id/jam-theme` → `theme:null` (`getJamTheme`) |
| 12 | Ayrılan üyenin yetkileri güncellenir | `leftAt` + rol pasif → `requireTeamAccess` reddeder |
| 13 | Süre sonrası teslim engellenir | `deadlineOf` sunucu kontrolü |
| 14 | Başka jürinin puanı değiştirilemez | `juryId` oturumdan; SUBMITTED kilidi |
| 15 | Hatalı ağırlıklar reddedilir | Kriter Zod şeması (ağırlık > 0, min < max) |
| 16–17 | Onaylı hakediş korunur, düzeltme denetlenir | Payout snapshot + `PAYOUT_CORRECTION` audit |
| 18 | Başkasının ücreti okunamaz | `hakedis` yalnızca `userId = me` |
| 19 | Zararlı/izinsiz dosya reddedilir | magic byte + imza taraması + ZIP beyaz listesi |
| 20 | Yeni tema eskiyi etkilemez | db-rules #20 |
| 21 | GitHub kesintisinde sistem çalışır | 5 sn timeout + önbellek + zarif hata |
| 22 | İptal belge geçersiz | E2E 410 + doğrulama sayfası |
| 23 | HTML5 oyun izole | ayrı origin + sandbox iframe + CSP sandbox |
| 24 | Eş zamanlı oylar tutarlı | db-rules #24 |
