import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist_Mono, Inter } from "next/font/google";
import { PaperRowIconSprite } from "@/components/icons";
import { AppShell } from "@/components/shell";
import { ThemeBootstrap } from "@/components/theme-bootstrap";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://econ-papers-terminal.app"),
  title: {
    default: "Econ Papers",
    template: "%s | Econ Papers",
  },
  description:
    "A curated economics paper feed for tracking new work from NBER, CEPR, World Bank WPS, top economics journals, AEA field journals, and selected field journals.",
  openGraph: {
    title: "Econ Papers",
    description:
      "A curated economics paper feed for tracking new work from NBER, CEPR, World Bank WPS, top economics journals, AEA field journals, and selected field journals.",
    url: "https://econ-papers-terminal.app",
    siteName: "Econ Papers",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Econ Papers",
    description:
      "A curated economics paper feed for tracking new work from NBER, CEPR, World Bank WPS, top economics journals, AEA field journals, and selected field journals.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          id="theme-bootstrap"
          dangerouslySetInnerHTML={{
            __html: `try{var theme=localStorage.getItem("theme");if(theme!=="light"&&theme!=="dark"){theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=theme;if(localStorage.getItem("sidebar:collapsed")==="1"){document.documentElement.setAttribute("data-sidebar-collapsed","")}else{document.documentElement.removeAttribute("data-sidebar-collapsed")}}catch{}`,
          }}
        />
      </head>
      <body className="h-full overflow-hidden bg-[color:var(--bg)] text-[color:var(--fg)]">
        <PaperRowIconSprite />
        <ThemeBootstrap />
        <AppShell>{children}</AppShell>
        <Analytics />
      </body>
    </html>
  );
}
