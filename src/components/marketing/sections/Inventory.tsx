import { ClipboardCheck, PackageMinus, PackagePlus, ShoppingCart, Tag } from "lucide-react";
import { Sample } from "../parts/Sample";
import { Reveal } from "../Reveal";

// One product's week, the way the warehouse remembers it.
const MOVES = [
  { day: "Du", icon: PackagePlus, kind: "Yuk qabul qilindi", note: "Yetkazib beruvchi: Namuna Ta’minot", delta: "+20", left: 23, tone: "in" },
  { day: "Se", icon: ShoppingCart, kind: "Sotildi", note: "4 ta chek", delta: "−6", left: 17, tone: "out" },
  { day: "Cho", icon: Tag, kind: "Qayta baholandi", note: "190 000 → 205 000 so‘m", delta: "0", left: 17, tone: "flat" },
  { day: "Pay", icon: PackageMinus, kind: "Hisobdan chiqarildi", note: "Sababi: singan", delta: "−1", left: 16, tone: "out" },
  { day: "Ju", icon: ClipboardCheck, kind: "Inventarizatsiya", note: "Hisobda 16, javonda 15", delta: "−1", left: 15, tone: "warn" },
] as const;

export function Inventory() {
  return (
    <section className="lp-section" aria-labelledby="stock-title">
      <div className="lp-wrap lp-stock">
        <div className="lp-stock-head">
          <h2 id="stock-title" className="lp-h2">
            Omborda nima bor va <em className="lp-blue">qayoqqa</em> ketdi
          </h2>
          <p className="lp-lede">
            Har bir tovarning harakati yozib boriladi. “Bitta dona qani?” degan savolga taxmin emas, aniq javob bor.
          </p>
          <ul className="lp-checks">
            <li>Mahsulot va kategoriyalar, Excel’dan import</li>
            <li>Yuk qabul qilish va ta’minotchiga buyurtma</li>
            <li>Ta’minotchilar oldidagi qarz va to‘lovlar</li>
            <li>Inventarizatsiya, hisobdan chiqarish, qayta baholash</li>
          </ul>
        </div>

        <Reveal className="lp-journal">
          <header>
            <div>
              <b>Fen 1800 Vt <Sample /></b>
              <span className="lp-num">FN1800</span>
            </div>
            <div className="lp-tag">
              <span>Sotuv narxi</span>
              <b className="lp-num">205 000</b>
            </div>
          </header>
          <ol>
            {MOVES.map(({ day, icon: Icon, kind, note, delta, left, tone }, i) => (
              <li key={day} data-tone={tone} style={{ "--i": i } as React.CSSProperties}>
                <span className="lp-journal-day">{day}</span>
                <span className="lp-journal-icon"><Icon size={17} aria-hidden="true" /></span>
                <span className="lp-journal-what">
                  <b>{kind}</b>
                  <small>{note}</small>
                </span>
                <span className="lp-journal-delta lp-num">{delta}</span>
                <span className="lp-journal-left lp-num">{left} dona</span>
              </li>
            ))}
          </ol>
          <footer>
            <div>
              <span>Namuna Ta’minot oldidagi qarz</span>
              <b className="lp-num">6 400 000 so‘m</b>
            </div>
            <div>
              <span>Ombordagi tovar qiymati</span>
              <b className="lp-num">412 800 000 so‘m</b>
            </div>
          </footer>
        </Reveal>
      </div>
    </section>
  );
}
