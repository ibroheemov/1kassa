import { ScanFace } from "lucide-react";
import { Sample } from "../parts/Sample";
import { Reveal } from "../Reveal";

const FLOW = [
  { label: "Savdodan tushum", sum: "+ 512 400 000", width: 100, tone: "in" },
  { label: "Sotilgan tovar tannarxi", sum: "− 368 900 000", width: 72, tone: "out" },
  { label: "Ish haqi", sum: "− 34 500 000", width: 6.7, tone: "out" },
  { label: "Ijara va kommunal", sum: "− 18 200 000", width: 3.6, tone: "out" },
  { label: "Boshqa xarajatlar", sum: "− 6 650 000", width: 1.3, tone: "out" },
] as const;

const STAFF = [
  { name: "Jasur", role: "Sotuvchi", days: "1111101111110", pay: "3 850 000" },
  { name: "Madina", role: "Kassir", days: "1111111101111", pay: "4 100 000" },
  { name: "Bekzod", role: "Kuryer", days: "1101111111011", pay: "3 200 000" },
  { name: "Sardor", role: "Omborchi", days: "1111211111101", pay: "3 600 000" },
];

export function Finance() {
  return (
    <section className="lp-section" aria-labelledby="money-title">
      <div className="lp-wrap">
        <div className="lp-head">
          <h2 id="money-title" className="lp-h2">
            Oy oxirida qancha <em className="lp-green">foyda</em> qolishini biling
          </h2>
          <p className="lp-lede">
            Tushum foyda degani emas. 1kassa tannarx, ish haqi va xarajatlarni ayirib, sof natijani ko‘rsatadi.
          </p>
        </div>

        <div className="lp-money">
          <Reveal className="lp-ledger lp-glass">
            <header>
              <h3>Sof foyda hisobi <Sample /></h3>
              <span>Noyabr</span>
            </header>
            <ul>
              {FLOW.map((row, i) => (
                <li key={row.label} data-tone={row.tone}>
                  <span>{row.label}</span>
                  <b className="lp-num">{row.sum}</b>
                  <i style={{ width: `${row.width}%`, transitionDelay: `${i * 0.1}s` }} aria-hidden="true" />
                </li>
              ))}
            </ul>
            <div className="lp-ledger-net">
              <span>Sof foyda</span>
              <b className="lp-num">84 150 000 so‘m</b>
            </div>
          </Reveal>

          <div className="lp-team lp-glass">
            <header>
              <h3>Jamoa <Sample /></h3>
              <span><ScanFace size={16} aria-hidden="true" /> Yuz orqali davomat</span>
            </header>
            <ul>
              {STAFF.map((p) => (
                <li key={p.name}>
                  <div>
                    <b>{p.name}</b>
                    <small>{p.role}</small>
                  </div>
                  <span className="lp-days" role="img" aria-label={`${p.name}: ${[...p.days].filter((d) => d !== "0").length} kun ishda`}>
                    {[...p.days].map((d, i) => (
                      <i key={i} data-day={d} />
                    ))}
                  </span>
                  <b className="lp-num">{p.pay}</b>
                </li>
              ))}
            </ul>
            <p className="lp-team-key">
              <span><i data-day="1" /> Keldi</span>
              <span><i data-day="2" /> Kechikdi</span>
              <span><i data-day="0" /> Kelmadi</span>
            </p>
            <p className="lp-team-note">
              Davomat, ish haqi va eng ko‘p sotgan sotuvchilar reytingi. Xodim faqat o‘ziga ruxsat berilgan ekranni
              ko‘radi.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
