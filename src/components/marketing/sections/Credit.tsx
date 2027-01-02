import { CalendarClock, MessageCircle, Percent, RefreshCw } from "lucide-react";
import { KassaMark } from "@/components/refine/KassaMark";
import { Sample } from "../parts/Sample";
import { CreditCalculator } from "./CreditCalculator";

const FACTS = [
  { icon: Percent, title: "Ustama o‘zingizniki.", text: "3, 6 va 12 oyga foizni o‘zingiz belgilaysiz, jadval o‘zi tuziladi." },
  { icon: CalendarClock, title: "Qisman to‘lov.", text: "Mijoz qancha olib kelsa, shuncha yoziladi. Qolgani o‘zi hisoblanadi." },
  { icon: MessageCircle, title: "Telegram eslatma.", text: "Muddati kelgan qarzlar haqida guruhingizga xabar keladi." },
];

export function Credit() {
  return (
    <section className="lp-section" aria-labelledby="credit-title">
      <div className="lp-wrap">
        <div className="lp-shrink">
          <RefreshCw className="lp-swap" aria-hidden="true" />
          <h2 id="credit-title" className="lp-giant lp-credit-title">
            <span>Nasiya</span>
            <em className="lp-grey">daftarsiz</em>
            <span>va xatosiz</span>
          </h2>
          <div className="lp-bankcard lp-bankcard-black lp-float-a" aria-hidden="true">
            <KassaMark size={32} mono />
            <Sample />
            <span className="lp-card-tag">Dilnoza Karimova</span>
            <b className="lp-num">3 580 000</b>
            <p><span>NASIYA · 6 OY</span><span>so‘m</span></p>
          </div>
          <div className="lp-bankcard lp-bankcard-red lp-float-b" aria-hidden="true">
            <KassaMark size={32} mono />
            <Sample />
            <span className="lp-card-tag">Aziz Rahimov</span>
            <b className="lp-num">450 000</b>
            <p><span>QARZ · 20.12</span><span>so‘m</span></p>
          </div>
        </div>

        <ul className="lp-trio">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="lp-glass">
              <Icon size={20} aria-hidden="true" />
              <b>{title}</b>
              <p>{text}</p>
            </li>
          ))}
        </ul>

        <p className="lp-glass lp-note">
          1kassa kredit yoki qarz bermaydi. Bu do‘kon o‘z mijozlariga bergan nasiyani hisobga oladigan dastur.
        </p>

        <CreditCalculator />
      </div>
    </section>
  );
}
