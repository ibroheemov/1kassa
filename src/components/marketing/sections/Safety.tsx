import { Check, ScanFace } from "lucide-react";
import { Shield } from "../parts/Art";

const ROLES = ["Kassir: faqat sotuv", "Omborchi: faqat ombor", "Rahbar: hammasi"];

export function Safety() {
  return (
    <section className="lp-section" aria-labelledby="safe-title">
      <div className="lp-wrap lp-safe">
        <article className="lp-glass lp-safe-card lp-from-left">
          <div className="lp-safe-art" aria-hidden="true">
            <span className="lp-face"><ScanFace size={44} /></span>
          </div>
          <h3>Yuz orqali davomat</h3>
          <p>Kim qachon keldi, kim kechikdi — ish haqi shunga qarab hisoblanadi.</p>
        </article>

        <div className="lp-safe-mid">
          <Shield className="lp-shield" />
          <h2 id="safe-title" className="lp-h2">
            Do‘koningiz
            <br />
            <em className="lp-green">nazoratda</em>
          </h2>
        </div>

        <article className="lp-glass lp-safe-card lp-from-right">
          <ul className="lp-safe-art lp-roles">
            {ROLES.map((r) => (
              <li key={r}><Check size={14} aria-hidden="true" /> {r}</li>
            ))}
          </ul>
          <h3>Rollar va ruxsatlar</h3>
          <p>Har bir xodim faqat o‘ziga ruxsat berilgan ekranni ko‘radi.</p>
        </article>
      </div>
    </section>
  );
}
