# Performans Testi

Otomatik olarak `npm run test:perf` tarafından üretilir (`scripts/perf.mjs`). Makine okunur çıktı: `tests/perf-report.json`.

- **Tarih:** 2026-12-09 23:00 (UTC)
- **Hedef:** üretim derlemesi (`npm run build && npm start`), SQLite, sentetik seed verisi
- **Yük:** uç nokta başına 200 istek, 20 eş zamanlı bağlantı (uç nokta başına 5 ısınma isteği ölçüme dahil değil)
- **Ortam:** 11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz (16 çekirdek), 16 GB RAM, Node v22.15.0, win32
- **Kabul eşiği:** hata yok ve p95 ≤ 1000 ms → **BAŞARILI**

| Uç nokta | Oturum | p50 (ms) | p95 (ms) | p99 (ms) | En yüksek (ms) | İstek/sn | Hata | Boyut (KB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Ana sayfa | ziyaretçi | 554 | 786 | 835 | 865 | 34.6 | 0 | 224.6 |
| Oyun galerisi | ziyaretçi | 225 | 277 | 278 | 279 | 85.2 | 0 | 70.9 |
| Etkinlik sayfası | ziyaretçi | 298 | 364 | 389 | 450 | 65.3 | 0 | 92.4 |
| Arşiv | ziyaretçi | 173 | 242 | 312 | 313 | 111 | 0 | 42.3 |
| Tema API (no-store) | ziyaretçi | 30 | 34 | 36 | 38 | 640 | 0 | 0.1 |
| Panel ana sayfa | yönetici | 214 | 254 | 265 | 265 | 89.5 | 0 | 69.1 |
| Etkinlik genel bakış | yönetici | 406 | 449 | 491 | 527 | 49.8 | 0 | 144.1 |
| Başvuru listesi (sayfalı) | yönetici | 427 | 500 | 547 | 552 | 46.4 | 0 | 152.1 |
| Raporlar (grafikler) | yönetici | 485 | 551 | 604 | 621 | 40.7 | 0 | 173.9 |
| Denetim kayıtları | yönetici | 190 | 212 | 247 | 263 | 103.7 | 0 | 56.8 |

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
