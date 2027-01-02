import Image from "next/image";
import { clsx } from "clsx";
import { Sample } from "./Sample";

/** Screens of the real app, taken by scripts/shoot-landing-screens.mjs (393×778 points at 3x). */
const SCREENS = {
  cart: "Yangi sotuv: savatdagi mahsulotlar va jami summa",
  pay: "To‘lov: naqd, karta yoki nasiya",
  drafts: "Kechiktirilgan sotuvlar ro‘yxati",
  cash: "Kassa: ochiq smena va kassadagi naqd pul",
  sales: "Sotuvlar: bugungi savdo va cheklar",
  branches: "Filiallar: har bir filialning savdosi",
  shop: "Do‘konning onlayn sahifasi",
} as const;

export type Screen = keyof typeof SCREENS;

/** An iPhone: titanium rim, side buttons, Dynamic Island, status bar, home indicator, and an app screen inside. */
export function Phone({ screen, className, eager = false }: { screen: Screen; className?: string; eager?: boolean }) {
  return (
    <div className={clsx("lp-phone", className)}>
      <i className="lp-key lp-key-action" aria-hidden="true" />
      <i className="lp-key lp-key-up" aria-hidden="true" />
      <i className="lp-key lp-key-down" aria-hidden="true" />
      <i className="lp-key lp-key-power" aria-hidden="true" />
      <div className="lp-phone-body">
        <div className="lp-phone-screen">
          <div className="lp-status" aria-hidden="true">
            <b>9:41</b>
            <span className="lp-island" />
            <span className="lp-status-icons">
              <svg viewBox="0 0 18 12" width="18" height="12">
                <path d="M1 8h2.6v3H1zM5.4 6H8v5H5.4zM9.8 3.5h2.6V11H9.8zM14.2 1h2.6v10h-2.6z" />
              </svg>
              <svg viewBox="0 0 16 12" width="16" height="12">
                <path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.3-1.3C13.400 1.500 10.800.4 8 .4S2.6 1.5.7 3.3L2 4.600C3.600 3.100 5.7 2.2 8 2.2Zm0 3.500c1.300 0 2.500.5 3.5 1.4l1.3-1.3C11.500 4.600 9.800 3.900 8 3.900s-3.500.7-4.800 1.9l1.3 1.3c1-.9 2.2-1.4 3.5-1.4Zm0 3.400c-.8 0-1.5.3-2 .8L8 11.900l2-2c-.5-.5-1.2-.8-2-.8Z" />
              </svg>
              <svg viewBox="0 0 27 13" width="27" height="13">
                <rect x=".5" y=".5" width="23" height="12" rx="3.500" fill="none" stroke="currentColor" opacity=".4" />
                <rect x="2" y="2" width="20" height="9" rx="2.200" />
                <path d="M25 4.500v4c.8-.3 1.3-1.1 1.3-2s-.5-1.700-1.3-2Z" opacity=".45" />
              </svg>
            </span>
          </div>
          <Image
            key={screen}
            className="lp-shot"
            src={`/landing/${screen}.webp`}
            alt={`1kassa ilovasi. ${SCREENS[screen]}`}
            width={1179}
            height={2334}
            sizes="330px"
            loading={eager ? "eager" : "lazy"}
          />
          <div className="lp-home" aria-hidden="true" />
        </div>
      </div>
      <Sample className="lp-phone-sample" />
    </div>
  );
}
