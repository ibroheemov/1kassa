"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";

const BRANCHES = [
  { y: 56, l1: "Kassa ekranida", l2: "bir zumda ko‘rinadi" },
  { y: 150, l1: "Ombordagi qoldiq", l2: "avtomatik kamayadi" },
  { y: 244, l1: "Telegramga", l2: "xabar boradi" },
] as const;

// The one moving "moment" on the page: a hub-and-branches diagram showing what happens the
// instant a customer places an order on the public storefront. It loops continuously, so rule 5
// ("anything moving past 5s has a pause button") applies — hence the toggle.
export function OrderFlowDiagram() {
  const [paused, setPaused] = useState(false);

  return (
    <div data-diagram-paused={paused} className="ls">
      <div className="relative rounded-2xl border border-border bg-surface p-6 sm:p-10">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="ls-btn ls-btn-outline absolute right-4 top-4 h-9 w-9 !p-0"
          aria-label={paused ? "Animatsiyani davom ettirish" : "Animatsiyani to'xtatish"}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>

        <svg viewBox="0 0 640 320" className="w-full" role="img" aria-label="Onlayn buyurtma qanday ishlashi">
          <line x1="106" y1="150" x2="256" y2="150" stroke="var(--ls-rail)" strokeWidth="2" />
          {BRANCHES.map((n) => (
            <line key={n.y} x1="344" y1="150" x2="498" y2={n.y} stroke="var(--ls-rail)" strokeWidth="2" />
          ))}

          <line
            x1="106"
            y1="150"
            x2="256"
            y2="150"
            stroke="#2e6bff"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="ls-flow-line ls-flow-in"
          />
          {BRANCHES.map((n) => (
            <line
              key={n.y}
              x1="344"
              y1="150"
              x2="498"
              y2={n.y}
              stroke="#2e6bff"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="ls-flow-line"
            />
          ))}

          <g>
            <circle cx="70" cy="150" r="36" fill="var(--ls-node)" stroke="var(--ls-node-border)" strokeWidth="1.5" />
            <circle className="ls-node-dot" cx="70" cy="150" r="5" fill="var(--muted)" />
            <text x="70" y="196" textAnchor="middle" fontSize="13" fill="var(--muted)">
              Mijoz do‘konda
            </text>
            <text x="70" y="212" textAnchor="middle" fontSize="13" fill="var(--muted)">
              buyurtma beradi
            </text>
          </g>

          <g>
            <circle cx="300" cy="150" r="44" fill="#0b1222" />
            <circle className="ls-node-dot" cx="300" cy="150" r="6" fill="#ffc83d" />
            <text x="300" y="96" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--foreground)">
              1kassa
            </text>
          </g>

          {BRANCHES.map((n) => (
            <g key={n.y}>
              <circle cx="528" cy={n.y} r="30" fill="var(--ls-node-tint)" stroke="var(--ls-node-tint-border)" strokeWidth="1.5" />
              <circle className="ls-node-dot" cx="528" cy={n.y} r="4.5" fill="#2e6bff" />
              <text x="528" y={n.y + 46} textAnchor="middle" fontSize="12.5" fill="var(--muted)">
                {n.l1}
              </text>
              <text x="528" y={n.y + 61} textAnchor="middle" fontSize="12.5" fill="var(--muted)">
                {n.l2}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
