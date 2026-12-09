# Performans Testi

Otomatik olarak `npm run test:perf` tarafından üretilir (`scripts/perf.mjs`). Makine okunur çıktı: `tests/perf-report.json`.

- **Tarih:** 2026-12-09 21:33 (UTC)
- **Hedef:** üretim derlemesi (`npm run build && npm start`), SQLite, sentetik seed verisi
- **Yük:** uç nokta başına 200 istek, 20 eş zamanlı bağlantı (uç nokta başına 5 ısınma isteği ölçüme dahil değil)
- **Ortam:** 11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz (16 çekirdek), 16 GB RAM, Node v22.15.0, win32
- **Kabul eşiği:** hata yok ve p95 ≤ 1000 ms → **BAŞARILI**

| Uç nokta | Oturum | p50 (ms) | p95 (ms) | p99 (ms) | En yüksek (ms) | İstek/sn | Hata | Boyut (KB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Ana sayfa | ziyaretçi | 366 | 465 | 469 | 471 | 53.9 | 0 | 94.4 |
| Oyun galerisi | ziyaretçi | 267 | 332 | 395 | 442 | 74.1 | 0 | 67.8 |
| Etkinlik sayfası | ziyaretçi | 333 | 422 | 424 | 471 | 58.5 | 0 | 90.5 |
| Arşiv | ziyaretçi | 187 | 210 | 243 | 273 | 106.3 | 0 | 40.4 |
| Tema API (no-store) | ziyaretçi | 25 | 27 | 27 | 27 | 801.5 | 0 | 0.1 |
| Panel ana sayfa | yönetici | 257 | 276 | 282 | 300 | 76.8 | 0 | 68.5 |
| Etkinlik genel bakış | yönetici | 490 | 570 | 592 | 650 | 40.5 | 0 | 145 |
| Başvuru listesi (sayfalı) | yönetici | 493 | 575 | 592 | 684 | 40.2 | 0 | 151.7 |
| Raporlar (grafikler) | yönetici | 657 | 786 | 828 | 843 | 30.5 | 0 | 173.5 |
| Denetim kayıtları | yönetici | 320 | 410 | 411 | 413 | 60.3 | 0 | 86.7 |

## Yorum ve uygulanan optimizasyonlar

- Liste sayfaları (başvurular, kullanıcılar, denetim, oyunlar) **sunucu tarafında sayfalanır, filtrelenir ve sıralanır**; tek istekte tüm tablo çekilmez.
- Sorgularda yalnızca gereken alanlar `select` ile seçilir; sık filtrelenen sütunlarda indeksler vardır (`prisma/schema.prisma`).
- Bağımsız sorgular `Promise.all` ile paralel çalışır; GitHub API yanıtları önbelleğe alınır (5 sn zaman aşımı).
- Görseller boyut sınırıyla yüklenir; galeri ve ekran görüntüleri `loading="lazy"` ile gecikmeli yüklenir.
- Tema API'si bilerek `no-store`: yarışma teması açıklanma anına kadar önbellekten sızmamalıdır.
- **Eş zamanlılık doğruluğu** ayrıca `npm test` içinde ölçülür: son kontenjan için iki eş zamanlı kabul, eş zamanlı 5 oy,
  tek kullanımlık token'ın eş zamanlı iki kullanımı (bkz. `docs/TEST_REPORT.md`).

## Sınırlılıklar

Ölçüm tek makinede, istemci ve sunucu aynı bilgisayarda çalışırken yapılmıştır; ağ gecikmesi içermez.
SQLite tek yazıcılıdır; yüksek eş zamanlı yazma yükü için üretimde PostgreSQL önerilir (README › Canlıya alma).
