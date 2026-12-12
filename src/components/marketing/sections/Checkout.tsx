import { PosDemo } from "./PosDemo";

export function Checkout() {
  return (
    <section className="lp-section" aria-labelledby="pos-title">
      <div className="lp-wrap">
        <h2 id="pos-title" className="lp-h2 lp-center">
          Kassani o‘zingiz
          <br />
          <em className="lp-blue">sinab ko‘ring</em>
        </h2>
        <p className="lp-lede lp-center">Mahsulot qo‘shing va to‘lov turini tanlang.</p>
        <PosDemo />
      </div>
    </section>
  );
}
