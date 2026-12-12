import { Phone as PhoneIcon } from "lucide-react";
import { PHONE_DISPLAY, PHONE_HREF } from "../content";
import { Phone } from "../parts/Phone";
import { PriceReceipt } from "./PriceReceipt";

const STEPS = [
  { title: "Bizga yozing", text: "Do‘koningiz haqida aytasiz, tizimni ko‘rsatamiz." },
  { title: "Do‘koningizni ochamiz", text: "Filial va kassalarni sozlaymiz, mahsulotlar Excel’dan yuklanadi." },
  { title: "Sotishni boshlang", text: "O‘rnatish shart emas: brauzerda va telefonda ishlaydi." },
];

export function Join() {
  return (
    <section id="narx" className="lp-section" aria-labelledby="price-title">
      <div className="lp-wrap">
        <h2 id="price-title" className="lp-h2">
          1kassaga qo‘shiling va
          <br />
          <em className="lp-blue">savdoni</em> soddalashtiring
        </h2>
        <p className="lp-lede">
          Bitta tarif, hamma imkoniyat ichida. Xodim va mahsulot soni cheklanmagan, narx faqat filiallar soniga bog‘liq.
        </p>

        <div className="lp-join">
          <div className="lp-join-steps">
            <h3>Oson boshlash</h3>
            <ol>
              {STEPS.map((s) => (
                <li key={s.title}>
                  <b>{s.title}</b>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
            <a href={PHONE_HREF} className="lp-call">
              <PhoneIcon size={17} aria-hidden="true" /> {PHONE_DISPLAY}
            </a>
          </div>

          <Phone className="lp-join-phone" screen="branches" />

          <PriceReceipt />
        </div>
        <p className="lp-house">Texno Chegirma do‘koni tizimdan bepul foydalanadi.</p>
      </div>
    </section>
  );
}
