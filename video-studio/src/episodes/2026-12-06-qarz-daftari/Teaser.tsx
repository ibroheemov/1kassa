import React from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { COLOR, RADIUS, SAFE, SAFE_BOX, TYPE } from "../../brand/tokens";
import { Headline } from "../../components/Headline";
import { LogoEnd } from "../../components/LogoEnd";
import { NotebookPage } from "../../components/NotebookPage";
import { PhoneFrame, PHONE } from "../../components/PhoneFrame";
import { QarzDaftariMock } from "../../components/QarzDaftariMock";
import { SpeechBubble } from "../../components/SpeechBubble";
import { EASE, progress } from "../../lib/motion";
import { ReelFrame } from "../../templates/ReelFrame";

// "Qarz daftaringiz" teaser: 15 s, music + on-screen text, no voice (DRAFT, script not approved yet).
// 120 bpm: one bar = 2 s = 60 frames. Cuts land on bars (0, 90 = mid-bar hit, 180, 330, 390).

export const qarzTeaserSchema = z.object({ guides: z.boolean() });
export const QARZ_TEASER_FRAMES = 450;
const EP = "episodes/2026-12-06-qarz-daftari";

const ENTRIES = [
  { name: "Aziz aka", amount: "450 000", strikeAt: 22 },
  { name: "Dilnoza", amount: "1 200 000", smudge: true },
  { name: "Rustam", amount: "???" },
  { name: "Sardor", amount: "780 000", strikeAt: 44 },
  { name: "Malika opa", amount: "320 000", strikeAt: 64 },
  { name: "Bobur", amount: "2 100 000", smudge: true },
  { name: "Javohir", amount: "95 000" },
  { name: "Nilufar", amount: "640 000", strikeAt: 120 },
  { name: "Kamola", amount: "1 050 000" },
  { name: "Otabek", amount: "210 000", smudge: true },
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

const NotebookScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Slow push on the page; a small tilt so it reads as a real object.
  const scale = interpolate(frame, [0, 6 * fps], [1.08, 1.22], { extrapolateRight: "clamp", easing: EASE.inOut });
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ scale, rotate: "-3deg", translate: "0px 330px" }}>
        <NotebookPage entries={ENTRIES} />
      </AbsoluteFill>
      {/* Tear across the bottom of the page */}
      <div
        style={{
          position: "absolute",
          left: -40,
          right: -40,
          bottom: 0,
          height: 260,
          backgroundColor: COLOR.navyDeep,
          clipPath: "polygon(0% 40%, 6% 22%, 13% 46%, 21% 18%, 30% 40%, 38% 14%, 47% 36%, 55% 20%, 64% 44%, 72% 16%, 81% 38%, 89% 22%, 100% 42%, 100% 100%, 0% 100%)",
          opacity: progress(frame, 3 * fps, 0.3 * fps),
        }}
      />
      <Sequence durationInFrames={3 * fps} name="Hook">
        <Panel>
          <Headline text="Qarz daftaringizda har oy qancha pul *yo‘qoladi?*" size={TYPE.headlineMin} delay={-14} stagger={2} />
        </Panel>
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={3 * fps} name="No date">
        <Panel>
          <Headline text="Sana yo‘q. *Sahifa yirtilgan.*" size={TYPE.headline} stagger={3} />
        </Panel>
      </Sequence>
      <Sequence from={4.2 * fps} durationInFrames={1.8 * fps} name="Bubble">
        <div style={{ position: "absolute", left: SAFE.left + 40, top: 860 }}>
          <SpeechBubble text="«Men to‘laganman-ku!»" size={TYPE.headline} />
        </div>
      </Sequence>
    </AbsoluteFill>
  );
};

const ROWS = [
  { name: "Aziz aka", total: 450000, paid: 0, due: "12-dekabrgacha", status: "open" as const },
  { name: "Dilnoza", total: 1200000, paid: 400000, due: "2 kun kechikdi", status: "overdue" as const },
  { name: "Sardor", total: 780000, paid: 780000, due: "To‘landi", status: "paid" as const },
];

const AppScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = progress(frame, 0, 0.6 * fps);
  const words = [
    { at: 0, text: "*Kim?*" },
    { at: 1.2, text: "*Qancha?*" },
    { at: 2.2, text: "*Qachongacha?*" },
    { at: 3.4, text: "Kim *kechikdi?*" },
  ];
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navy }}>
      {words.map((w, i) => {
        const next = words[i + 1]?.at ?? 99;
        return (
          <Sequence key={w.text} from={Math.round(w.at * fps)} durationInFrames={Math.round((next - w.at) * fps)} name={w.text} layout="none">
            <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top, width: SAFE_BOX.width }}>
              <Headline text={w.text} size={TYPE.headline} stagger={2} />
            </div>
          </Sequence>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: SAFE.left + (SAFE_BOX.width - PHONE.width) / 2,
          top: SAFE.top + 120,
          translate: `0px ${(1 - rise) * 900}px`,
        }}
      >
        <PhoneFrame>
          <QarzDaftariMock rows={ROWS} rowsInAt={Math.round(0.5 * fps)} rowStagger={5} countFrom={Math.round(0.7 * fps)} overdueAt={Math.round(3.4 * fps)} />
        </PhoneFrame>
      </div>
    </AbsoluteFill>
  );
};

const CloseScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // The paper page falls away behind the line.
  const fall = progress(frame, 0, 0.7 * fps, EASE.in);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navy, overflow: "hidden" }}>
      <AbsoluteFill style={{ translate: `0px ${fall * 1900}px`, rotate: `${-3 + fall * 8}deg`, scale: 0.9 }}>
        <NotebookPage entries={ENTRIES.slice(0, 6)} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top + 380, width: SAFE_BOX.width }}>
        <Headline text="Daftarni *yoping.*" size={TYPE.hero} delay={8} stagger={4} />
      </div>
    </AbsoluteFill>
  );
};

export const QarzDaftariTeaser: React.FC<z.infer<typeof qarzTeaserSchema>> = ({ guides }) => {
  const { fps } = useVideoConfig();
  return (
    <ReelFrame guides={guides}>
      <Sequence durationInFrames={6 * fps} name="1 Notebook">
        <NotebookScene />
      </Sequence>
      <Sequence from={6 * fps} durationInFrames={5 * fps} name="2 App">
        <AppScene />
      </Sequence>
      <Sequence from={11 * fps} durationInFrames={2 * fps} name="3 Close">
        <CloseScene />
      </Sequence>
      <Sequence from={13 * fps} durationInFrames={2 * fps} name="4 Logo">
        <LogoEnd line="Qarz daftari endi telefoningizda" />
      </Sequence>

      <Audio src={staticFile(`${EP}/bed.wav`)} volume={0.55} />
      {[22, 44, 64, 120].map((f) => (
        <Sequence key={f} from={f} durationInFrames={10} name="Strike tick">
          <Audio src={staticFile("shared/sfx/tick.wav")} volume={0.4} />
        </Sequence>
      ))}
      <Sequence from={Math.round(4.2 * fps)} durationInFrames={12} name="Bubble pop">
        <Audio src={staticFile("shared/sfx/pop.wav")} volume={0.5} />
      </Sequence>
      <Sequence from={6 * fps - 10} durationInFrames={20} name="Whoosh">
        <Audio src={staticFile("shared/sfx/whoosh.wav")} volume={0.35} />
      </Sequence>
      {[0.5, 0.67, 0.83].map((t) => (
        <Sequence key={t} from={Math.round((6 + t) * fps)} durationInFrames={10} name="Row tick">
          <Audio src={staticFile("shared/sfx/tick.wav")} volume={0.25} />
        </Sequence>
      ))}
      <Sequence from={Math.round(9.4 * fps)} durationInFrames={15} name="Tab beep">
        <Audio src={staticFile("shared/sfx/scan-beep.mp3")} volume={0.45} />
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
