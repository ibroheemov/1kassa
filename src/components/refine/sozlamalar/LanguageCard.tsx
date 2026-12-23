"use client";

import { Check, Languages } from "lucide-react";
import { LANG_COOKIE, type Lang } from "@/lib/i18n/lang";

const OPTIONS: { value: Lang; label: string }[] = [
  { value: "uz", label: "O‘zbekcha" },
  { value: "ru", label: "Русский" },
];

function remember(value: Lang) {
  document.cookie = `${LANG_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function LanguageCard({ lang }: { lang: Lang }) {
  function choose(value: Lang) {
    if (value === lang) return;
    remember(value);
    // A full reload, so every open screen is drawn again in the new language.
    window.location.reload();
  }

  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <Languages className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Til / Язык</h3>
          <p>Shu qurilmadagi til. Mahsulot va mijoz nomlari o‘zgarmaydi.</p>
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }} role="radiogroup" aria-label="Til">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={lang === option.value}
            className={`btn btn-lg ${lang === option.value ? "btn-primary" : "btn-ghost"}`}
            onClick={() => choose(option.value)}
          >
            {lang === option.value && <Check size={18} />}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
