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


## Ana sayfa deneyimi

**İlke:** Game Jam ruhu, ürün tanıtımı ciddiyetinde. Oyun karakteri / piksel oyun yok; jam'in kendisi (48 saat, takım, eskizden oyuna)
anlatılır. Tüm metinler okunaklı yazı tiplerinde (Geist / Bricolage Grotesque); animasyonlar sakin ve yalnızca `transform` / `opacity`.

| Bölüm | Ne yapar | Teknik |
| --- | --- | --- |
| **Kahraman** | Başlık, öne çıkan etkinlik kartı (geri sayım, 5 aşama çubuğu), hafif ızgara ve süzülen renk ışıkları. | Saf CSS |
| **Jam stüdyosu** | Örnek bir takımın 48 saati: sahne **eskiz → gri kutu prototip → bitmiş oyun** olarak soldan sağa taranarak dönüşür. Hiyerarşi ve özellik paneli saate göre dolar, takım imleçleri gezinir, "ilk oynanabilir sürüm" gibi bildirimler çıkar, sonunda "v3 jüriye teslim edildi". Alttaki 48 saatlik zaman çizelgesi (Tasarım / Kod / Sanat / Ses izleri) sürüklenerek ya da ok tuşlarıyla sarılır; duraklat / oynat düğmesi vardır. Kaydırınca pencere eğik görünümden düze gelir. | `JamStudio.tsx` — tek rAF döngüsü yalnızca CSS değişkenleri yazar (`--p`, `--h`, `--sk`…); SVG eskiz çizgileri `stroke-dashoffset`, katman geçişleri `clip-path`. Görünmezken ve sekme arkadayken durur. Erişilebilir ad, `role="slider"` (input range) ve `aria-valuetext`. |
| **Kayan şerit** | Anahtar kelimeler sonsuz kayar, üstüne gelince durur. | Saf CSS |
| **Rakamlar** | Gerçek sayılar görünür olunca sayarak gelir. | `CountUp` (IntersectionObserver) — SSR çıktısı gerçek sayıdır |
| **Süreç haritası** | Geniş ekranda bölüm sabitlenir; kaydırdıkça parlayan işaretçi yol boyunca aşamadan aşamaya ilerler, yol çizilir, ilerleme çubuğu dolar, soldaki açıklama ve sağ alttaki örnek ekran değişir. Öne çıkan etkinliğin gerçek aşaması "Şu an" etiketiyle işaretlenir; noktalarla aşamaya atlanır. | `LevelJourney.tsx` — `position: sticky` + kaydırma ilerlemesi, SVG `getPointAtLength`, `stroke-dashoffset`. Küçük ekranda ve hareketi azalt tercihinde dikey zaman çizelgesi. |
| **Roller** | Katılımcı / organizatör / eğitmen / jüri ekranlarının canlı önizlemesi; sekmeler kendiliğinden ilerler, üstüne gelince durur. | ARIA sekme deseni (ok tuşları), örnek veriler |
| **Özellikler** | Transkript okuma, süreli QR, tarayıcıda oyun, ağırlıklı jüri, doğrulanabilir belge, dengeli takım, etkinlik teması — her kutu kendi küçük canlandırmasıyla; imleci izleyen ışık. | Saf CSS + `Spotlight` |
| **Etkinlikler / Oyunlar** | Satır yükselir, renk şeridi çizilir; oyun kartları imlece göre 3B eğilir ve parlar. | `Tilt`, `Reveal` |
| **SSS** | Öne çıkan etkinliğin SSS'si + platform soruları; akıcı aç/kapa. | `grid-template-rows` geçişi |
| **Kapanış** | Koyu panel, ızgara, çevresinde süzülen takım rolleri (Programcı, Tasarımcı, Sanatçı, Ses). | Saf CSS |

**Örnek ekranlardaki veriler** (örnek proje "Saat Kulesi", örnek tema "Zaman döngüsü", takım baş harfleri, GNO 3,21 vb.) tamamen sentetiktir; gerçek kişi bilgisi içermez.

## Etkinlik ve oyun görselleri

- **Etkinlik banner'ı** (`EventStage`): kapak görseli yoksa etkinlik temasının renkleriyle "48 saat" kadranı — 48 saat çentikli halka,
  dönen geri sayım yayı ve yörüngede dolaşan dört takım rolü noktası. Saf SVG + CSS, istemci JS yok.
- **Oyun kapağı** (`CoverArt`): kapak yüklenmemiş oyunlara slug'dan türetilen katmanlı vektör manzara (gökyüzü gradyanı, güneş/ay,
  üç tepe katmanı, çam silüetleri). Aynı oyun her zaman aynı kapağı alır.
- **Jam stüdyosu örnek oyunu:** alacakaranlıkta saat kulesi, ışık hüzmeleri, yüzen adalar, kum saatleri, ateş böcekleri ve
  fenerli gezgin; oyun arayüzündeki sayaç zaman çizelgesine göre dolar.

## Hareket sistemi

- Süreler `--dur-1` 150 ms (renk), `--dur-2` 220 ms (hover), `--dur-3` 420 ms (giriş); eğri `--ease-out` (hızlı başlar, yumuşak durur).
  Yalnızca `transform` ve `opacity` canlandırılır (yerleşimi zorlamaz).
- **Sayfa geçişi:** `template.tsx` ile içerik 6 px aşağıdan solarak gelir; başlık ve menü sabit kalır.
- **Kaydırınca belirme:** `Reveal` bileşeni (IntersectionObserver). Gizleme yalnızca `<html class="js">` varken uygulanır — JS kapalıysa içerik görünür kalır.
- **Etkileşim:** `.lift` kartlar yükselir, `.btn` basınca %97'ye küçülür, `.nudge` oklar kayar, menü bağlantılarının alt çizgisi soldan çizilir,
  birincil düğme imleci hafifçe izler (`Magnetic`), sayfa üstünde okuma ilerlemesi çubuğu, kaydırınca başlık gölgelenir.
- **Erişilebilirlik:** `prefers-reduced-motion: reduce` tercihinde tüm animasyonlar kapanır, sabitlenen harita dikey listeye döner,
  jam stüdyosu kendiliğinden oynamaz, doğrudan bitmiş oyunu gösterir (E2E testiyle doğrulanır). Zaman çizelgesi klavyeyle (← → Home End) sarılır.
