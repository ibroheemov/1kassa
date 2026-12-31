"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import "./update-banner.css";

const CHECK_EVERY_MS = 5 * 60 * 1000;
const HIDE_FOR_MS = 30 * 60 * 1000;

/**
 * Says when a newer version has been released than the one this window loaded, which an app left open for days
 * would otherwise never show. It only reloads when asked, so a sale is not interrupted. It sits in the sidebar's
 * footer (on a phone, in the menu); the narrowed sidebar has room only for its button.
 */
export function UpdateBanner({ version }: { version: string }) {
  // The version this window started with; a later refresh of the layout must not move it.
  const [loaded] = useState(version);
  const [show, setShow] = useState(false);
  const [hiddenUntil, setHiddenUntil] = useState(0);

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { version: live } = (await res.json()) as { version?: string };
        if (live) setShow(live !== loaded && Date.now() >= hiddenUntil);
      } catch {
        // Offline, or the server is restarting: the next check asks again.
      }
    }
    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [loaded, hiddenUntil]);

  if (!show) return null;
  return (
    <div className="rf-update" role="status">
      <span className="rf-update-top hide-c">
        <b>Yangi versiya tayyor</b>
        <button
          type="button"
          className="rf-update-close"
          aria-label="Yopish"
          onClick={() => {
            setShow(false);
            setHiddenUntil(Date.now() + HIDE_FOR_MS);
          }}
        >
          <X size={16} />
        </button>
      </span>
      <button type="button" className="rf-update-go" title="Yangi versiya tayyor" onClick={() => window.location.reload()}>
        <RefreshCw size={16} />
        <span className="hide-c">Yangilash</span>
      </button>
    </div>
  );
}
