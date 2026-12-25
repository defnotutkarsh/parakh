import type { Metadata } from "next";
import { Newsreader, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Parakh (परख) — AI Voice Hiring Screener powered by Sarvam AI",
  description:
    "Voice-first hiring discernment for Bharat. Custom JD policy compilation, Sarvam Document AI resume parsing, live Hinglish & regional voice screening, and 44ms Sarvam Prism scorecards.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${jakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FAF8F5] text-[#141413] font-sans selection:bg-[#E85D04]/15 selection:text-[#141413]">
        {children}
      </body>
    </html>
  );
}
