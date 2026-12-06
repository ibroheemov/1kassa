import React from "react";
import { Audio } from "@remotion/media";
import type { Caption } from "@remotion/captions";
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { COLOR, RADIUS, SAFE, SAFE_BOX, TYPE } from "../../brand/tokens";
import { FootageSlot } from "../../components/FootageSlot";
import { Headline } from "../../components/Headline";
import { KassaPagesMock } from "../../components/KassaPagesMock";
import { LogoEnd } from "../../components/LogoEnd";
import { PhoneFrame, PHONE } from "../../components/PhoneFrame";
import { evenCaptions } from "../../components/Subtitles";
import { progress } from "../../lib/motion";
import { ReelFrame } from "../../templates/ReelFrame";

// Shohjahon's script "Kassada qancha pul bo'lishi kerak edi?" (33 s). ANIMATIC: footage slots until the
// clips exist (set FOOTAGE below), voice lines timed with placeholder even captions until the real voice
// and captions.json exist.

export const kassaHisobiSchema = z.object({ guides: z.boolean() });
export const KASSA_HISOBI_SECONDS = 33;
const EP = "episodes/2026-12-06-kassa-hisobi";

// Drop prepared clips in public/episodes/2026-12-06-kassa-hisobi/ and put their names here.
const FOOTAGE: Record<"s1" | "s2" | "s3" | "s5", string | undefined> = { s1: undefined, s2: undefined, s3: undefined, s5: undefined };

// Spoken lines with their planned start/end (seconds). Replaced by captions.json once the voice exists.
const LINES: [string, number, number][] = [
  ["Do'kon yopildi. Endi kassani sanash kerak...", 0.6, 3.8],
  ["Bir daqiqa... bu pul qayerga ketdi?", 5.4, 7.6],
  ["Hisob-kitob to'g'ri kelmayapti. Bir joyda xatolik bor. Lekin qayerda?", 7.9, 11.8],
  ["Har kuni shu holatni boshdan kechirish shartmi?", 12.5, 15.4],
  ["1kassa bilan bugungi savdoni va kassada aynan qancha pul bo'lishi kerakligini bir bosishda ko'ring.", 17.4, 24.8],
  ["Kunning oxirida taxmin emas, aniq hisob kerak.", 26.4, 29.4],
];
const CAPTIONS: Caption[] = LINES.flatMap(([text, a, b]) => evenCaptions(text, a * 1000, b * 1000));

const TopText: React.FC<{ text: string; size?: number }> = ({ text, size = TYPE.headline }) => (
  <div
    style={{
      position: "absolute",
      left: SAFE.left - 24,
      top: SAFE.top,
      width: SAFE_BOX.width + 48,
      backgroundColor: COLOR.navy,
      borderRadius: RADIUS.card,
      padding: "34px 24px 40px",
      boxShadow: `0 30px 80px ${COLOR.scrim}`,
    }}
  >
    <Headline text={text} size={size} delay={-10} stagger={2} />
  </div>
);

const PhoneScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = progress(frame, 0, 0.6 * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navy }}>
      <Sequence from={Math.round(5.2 * fps)} name="1 bosish" layout="none">
        <div style={{ position: "absolute", left: SAFE.left, top: SAFE.top, width: SAFE_BOX.width }}>
          <Headline text="1 bosish. *Aniq hisob.*" size={TYPE.headlineMin} stagger={3} />
        </div>
      </Sequence>
      <div style={{ position: "absolute", left: SAFE.left + (SAFE_BOX.width - PHONE.width) / 2, top: SAFE.top + 230, translate: `0px ${(1 - rise) * 900}px` }}>
        <PhoneFrame>
          <KassaPagesMock
            todaySales={6850000}
            receipts={214}
            drawer={{ name: "Asosiy kassa", cashier: "Dilshod", cash: 4200000 }}
            countFrom={Math.round(0.8 * fps)}
            switchAt={Math.round(3.6 * fps)}
          />
        </PhoneFrame>
      </div>
    </AbsoluteFill>
  );
};

const LightsOff: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // The lights go off at the end of scene 5: a quick dip to black, no flash.
  const o = interpolate(frame, [4.2 * fps, 4.5 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ backgroundColor: "#000", opacity: o }} />;
};

