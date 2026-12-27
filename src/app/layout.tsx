import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Inter,
  Noto_Sans_Devanagari,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const SITE_TITLE = "Parakh (परख) — A Fair Voice Chance for Every Applicant";
const SITE_DESCRIPTION =
  "Freshers apply to 50+ roles and get ghosted by keyword ATS filters. Parakh gives every applicant a real voice screen in their own Indian language, turning missing resume details into live follow-up questions instead of silent rejects. Powered by Sarvam AI.";

export const metadata: Metadata = {
  metadataBase: new URL("https://parakh-voice.vercel.app"),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://parakh-voice.vercel.app",
    siteName: "Parakh (परख)",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${inter.variable} ${devanagari.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FAF6F0] text-[#1C1917] font-sans">
        {children}
      </body>
    </html>
  );
}
