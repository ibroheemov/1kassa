"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Loader2, Moon } from "lucide-react";
import { setDarkTheme, setLightSidebar, useDarkTheme, useLightSidebar } from "@/lib/theme";

/** Appearance and sign-out: moved here from the sidebar. */
export function AccountCard() {
  const router = useRouter();
  const dark = useDarkTheme();
  const lightSidebar = useLightSidebar();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { redirect?: string };
    router.push(data.redirect ?? "/login");
    router.refresh();
  }

  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <Moon className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Ko‘rinish va hisob</h3>
          <p>Ko‘rinish sozlamalari shu qurilmada saqlanadi.</p>
        </div>
      </div>
      <ul className="sz-list">
        <li>
          <label className="sz-row">
            <span className="sz-text">
              <b>Qorong‘i rejim</b>
              <span>Ilovaning rangini qorong‘i qilib ko‘rsatadi.</span>
            </span>
            <span className="switch">
              <input
                type="checkbox"
                checked={dark}
                onChange={(event) => setDarkTheme(event.target.checked)}
                aria-label="Qorong‘i rejim"
              />
              <span className="track" />
            </span>
          </label>
        </li>
        <li>
          <label className="sz-row">
            <span className="sz-text">
              <b>Oq yon panel</b>
              <span>{dark ? "Faqat yorug‘ rejimda ishlaydi." : "Yorug‘ rejimda yon panelni oq qiladi."}</span>
            </span>
            <span className="switch">
              <input
                type="checkbox"
                checked={lightSidebar}
                disabled={dark}
                onChange={(event) => setLightSidebar(event.target.checked)}
                aria-label="Oq yon panel"
              />
              <span className="track" />
            </span>
          </label>
        </li>
        <li>
          <div className="sz-row">
            <span className="sz-text">
              <b>Chiqish</b>
              <span>Hisobdan chiqasiz va kirish sahifasiga qaytasiz.</span>
            </span>
            <button type="button" className="btn btn-outline" onClick={logout} disabled={leaving}>
              {leaving ? <Loader2 className="ic sz-spin" size={16} /> : <LogOut className="ic" size={16} />}
              Chiqish
            </button>
          </div>
        </li>
      </ul>
    </div>
  );
}
