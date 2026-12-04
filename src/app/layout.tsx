import type { Metadata, Viewport } from "next";
// The fonts ship with the project (npm packages), so neither the build nor the dev server depends on Google Fonts.
// Their family names are tied to --font-dm-sans and --font-ibm-plex-mono in globals.css.
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/ibm-plex-mono/700.css";
import "@fontsource/sora/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "1kassa — Do‘koningizni avtomatlashtiring",
  description: "Kassa, ombor, moliya, nasiya va onlayn do‘kon — bir joyda.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#2457E6",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
