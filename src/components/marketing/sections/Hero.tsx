import { KassaMark } from "@/components/refine/KassaMark";
import { DEMO_HREF, TRIAL_DAYS } from "../content";
import { PaperPlane, Trail } from "../parts/Art";
import { Phone } from "../parts/Phone";
import { Sample } from "../parts/Sample";

export function Hero() {
  return (
    <section className="lp-hero" aria-labelledby="hero-title">
      <div className="lp-wrap">
        <h1 id="hero-title" className="lp-hero-title">
          <span>1kassa – do‘kon boshqarish dasturi</span>
          <em>savdodan hisobotgacha</em>
        </h1>

        <div className="lp-hero-stage">
          <Trail className="lp-hero-trail" />
          <PaperPlane className="lp-hero-plane" />

          <Phone className="lp-hero-phone" screen="sales" eager />

          <div className="lp-bankcard lp-bankcard-red lp-hero-card" aria-hidden="true">
            <KassaMark size={38} mono />
            <Sample />
            <span className="lp-card-tag">Bugungi savdo</span>
            <b className="lp-num">8 290 000</b>
            <p><span>BARAKA SAVDO</span><span>so‘m</span></p>
          </div>

          <div className="lp-hero-side">
            <p>
              <b>Savdo, ombor, nasiya va filiallar bir joyda.</b> Har bir so‘mni ko‘rib turasiz: do‘konda bo‘lsangiz
              ham, bo‘lmasangiz ham.
            </p>
            <a href={DEMO_HREF} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-ink">
              Bepul sinab ko‘rish
            </a>
            <small>{TRIAL_DAYS} kunlik bepul sinov</small>
          </div>
        </div>
      </div>
    </section>
  );
}
