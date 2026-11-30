import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC, Plus_Jakarta_Sans } from "next/font/google";
import { getThemeBootstrapScript } from "@/lib/theme";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-latin",
  display: "swap",
});

const notoSansTC = Noto_Sans_TC({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-tc",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aide OS",
  description: "Voice-first personal assistant that renders answers as live UI cards.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW" data-theme="sage" suppressHydrationWarning className={`${plusJakarta.variable} ${notoSansTC.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: getThemeBootstrapScript() }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}
