# Arayüz tasarım sistemi

**Yön:** kurumsal-editoryal arayüz + oyun dokusu. Üniversite projesi olarak ciddi ve okunur, Game Jam olarak da kişilikli bir görünüm.

## İlkeler
- **Açık tema varsayılan.** Projeksiyon ve sunumda okunurluk için. Koyu tema, üst bardaki düğmeyle seçilir ve tercih hatırlanır.
- **Gölge yerine çizgi.** 1px kenarlıklar ve küçük köşe yarıçapları (8–14px) kullanılır. Parlama ve degrade efekti yoktur.
- **Gerçek veri, süs değil.** Ana sayfadaki sayılar, takvim ve geri sayım veritabanından gelir.
- **Tek vurgu rengi.** Sinyal turuncusu yalnızca dikkat noktalarında kullanılır: etiket noktası, aktif menü çizgisi, kontenjan sınırı.

## Belirteçler (`src/app/globals.css`)
| Belirteç | Açık | Koyu | Kullanım |
|---|---|---|---|
| `--bg` | #F7F8FA (slate) | #0A0D14 | Sayfa zemini |
| `--fg` | #0F172A (lacivert mürekkep) | #E8ECF3 | Metin, koyu düğme (`btn-ink`) |
| `--brand` | #2540C8 (indigo-lacivert) | #7896FF | Birincil eylem, bağlantı |
| `--accent` | #E06228 (ölçülü turuncu) | #FF8A50 | Vurgu noktaları |

## Tipografi
- **Bricolage Grotesque:** başlıklar.
- **Geist:** gövde metni.
- **Geist Mono:** etiketler (`.eyebrow`), tarih ve sayılar, tablo başlıkları.

Etkinlik temasında seçilen yazı tipi yalnızca o etkinliğin başlıklarına uygulanır, gövde metni tutarlı kalır.

## Durum kutuları
`.alert` + `.alert-warning|success|danger|brand`: ince çerçeve, solda 3px renk şeridi, hafif zemin.

## Bileşenler (`src/components/ui`)
- **`PageHeader`:** etiket + başlık + açıklama; altında ayırıcı çizgi.
- **`Badge dot`:** durum noktalı rozet.
- **`Tabs`:** alt çizgili sekme.
- **`Stat`:** mono etiketli, büyük rakamlı gösterge kartı.
- **`EmptyState`:** noktalı ızgara zeminli boş durum.
- **`Avatar`:** isme göre sabit renk.
- **`LogoMark`:** 3×3 piksel ızgara; bir piksel vurgu renginde.
- **`PixelCover`:** kapak görseli olmayan oyunlar için slug'dan türetilen deterministik piksel kapak.

## Panel navigasyonu

- **İskelet (`PanelShell`)**: solda koyu lacivert (`#0b1120`) yan menü, sağda üst çubuk + içerik. Yan menü `md` (768px) ve üstünde sabit; altında üst çubuktaki ☰ düğmesiyle açılan çekmece (Esc / arka plan tıklamasıyla kapanır).
- **Çalışma alanı seçici**: yan menünün başında; "Genel çalışma alanı" ile kullanıcının etkinlikleri arasında geçiş, her etkinliğin güncel aşaması gösterilir.
- **Süreç grupları**: etkinlik menüsü PDF'teki süreç sırasını izler — Etkinlik → Başvuru ve seçim → Eğitim kampı → Game Jam → Kapanış → Yapılandırma. Gruplar daraltılabilir; yalnızca rolün erişebildiği maddeler listelenir (yetki ayrıca sunucuda denetlenir).
- **Konum çubuğu (breadcrumb)**: Panel › Etkinlik › Sayfa.
- **Aşama çubuğu**: etkinlik sayfalarının üstünde 5 adımlı süreç göstergesi (Başvuru, Seçim, Eğitim kampı, Game Jam, Sonuçlar); mobilde "Aşama n/5" özetine dönüşür.
- **Durum ekranları**: `panel/loading.tsx` iskelet, `panel/error.tsx` güvenli hata + tekrar dene, `not-found.tsx` 404.


## Hareket ve oyun kimliği

**İlke:** oyun hissi vurgu olarak, okunabilirlik pahasına değil. Metinler her zaman sistem fontuyla (Geist / Space Grotesk);
piksel dil yalnızca koyu "oyun ekranı" yüzeylerinde (ana sayfa HUD şeridi, öne çıkan etkinlik kartı, etkinlik banner'ı) kullanılır.

- **Ana sayfa:** gerçek istatistikleri skor tablosu (HUD) gibi gösteren sakin piksel sahne; süreç "5 seviye" olarak, öne çıkan
  etkinliğin aşamasına göre tamamlandı / şu an / kilitli durumları ve dolan ilerleme çubuğuyla.
- **Başarımlar:** katılımcı genel bakışında 10 rozet (takım, yaratıcı girdi, devam koşulu, tam devam, Devlog, ilk sürüm, jüriye hazır,
  oy, ödül, belge). Tamamı veritabanındaki gerçek kayıtlardan hesaplanır; kazanılmayanlar nasıl kazanılacağını ve ilerlemeyi gösterir.
- **Hareket sistemi** (`globals.css`): süreler `--dur-1` 150 ms (renk), `--dur-2` 220 ms (hover), `--dur-3` 420 ms (giriş);
  eğri `--ease-out` (hızlı başlar, yumuşak durur). Yalnızca `transform` ve `opacity` canlandırılır.
  - Sayfa geçişi: `template.tsx` ile içerik 6 px aşağıdan solarak gelir (menü ve başlık sabit kalır).
  - `.lift` kartlar üstüne gelince 3 px yükselir; `.btn` basınca %97'ye küçülür; `.nudge` oklar sağa kayar.
  - `.stagger` liste öğeleri 60 ms arayla, `.reveal` bölümler kaydırınca belirir (destekleyen tarayıcılarda).
  - Açılır menü `.pop-in`, mobil çekmece `.drawer-in`, arka plan `.fade-in`.
- **Erişilebilirlik:** `prefers-reduced-motion: reduce` tercihinde tüm animasyon ve geçişler kapanır (E2E testiyle doğrulanır).
