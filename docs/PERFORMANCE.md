# Performans Testi

Otomatik olarak `npm run test:perf` tarafından üretilir (`scripts/perf.mjs`). Makine okunur çıktı: `tests/perf-report.json`.

- **Tarih:** 2026-12-09 23:44 (UTC)
- **Hedef:** üretim derlemesi (`npm run build && npm start`), SQLite, sentetik seed verisi
- **Yük:** uç nokta başına 200 istek, 20 eş zamanlı bağlantı (uç nokta başına 5 ısınma isteği ölçüme dahil değil)
- **Ortam:** 11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz (16 çekirdek), 16 GB RAM, Node v22.15.0, win32
- **Kabul eşiği:** hata yok ve p95 ≤ 1000 ms → **BAŞARILI**

| Uç nokta | Oturum | p50 (ms) | p95 (ms) | p99 (ms) | En yüksek (ms) | İstek/sn | Hata | Boyut (KB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Ana sayfa | ziyaretçi | 707 | 833 | 850 | 920 | 27.8 | 0 | 248.4 |
| Oyun galerisi | ziyaretçi | 258 | 278 | 306 | 332 | 77.5 | 0 | 70.9 |
| Etkinlik sayfası | ziyaretçi | 345 | 410 | 473 | 493 | 56.6 | 0 | 92.4 |
| Arşiv | ziyaretçi | 210 | 261 | 291 | 305 | 96.6 | 0 | 42.3 |
| Tema API (no-store) | ziyaretçi | 28 | 34 | 35 | 35 | 685.7 | 0 | 0.1 |
| Panel ana sayfa | yönetici | 240 | 259 | 260 | 262 | 82.6 | 0 | 69.2 |
| Etkinlik genel bakış | yönetici | 459 | 523 | 535 | 560 | 43.2 | 0 | 144 |
| Başvuru listesi (sayfalı) | yönetici | 474 | 552 | 577 | 606 | 41.3 | 0 | 152.1 |
| Raporlar (grafikler) | yönetici | 531 | 618 | 673 | 776 | 37.2 | 0 | 173.9 |
| Denetim kayıtları | yönetici | 209 | 229 | 241 | 247 | 95.5 | 0 | 59.8 |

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
