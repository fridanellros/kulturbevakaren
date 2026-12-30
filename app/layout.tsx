import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Kulturbevakaren",
};

// Downloaded at build time and served from our own server: the browser never
// asks Google. Used in globals.css through the CSS variables.
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
});
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-text" });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="sv" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
