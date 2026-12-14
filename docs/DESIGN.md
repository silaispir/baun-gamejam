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

- **Kimlik:** panel de genel siteyle aynı dünyadadır (`.panel-world`): kâğıt zemin, mürekkep ana renk, mercan vurgu, hap düğmeler. Izgaradaki kartlar sırayla yükselir, ilerleme çubukları dolarak gelir, yan menü bağlantıları sırayla belirir.
- **Panel ana sayfası:** mürekkep karşılama alanı (kelime kelime yükselen selamlama, rol etiketleri, sayarak gelen rakamlar, 3B jam küpü), mercan "sıradaki adım" kartı (en acil iş: davet onayı, e-posta doğrulama, bildirim, çalışma alanı ya da başvuru), etkinlik temasının rengini taşıyan çalışma alanı kartları (beş aşama sırayla dolar) ve geri sayımlı açık başvurular.
- **Panel sayfa düzeni:** her sayfa tek bir mürekkep panelle (`.ink-panel`: sayfanın en önemli durumu, büyük rakamlar, geri sayım) açılır; altında numaralı bölüm başlıkları (`.sec-head`), asimetrik ızgaralar, zaman çizgileri (`.tl`), karolar (`.tile`), kanban sütunları (`.kan-col`) ve en fazla bir mercan eylem kartı (`.next-card`) yer alır. Sayfa başlığı yükselerek gelir, altındaki mercan çizgi çizilir; gösterge rakamları sayarak gelir; sekmeler hap biçimindedir.
- **İskelet (`PanelShell`)**: solda mürekkep (`#14110f`, noktalı) yan menü, sağda üst çubuk + içerik. Yan menü `md` (768px) ve üstünde sabit; altında üst çubuktaki ☰ düğmesiyle açılan çekmece (Esc / arka plan tıklamasıyla kapanır).
- **Çalışma alanı seçici**: yan menünün başında; "Genel çalışma alanı" ile kullanıcının etkinlikleri arasında geçiş, her etkinliğin güncel aşaması gösterilir.
- **Süreç grupları**: etkinlik menüsü PDF'teki süreç sırasını izler — Etkinlik → Başvuru ve seçim → Eğitim kampı → Game Jam → Kapanış → Yapılandırma. Gruplar daraltılabilir; yalnızca rolün erişebildiği maddeler listelenir (yetki ayrıca sunucuda denetlenir).
- **Konum çubuğu (breadcrumb)**: Panel › Etkinlik › Sayfa.
- **Aşama çubuğu**: etkinlik sayfalarının üstünde 5 adımlı süreç göstergesi (Başvuru, Seçim, Eğitim kampı, Game Jam, Sonuçlar); mobilde "Aşama n/5" özetine dönüşür.
- **Durum ekranları**: `panel/loading.tsx` iskelet, `panel/error.tsx` güvenli hata + tekrar dene, `not-found.tsx` 404.


## Genel site — "eskiz defteri"

**Fikir:** jam bir eskiz defteri gibi anlatılır: noktalı kâğıt zemin, mürekkep başlıklar, önemli kelimelerin altında mercan fosforlu kalem
çizgisi ve kaydırdıkça devrilen bir 3B "jam küpü". Tüm genel sayfalar (ana sayfa, etkinlik, oyunlar, arşiv, belge doğrulama) ve giriş /
kayıt sayfaları bu dünyadadır (`.sketch`); panel kurumsal tasarım sisteminde kalır. `.sketch` içinde ana renk mürekkep, vurgu mercandır;
kartlar 16–20 px köşeli kâğıt kart, birincil düğmeler hap biçimlidir.

| Belirteç | Açık | Koyu | Kullanım |
|---|---|---|---|
| `--paper` | #FBFBF9 | #0C0D11 | Zemin (22 px nokta ızgara) |
| `--coral` | #EC624A | #F27058 | Fosforlu kalem, küp yüzü, ilerleme çizgisi, kapanış paneli |
| `--coral-deep` | #B23A22 | #FFA08C | Mercan zemin üstündeki etiket metni |
| `--mark-ink` | #14110F | #14110F | Mercan üstündeki metin, üst şerit |

