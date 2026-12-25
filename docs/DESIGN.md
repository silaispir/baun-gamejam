# Arayüz tasarım sistemi: Piksel kampüs

**Fikir:** jam boyunca ışığı sönmeyen mühendislik binası. Site ve panel aynı kampüste geçer; sahne, saat neyse onu gösterir.

## İlkeler
- **Tek gösterişli öğe kampüs sahnesidir.** Çevresindeki her şey sakin kalır: düz yüzey, 2 px çizgi, köşeli kutu.
- **Tek vurgu rengi pencere sarısıdır** (`--lamp`). Birincil düğme, etkin menü maddesi ve sıradaki adım bu rengi taşır.
- **Köşe yuvarlanmaz, bulanık gölge yoktur.** `tailwind.config.ts` bütün yarıçap ve gölgeleri sıfırlar.
- **Gerçek veri gösterilir.** Takvim, geri sayım ve sayılar veritabanından gelir.
- **Yazı düz cümledir.** Büyük harfli etiket, başlık üstü etiket ve süs numarası kullanılmaz. En küçük yazı 13 px'tir (baş harf rozetleri hariç).

## Belirteçler (`src/app/globals.css`)
| Belirteç | Gündüz (açık) | Gece (koyu) | Kullanım |
|---|---|---|---|
| `--bg` | 233 243 247 | 18 22 54 | Sayfa zemini |
| `--surface` | beyaz | 28 34 77 | Kart, form |
| `--fg` | 29 35 71 | açık mavi-beyaz | Metin |
| `--brand` | 58 73 168 | açık mavi | Bağlantı, grafik |
| `--lamp` | 255 224 138 | aynı | Vurgu zemini; üstüne `--night` yazılır |
| `--lamp-deep` | 58 73 168 | sarı | Açık zeminde vurgu yazısı |
| `--night` | lacivert | aynı | Yan menü, `.ink-panel`, site altı |

## Tipografi
- **Jersey 15** (`--font-display`): başlıklar ve büyük rakamlar. Tek ağırlıklıdır, 26 px altında kullanılmaz.
- **Onest** (`--font-sans`): gövde, etiketler, düğmeler.
- Etkinlik temasında seçilen yazı tipi yalnızca o etkinliğin genel sayfasındaki başlıklara uygulanır.

## Kampüs sahnesi (`src/components/scene`)
- `campus-draw.ts`: tuvale piksel piksel çizen saf işlev. Gökyüzü, güneş ve ay, pencereler, yürüyen öğrenciler `hour` değerinden türetilir.
- `CampusHero`: ana sayfa. Jam'in başından teslimine kadar sarılabilen saat çizgisi ve durdurma düğmesi vardır; teslimde konfeti yağar.
- `CampusStrip`: panel, giriş, etkinlik ve arşiv başlıkları ile site altı. Saat İstanbul saatidir, çatı rengi etkinlik temasından gelir.
- Yalnızca görünürken ve sekme öndeyken çizilir. Üstündeki yazının rengi (`--t`) gökyüzüne göre değişir.

## Sayfa bölümleri
| Bölüm | Ne yapar | Dosya |
|---|---|---|
| Jam masası | Ziyaretçi bölümü kareli kâğıda çizer, gri kutu prototipte sıçrama ve hızı ayarlar, bitmiş oyunda oynar. Üç aşama aynı bölümü ve aynı fiziği kullanır; Kahraman koşan, zıplayan ve sevinen piksel bir kız; bilgisayarda klavyeyle, dokunmatik cihazda ekrandaki yön düğmeleriyle oynanır. "Test oyuncusu" bölümün bitirilip bitirilemediğini dener. | `home/JamLab.tsx`, `home/jam-draw.ts`, `home/jam-girl.ts`, `home/jam-game.ts` |
| Süreç yolu | Geniş ekranda sabitlenir; kaydırdıkça beş durak yana akar, öğrenci çimde yürür. Dar ekranda dikey liste olur. | `home/StageTrack.tsx` |
| Bina kesiti | Altı oda birer düğmedir; basılan odanın ışığı yanar ve platformdaki işi anlatılır. | `home/Rooms.tsx` |
| Roller | Dört rolün panelinden küçük birer kesit; ok tuşlarıyla gezilir. | `home/RoleShowcase.tsx` |
| Oyun kapakları | Görseli olmayan oyuna slug'dan üretilen, tepeleri kayan piksel kapak. | `games/GameCard.tsx` |

## Panel
- **İskelet (`PanelShell`)**: solda lacivert yan menü, altında kampüsün o anki hâli; 768 px altında çekmece (Esc ile kapanır).
- **Panel ana sayfası**: tek çerçevede kampüs ve selamlama, etkinlikler, sıradaki adım, başvuruya açık etkinlikler.
- **Etkinlik sayfaları**: üstte beş aşamalı süreç, ardından sayfanın en önemli durumunu veren `.ink-panel`, altında `.sec-head` başlıklı bölümler. Sayfada en fazla bir sarı eylem kartı (`.next-card`) olur.
- **Menü sırası** şartnamedeki süreci izler: Etkinlik, Başvuru ve seçim, Eğitim kampı, Game Jam, Kapanış, Yapılandırma. Yalnızca rolün erişebildiği maddeler görünür; yetki ayrıca sunucuda denetlenir.
- **Durum ekranları**: `loading.tsx` (sırayla yanan pencereler), `error.tsx`, `not-found.tsx` (gece kampüsü).

## Erişilebilirlik
- Hareketi azalt tercihinde sahne tek kare çizilir, süreç yolu sabitlenmez, geçişler kapanır.
- İçerik JavaScript olmadan da görünür. Bütün etkileşimler klavyeyle çalışır; odak çizgisi 3 px'tir.
