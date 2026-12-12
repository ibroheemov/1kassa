import { Nav } from "./Nav";
import { Hero } from "./sections/Hero";
import { SellAnywhere } from "./sections/SellAnywhere";
import { Why } from "./sections/Why";
import { Checkout } from "./sections/Checkout";
import { Branches } from "./sections/Branches";
import { Credit } from "./sections/Credit";
import { Safety } from "./sections/Safety";
import { Inventory } from "./sections/Inventory";
import { Online } from "./sections/Online";
import { Finance } from "./sections/Finance";
import { Join } from "./sections/Join";
import { Footer } from "./sections/Footer";
import "@fontsource-variable/urbanist/wght.css";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./styles/base.css";
import "./styles/hero.css";
import "./styles/selling.css";
import "./styles/operations.css";
import "./styles/closing.css";

export function Landing() {
  return (
    <div className="lp" id="top">
      <a href="#main" className="lp-skip">Asosiy mazmunga o‘tish</a>
      <Nav />
      <main id="main">
        <Hero />
        <SellAnywhere />
        <Why />
        <Checkout />
        <Branches />
        <Credit />
        <Safety />
        <Inventory />
        <Online />
        <Finance />
        <Join />
      </main>
      <Footer />
    </div>
  );
}
