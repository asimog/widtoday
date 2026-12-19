import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { ThemeModeProvider } from "@/app/shell/ThemeMode";
import { BAR_COLOUR, THEME_COOKIE, themeFrom } from "@/shared/theme";
import { Plus_Jakarta_Sans, Press_Start_2P } from "next/font/google";
import "./globals.css";
import "@/components/components.css";
import "@/components/theme.css";
import "@/components/art/art.css";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-home" });
// Only 8-bit stories use it, so it isn't loaded until one is opened.
const pixels = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-press-start-2p", preload: false });

export const metadata: Metadata = {
  title: "WidToday",
  description: "A family home that builds itself around each person.",
  robots: { index: false, follow: false },
};

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: BAR_COLOUR[themeFrom((await cookies()).get(THEME_COOKIE)?.value)] };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const mode = themeFrom((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" data-theme={mode} className={mode === "dark" ? "dark" : undefined}>
      <body className={`${font.className} ${font.variable} ${pixels.variable}`}>
        <ThemeModeProvider initial={mode}>{children}</ThemeModeProvider>
      </body>
    </html>
  );
}
