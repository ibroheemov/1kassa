import { readdirSync } from "node:fs";
import type { Metadata, Viewport } from "next";
import { OfflineTill } from "@/components/pos/OfflineTill";

// The sale screen that opens from the device when the server can't be reached. The service worker (public/sw.js) keeps
// this page, so it is built once and must hold nothing about a store or a person.
export const dynamic = "force-static";

export const metadata: Metadata = { title: "1kassa — Oflayn kassa", robots: { index: false } };

export const viewport: Viewport = { themeColor: "#FFFFFF", viewportFit: "cover" };

export default function OfflineKassaPage() {
  // Icons the sale screen asks for by names put together in code, which the service worker could not find by itself.
  const files = readdirSync("public/figma-pos").map((name) => `/figma-pos/${name}`);
  return (
    <>
      <OfflineTill />
      <script id="till-files" type="application/json" dangerouslySetInnerHTML={{ __html: JSON.stringify([...files, "/sounds/scan-beep.mp3"]) }} />
    </>
  );
}
