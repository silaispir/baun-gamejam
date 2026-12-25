import type { Metadata, Viewport } from "next";
import { Jersey_15, Onest } from "next/font/google";
import "./globals.css";

const sans = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-sans", display: "swap" });
// Piksel başlık yazısı: yalnızca 24px ve üstü başlıklarla büyük sayılarda; metinler Onest'te kalır
const display = Jersey_15({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BAÜN Game Jam", template: "%s | BAÜN Game Jam" },
  description: "Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#1d2347" }, { color: "#e9f3f7" }] };

// FOUC'suz tema: varsayılan açık tema (sunum/projeksiyon okunurluğu); kullanıcı koyu seçerse hatırlanır
const themeScript = `document.documentElement.classList.add('js');try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={`${sans.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:focus:bg-fg focus:px-4 focus:py-2 focus:text-bg">İçeriğe geç</a>
        {children}
      </body>
    </html>
  );
}
