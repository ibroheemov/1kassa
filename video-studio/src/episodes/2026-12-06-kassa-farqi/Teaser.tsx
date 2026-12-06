import React from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { COLOR, FONT, RADIUS, SAFE, SAFE_BOX, TYPE, WEIGHT } from "../../brand/tokens";
import { uz } from "../../brand/text";
import { Headline } from "../../components/Headline";
import { LogoEnd } from "../../components/LogoEnd";
import { PhoneFrame, PHONE } from "../../components/PhoneFrame";
import { ReceiptTape } from "../../components/ReceiptTape";
import { ShiftCloseMock } from "../../components/ShiftCloseMock";
import { EASE, progress } from "../../lib/motion";
import { ReelFrame } from "../../templates/ReelFrame";

// "Kassada qancha pul bo‘lishi kerak edi?" teaser: 15 s, music + on-screen text, no voice (DRAFT).
// 120 bpm, bar = 2 s. Cuts at 0, 6, 11, 13 s.

export const kassaTeaserSchema = z.object({ guides: z.boolean() });
export const KASSA_TEASER_FRAMES = 450;
const EP = "episodes/2026-12-06-kassa-farqi";

const LINES = [
  { label: "Non x4", amount: "16 000" },
  { label: "Sut 1 l", amount: "13 500" },
  { label: "Guruch 5 kg", amount: "92 000" },
  { label: "Choy", amount: "28 000" },
  { label: "Shakar 2 kg", amount: "26 000" },
  { label: "Yog‘ 1 l", amount: "24 000" },
  { label: "Tuxum 10", amount: "19 000" },
  { label: "Un 10 kg", amount: "85 000" },
  { label: "Sovun", amount: "9 500" },
  { label: "Makaron", amount: "11 000" },
  { label: "Pomidor pastasi", amount: "17 000" },
  { label: "Suv 1.5 l", amount: "5 000" },
  { label: "Shokolad", amount: "14 000" },
  { label: "Qand", amount: "21 000" },
];

const Panel: React.FC<{ children: React.ReactNode; top?: number }> = ({ children, top = SAFE.top }) => (
  <div
    style={{
      position: "absolute",
      left: SAFE.left - 24,
      top,
      width: SAFE_BOX.width + 48,
      backgroundColor: COLOR.navy,
      borderRadius: RADIUS.card,
      padding: "34px 24px 40px",
      boxShadow: `0 30px 80px ${COLOR.scrim}`,
    }}
  >
    {children}
  </div>
);

const MoneyRow: React.FC<{ label: string; value: string; at: number; color?: string }> = ({ label, value, at, color = COLOR.textOnDark }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = progress(frame, at, 0.35 * fps);
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", opacity: p, translate: `${(1 - p) * -40}px 0px` }}>
      <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: 52, color: COLOR.textOnDarkMuted }}>{uz(label)}</span>
      <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.black, fontSize: TYPE.headlineMin, color, letterSpacing: "-0.03em" }}>{uz(value)}</span>
    </div>
  );
};

const TillScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dim = interpolate(frame, [3 * fps, 3.3 * fps], [0, 0.45], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const minus = progress(frame, 4.4 * fps, 0.3 * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navyDeep, overflow: "hidden" }}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 420, rotate: "2deg", scale: interpolate(frame, [0, 6 * fps], [1.02, 1.12], { easing: EASE.inOut }) }}>
        <ReceiptTape lines={LINES} total={{ label: "Bugun jami", amount: "4 200 000" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: COLOR.navyDeep, opacity: dim }} />
      <Sequence durationInFrames={3 * fps} name="Hook">
        <Panel>
          <Headline text="Kassada qancha pul bo‘lishi *kerak edi?*" size={TYPE.headline} delay={-12} stagger={2} />
        </Panel>
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={3 * fps} name="Mismatch">
        <Panel top={SAFE.top + 140}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, padding: "0 16px" }}>
            <MoneyRow label="Daftarda" value="4 200 000" at={0} />
            <MoneyRow label="Qo‘lda" value="3 950 000" at={0.6 * fps} />
            <div style={{ borderTop: `3px solid ${COLOR.navy2}`, margin: "6px 0" }} />
            <div style={{ opacity: minus, scale: 1.12 - 0.12 * minus, transformOrigin: "left center" }}>
              <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.black, fontSize: TYPE.hero, color: COLOR.danger, letterSpacing: "-0.04em" }}>−250 000</span>
            </div>
            <div style={{ opacity: progress(frame, 3 * fps + 1.9 * fps, 0.3 * fps) }}>
              <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.black, fontSize: TYPE.headlineMin, color: COLOR.accent, letterSpacing: "-0.03em" }}>{uz("qayerga ketdi?")}</span>
            </div>
          </div>
        </Panel>
      </Sequence>
    </AbsoluteFill>
  );
};

const AppScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = progress(frame, 0, 0.6 * fps);
  const words = [
    { at: 0, text: "Har bir sotuv *o‘zi yoziladi.*" },
    { at: 1.8, text: "Kassir *sanaydi.*" },
    { at: 3.2, text: "1kassa *farqni* ko‘rsatadi." },
  ];
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navy }}>
      {words.map((w, i) => {
        const next = words[i + 1]?.at ?? 99;
        return (
          <Sequence key={w.text} from={Math.round(w.at * fps)} durationInFrames={Math.round((next - w.at) * fps)} name={w.text} layout="none">
            <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top, width: SAFE_BOX.width }}>
              <Headline text={w.text} size={TYPE.headlineMin} stagger={2} />
            </div>
          </Sequence>
        );
      })}
      <div style={{ position: "absolute", left: SAFE.left + (SAFE_BOX.width - PHONE.width) / 2, top: SAFE.top + 220, translate: `0px ${(1 - rise) * 900}px` }}>
        <PhoneFrame>
          <ShiftCloseMock counted={3950000} difference={-250000} typeFrom={Math.round(1.9 * fps)} typeFrames={22} resultAt={Math.round(3.3 * fps)} />
        </PhoneFrame>
      </div>
    </AbsoluteFill>
  );
};

const ClaimScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fall = progress(frame, 0, 0.7 * fps, EASE.in);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navy, overflow: "hidden" }}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 300, translate: `0px ${fall * 1900}px`, rotate: `${2 + fall * 6}deg` }}>
        <ReceiptTape lines={LINES.slice(0, 8)} speed={0} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top + 300, width: SAFE_BOX.width }}>
        <Headline text="Taxmin emas. *Hisob.*" size={TYPE.hero} delay={8} stagger={4} />
      </div>
    </AbsoluteFill>
  );
};

export const KassaFarqiTeaser: React.FC<z.infer<typeof kassaTeaserSchema>> = ({ guides }) => {
  const { fps } = useVideoConfig();
  const typeStart = 6 * fps + Math.round(1.9 * fps);
  return (
    <ReelFrame guides={guides}>
      <Sequence durationInFrames={6 * fps} name="1 Till">
        <TillScene />
      </Sequence>
      <Sequence from={6 * fps} durationInFrames={5 * fps} name="2 App">
        <AppScene />
      </Sequence>
      <Sequence from={11 * fps} durationInFrames={2 * fps} name="3 Claim">
        <ClaimScene />
      </Sequence>
      <Sequence from={13 * fps} durationInFrames={2 * fps} name="4 Logo">
        <LogoEnd line="Har bir so‘m hisobda" />
      </Sequence>

      <Audio src={staticFile(`${EP}/bed.wav`)} volume={0.55} />
      {[3 * fps, Math.round(3.6 * fps)].map((f) => (
        <Sequence key={f} from={f} durationInFrames={12} name="Row pop">
          <Audio src={staticFile("shared/sfx/pop.wav")} volume={0.45} />
        </Sequence>
      ))}
      <Sequence from={Math.round(4.4 * fps)} durationInFrames={15} name="Minus hit">
        <Audio src={staticFile("shared/sfx/hit.wav")} volume={0.55} />
      </Sequence>
      <Sequence from={6 * fps - 10} durationInFrames={20} name="Whoosh">
        <Audio src={staticFile("shared/sfx/whoosh.wav")} volume={0.35} />
      </Sequence>
      {Array.from({ length: 7 }, (_, i) => typeStart + Math.round((i * 22) / 7)).map((f) => (
        <Sequence key={f} from={f} durationInFrames={6} name="Key tick">
          <Audio src={staticFile("shared/sfx/tick.wav")} volume={0.3} />
        </Sequence>
      ))}
      <Sequence from={6 * fps + Math.round(3.3 * fps)} durationInFrames={15} name="Result beep">
        <Audio src={staticFile("shared/sfx/scan-beep.mp3")} volume={0.5} />
      </Sequence>
      <Sequence from={11 * fps + 8} durationInFrames={15} name="Hit">
        <Audio src={staticFile("shared/sfx/hit.wav")} volume={0.5} />
      </Sequence>
      <Sequence from={13 * fps + 10} durationInFrames={15} name="Logo beep">
        <Audio src={staticFile("shared/sfx/scan-beep.mp3")} volume={0.6} />
      </Sequence>
    </ReelFrame>
  );
};
