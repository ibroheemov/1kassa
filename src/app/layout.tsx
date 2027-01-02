import type { Metadata, Viewport } from "next";
// The fonts ship with the project (npm packages), so neither the build nor the dev server depends on Google Fonts.
// Roboto is the app's one font (--font-roboto in globals.css); Sora is only the "kassa" wordmark of the logo.
import "@fontsource-variable/roboto/wght.css";
import "@fontsource-variable/roboto/wght-italic.css";
import "@fontsource/sora/700.css";
import "./globals.css";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "1kassa — Do‘koningizni avtomatlashtiring",
  description: "Kassa, ombor, moliya, nasiya va onlayn do‘kon — bir joyda.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
