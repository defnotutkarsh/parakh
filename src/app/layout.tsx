import type { Metadata } from "next";
import { Newsreader, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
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
      className={`${newsreader.variable} ${jakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FAF8F5] text-[#141413] font-sans">
        {children}
      </body>
    </html>
  );
}
