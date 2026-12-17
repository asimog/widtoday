import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Press_Start_2P } from "next/font/google";
import "./globals.css";
import "@/components/components.css";
import "@/components/theme.css";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-home" });
// Only 8-bit stories use it, so it isn't loaded until one is opened.
const pixels = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-press-start-2p", preload: false });

export const metadata: Metadata = {
  title: "WidToday",
  description: "A family home that builds itself around each person.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#faf7f2" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${font.className} ${font.variable} ${pixels.variable}`}>{children}</body>
    </html>
  );
}
