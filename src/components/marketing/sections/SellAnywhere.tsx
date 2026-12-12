"use client";

import { useState } from "react";
import { Heart, ReceiptObject } from "../parts/Art";
import { Phone } from "../parts/Phone";

const POINTS = [
  { title: "Skanerlang yoki yozing", text: "Shtrix-kod skaneri, telefon kamerasi yoki nom va artikul bo‘yicha qidiruv." },
  { title: "Mijoz xohlagancha to‘laydi", text: "Naqd, karta, nasiya, qarzga yoki bir chekda aralash to‘lov." },
  { title: "Sotuvni kechiktiring", text: "Mijoz yana bir narsa olib kelguncha savat saqlanadi, navbat to‘xtamaydi." },
  { title: "Smena va bir nechta kassa", text: "Har bir kassa o‘z smenasiga ega. Kamomad yoki ortiqcha pul darhol ko‘rinadi." },
];

const SCREENS = ["cart", "pay", "drafts", "cash"] as const;

export function SellAnywhere() {
  const [pick, setPick] = useState(0);

  return (
    <section id="imkoniyatlar" className="lp-section" aria-labelledby="sell-title">
      <div className="lp-wrap lp-sell">
        <div>
          <h2 id="sell-title" className="lp-h2">
            Soniyalarda soting,
            <br />
            <em className="lp-blue">navbatsiz</em> va oson
          </h2>
          <ul className="lp-acc">
            {POINTS.map((p, i) => (
              <li key={p.title} data-open={pick === i}>
                <button type="button" aria-expanded={pick === i} onClick={() => setPick(i)}>
                  <i aria-hidden="true" />
                  {p.title}
                </button>
                <div>
                  <p>{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="lp-sell-stage">
          <Heart className="lp-sell-heart" />
          <Phone className="lp-sell-phone" screen={SCREENS[pick]} />
          <ReceiptObject className="lp-sell-slip" />
        </div>
      </div>
    </section>
  );
}
