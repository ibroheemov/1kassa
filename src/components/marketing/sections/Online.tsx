import { Bike, Send, ShoppingBag } from "lucide-react";
import { Phone } from "../parts/Phone";
import { Sample } from "../parts/Sample";
import { Reveal } from "../Reveal";

export function Online() {
  return (
    <section id="onlayn" className="lp-section" aria-labelledby="online-title">
      <div className="lp-wrap lp-online">
        <div className="lp-online-head">
          <h2 id="online-title" className="lp-h2">
            Do‘kon yopiq bo‘lsa ham <em className="lp-blue">buyurtma</em> keladi
          </h2>
          <p className="lp-lede">
            Har bir do‘konga o‘z onlayn sahifasi beriladi. Narx va qoldiq kassadagi bilan bir xil, alohida yuritish shart
            emas. Mijoz ro‘yxatdan o‘tmasdan buyurtma beradi.
          </p>
        </div>

        <Reveal className="lp-flow">
          <Phone className="lp-online-phone" screen="shop" />

          <ol className="lp-steps">
            <li>
              <span className="lp-step-dot"><ShoppingBag size={18} aria-hidden="true" /></span>
              <div>
                <h3>Mijoz buyurtma beradi</h3>
                <p>Sahifa havolasini Instagram yoki Telegramga qo‘ysangiz kifoya.</p>
              </div>
            </li>
            <li>
              <span className="lp-step-dot"><Send size={18} aria-hidden="true" /></span>
              <div>
                <h3>Sizga Telegram xabar keladi</h3>
                <div className="lp-bubble">
                  <b>Yangi buyurtma <Sample /></b>
                  <span>Fen 1800 Vt × 1</span>
                  <span className="lp-num">205 000 so‘m · Sergeli, 7-mavze</span>
                  <time className="lp-num">22:14</time>
                </div>
              </div>
            </li>
            <li>
              <span className="lp-step-dot"><Bike size={18} aria-hidden="true" /></span>
              <div>
                <h3>Kuryerni biriktirasiz</h3>
                <p>Qaysi buyurtma kimda va qachon yetkazilishi kerakligi ro‘yxatda ko‘rinadi.</p>
                <div className="lp-courier">
                  <span>Kuryer: Bekzod <Sample /></span>
                  <em>Yo‘lda</em>
                </div>
              </div>
            </li>
          </ol>
        </Reveal>
      </div>
    </section>
  );
}
