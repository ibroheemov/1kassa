import { MapPin } from "lucide-react";
import { ShopObject } from "../parts/Art";
import { BranchDemo } from "./BranchDemo";

const CHIPS = ["Chilonzor", "Sergeli", "Yunusobod", "Samarqand", "Buxoro", "Farg‘ona", "Andijon", "Yana filiallar"];

export function Branches() {
  return (
    <section id="filiallar" className="lp-section" aria-labelledby="branch-title">
      <div className="lp-wrap">
        <div className="lp-globe">
          <ShopObject className="lp-globe-art" />
          <h2 id="branch-title" className="lp-giant">
            Filiallarni
            <em className="lp-grey">chegarasiz</em>
            boshqaring
          </h2>
          <ul className="lp-chips" aria-hidden="true">
            {CHIPS.map((c) => (
              <li key={c}><MapPin size={15} /> {c}</li>
            ))}
          </ul>
        </div>
        <p className="lp-glass lp-note">
          <b>Uchta do‘kon, bitta boshqaruv.</b> Katalog va narx umumiy. Qoldiq, xodim, kassa va savdo har bir filialda
          alohida. Bir filialda tugagan tovarni boshqasidan o‘tkazasiz.
        </p>
        <BranchDemo />
      </div>
    </section>
  );
}
