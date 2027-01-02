import { ArrowUpRight, BookOpen, CalendarClock, Users } from "lucide-react";
import { DEMO_HREF } from "../content";
import { Sample } from "../parts/Sample";
import { Reveal } from "../Reveal";

const BARS = [
  { m: "Avg", h: 42 },
  { m: "Sen", h: 55 },
  { m: "Okt", h: 66 },
  { m: "Noy", h: 72 },
  { m: "Dek", h: 92 },
];

export function Why() {
  return (
    <section className="lp-section" aria-labelledby="why-title">
      <div className="lp-wrap">
        <h2 id="why-title" className="lp-h2 lp-center">
          Nega 1kassa?
          <br />
          Do‘koningizning <em className="lp-green">yordamchisi</em>
        </h2>

        <Reveal className="lp-bento">
          <article className="lp-glass lp-why">
            <h3>Qarz va nasiya <ArrowUpRight size={18} aria-hidden="true" /></h3>
            <p>Daftar kerak emas: har bir so‘m mijoz nomida turadi.</p>
            <div className="lp-why-art lp-fan" aria-hidden="true">
              <span><i data-c="orange"><BookOpen size={22} /></i>Qarzga</span>
              <span><i data-c="blue"><CalendarClock size={22} /></i>Nasiya</span>
              <span><i data-c="violet"><Users size={22} /></i>Mijozlar</span>
            </div>
          </article>

          <article className="lp-glass lp-why">
            <h3>Xarajatlar nazorati <ArrowUpRight size={18} aria-hidden="true" /></h3>
            <p>Pul qayerga ketayotganini ko‘rasiz va ortiqchasini kesasiz.</p>
            <div className="lp-why-art lp-pie" aria-hidden="true">
              <Sample />
              <i />
              <span className="lp-pie-tag">Ish haqi<b className="lp-num">34 500 000</b></span>
              <span className="lp-pie-tag">Ijara<b className="lp-num">18 200 000</b></span>
            </div>
          </article>

          <article className="lp-glass lp-why lp-why-tall">
            <h3>Aniq hisobot <ArrowUpRight size={18} aria-hidden="true" /></h3>
            <p>Savdo, tannarx va sof foyda har kuni o‘zi hisoblanadi.</p>
            <div className="lp-why-art lp-growth" aria-hidden="true">
              <Sample />
              <ol>
                {BARS.map((b) => (
                  <li key={b.m}>
                    <i style={{ height: `${b.h}%` }} />
                    <span>{b.m}</span>
                  </li>
                ))}
              </ol>
              <div>
                <small>Sof foyda</small>
                <b className="lp-num">84,1 mln</b>
              </div>
            </div>
          </article>

          <div className="lp-banner">
            <div>
              <h3>Daftar va Excel o‘rniga bitta tizim</h3>
              <p>Bir marta sotdingiz — ombor, kassa, mijoz va hisobot o‘zi yangilanadi.</p>
            </div>
            <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-white lp-btn-sm">
              Bepul sinab ko‘rish
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