export const KassaHisobi: React.FC<z.infer<typeof kassaHisobiSchema>> = ({ guides }) => {
  const { fps } = useVideoConfig();
  return (
    <ReelFrame guides={guides} captions={CAPTIONS}>
      <Sequence durationInFrames={5 * fps} name="1 Problem">
        <FootageSlot src={FOOTAGE.s1} shot="Kechki payt. Do‘kon egasi kassadagi pulni sanayapti, yana bir marta. Stolda cheklar, kalkulyator, pul." />
        <TopText text="Kassada qancha pul bo'lishi *kerak edi?*" />
      </Sequence>
      <Sequence from={5 * fps} durationInFrames={7 * fps} name="2 Confusion">
        <FootageSlot src={FOOTAGE.s2} shot="Kalkulyatorga qaraydi, qoshlarini chimiradi, pulni yana sanaydi. Yuzida tushunmovchilik." />
        <Sequence from={Math.round(2.8 * fps)} layout="none" name="Text">
          <TopText text="Hisob *mos kelmayapti...*" />
        </Sequence>
      </Sequence>
      <Sequence from={12 * fps} durationInFrames={5 * fps} name="3 Realization">
        <FootageSlot src={FOOTAGE.s3} shot="Kamera puldan yuziga o‘tadi. Charchagan. Telefoniga qaraydi." push={1.1} />
      </Sequence>
      <Sequence from={17 * fps} durationInFrames={9 * fps} name="4 Solution">
        <PhoneScene />
      </Sequence>
      <Sequence from={26 * fps} durationInFrames={5 * fps} name="5 Payoff">
        <FootageSlot src={FOOTAGE.s5} shot="Xotirjam. Daftarni yopadi, telefonni qo‘yadi, do‘kon chiroqlarini o‘chiradi." />
        <LightsOff />
      </Sequence>
      <Sequence from={31 * fps} durationInFrames={2 * fps} name="6 Logo">
        <LogoEnd line="Kassa hisobini osonlashtiring." cta="Sizda ham shunday bo'lganmi? Izohlarda yozing." />
      </Sequence>

      {/* Music: quiet tense bed, then confident from the turn in scene 3 */}
      <Sequence durationInFrames={17 * fps} name="Music tense">
        <Audio src={staticFile(`${EP}/bed-tense.wav`)} volume={(f) => interpolate(f, [0, 15 * fps, 17 * fps], [0.3, 0.3, 0], { extrapolateRight: "clamp" })} />
      </Sequence>
      <Sequence from={16 * fps} durationInFrames={17 * fps} name="Music confident">
        <Audio src={staticFile(`${EP}/bed-confident.wav`)} volume={(f) => interpolate(f, [0, fps], [0, 0.4], { extrapolateRight: "clamp" })} />
      </Sequence>
      {/* Clock ticks through the tense part, cash counting in scenes 1 and 2 */}
      {Array.from({ length: 12 }, (_, i) => (
        <Sequence key={`clock${i}`} from={i * fps} durationInFrames={6} name="Clock">
          <Audio src={staticFile("shared/sfx/clock.wav")} volume={0.35} />
        </Sequence>
      ))}
      {[0.3, 2.2, 9.6].map((t) => (
        <Sequence key={`cash${t}`} from={Math.round(t * fps)} durationInFrames={Math.round(1.6 * fps)} name="Cash count">
          <Audio src={staticFile("shared/sfx/cash-count.wav")} volume={0.45} />
        </Sequence>
      ))}
      <Sequence from={17 * fps - 10} durationInFrames={20} name="Whoosh">
        <Audio src={staticFile("shared/sfx/whoosh.wav")} volume={0.3} />
      </Sequence>
      <Sequence from={17 * fps + Math.round(3.6 * fps)} durationInFrames={10} name="Tap">
        <Audio src={staticFile("shared/sfx/tick.wav")} volume={0.4} />
      </Sequence>
      <Sequence from={31 * fps + 10} durationInFrames={15} name="Logo beep">
        <Audio src={staticFile("shared/sfx/scan-beep.mp3")} volume={0.55} />
      </Sequence>
    </ReelFrame>
  );
};