- **Vurgu:** başlık içinde `[[...]]` ile işaretlenen kelime mercan renkte yazılır.
- **Oyun kapakları (`CoverArt`):** tepe katmanları farklı hızlarda kayar, güneş/ay parlar, gece yıldızlar ve kayan yıldız, gündüz bulut ve kuşlar, tepede zıplayan küçük gezgin; üstüne gelince sahne yakınlaşır ve ışık süzülür. Saf SVG + CSS.
- **Durum etiketi (`Tag`):** noktalı hap; "şu an bu aşamada" mercan tonda.
- **Giriş / kayıt:** solda mürekkep sahnede jam dünyası (sürüklenebilir), süzülen özellik etiketleri ve başlık; sağda form kâğıt kartta, alanlar sırayla yükselir. Demo hesapları rol simgeli kartlardır: üstüne gelince yükselir, mercan ışık süzülür.

| Bölüm | Ne yapar | Teknik |
| --- | --- | --- |
| **Kahraman** | Başlık kelime kelime aşağıdan yükselir. Sağda **jam dünyası**: kâğıttaki noktalardan kurulan voksel ada (tepe, dere ve şelale, evler, oyun makinesi, zıplayan gezgin, havada süzülen "48"). Üç aşama dalga hâlinde boyanır: Eskiz (kâğıt + mürekkep çizgi + tarama), Prototip (gri kutular), Oyun (renk ve hareket). Aşama düğmeleriyle değiştirilir, baştan kurulabilir; sürükleyince döner, imlece eğilir, kaydırınca dağılır; açık/koyu temaya uyar. Altında öne çıkan etkinlik şeridi. | `WordsIn`, `JamWorld` + `jam-world-data.ts` — three.js dinamik yüklenir, ~900 voksel tek `InstancedBufferGeometry` çizim çağrısı, tüm hareket köşe gölgelendiricisinde; görünmezken döngü durur. WebGL yoksa CSS `JamCube`; hareketi azalt tercihinde bitmiş dünya tek kare |
| **Kayan şerit** | Mercan bant üstünde jam'in adımları kayar; üstüne gelince durur. | Saf CSS (`.marquee`) |
| **Manifesto + rakamlar** | Platformun özeti; kaydırdıkça kelimeler soluktan mürekkebe dolar. Altında dört kutulu rakam şeridi (başvuru, takım, yayınlanan oyun, etkinlik) gerçek verilerle sayarak gelir. | `ScrubText` (ScrollTrigger scrub), `CountUp` |
| **Süreç şeridi** | Geniş ekranda bölüm sabitlenir, beş durak yatay kayar, üstteki mercan çizgi dolar, durak numaraları belirir. Gerçek tarihler ve "şu an bu aşamada" etiketi etkinlik takviminden gelir. | `StageTrack` — `pin` + `containerAnimation`; dar ekranda ve hareketi azalt tercihinde dikey liste |
| **Jam stüdyosu** | (değişmedi) Örnek takımın 48 saati: eskiz → prototip → oyun, sarılabilir zaman çizelgesi. | `JamStudio.tsx` |
| **Roller, Özellikler, Etkinlikler, Oyunlar, SSS** | Başlıklar aynı kelime kelime dilinde; içerik ve etkileşimler korunur, kartlar kâğıt kart (`.paper-card`). | `Head` + mevcut bileşenler |
| **Kapanış** | Mürekkep çerçeveli mercan panel, çevresinde rol etiketleri. | Saf CSS |

**Kurallar:** Başlık kelimelerini gizleme yalnızca `html.js` ve `prefers-reduced-motion: no-preference` varken CSS ile yapılır; JS kapalıysa
ya da hareket azaltılmışsa her şey baştan görünür, şerit sabitlenmez (E2E testiyle doğrulanır). Tüm GSAP kurulumları `gsap.matchMedia`
içinde ve `useGSAP` ile temizlenir.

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
