import React from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { COLOR, FONT, SAFE_BOX, TYPE, WEIGHT } from "../../brand/tokens";
import { RU_SPECIALS, UZ_CYRILLIC_SPECIALS, UZ_LATIN_SPECIALS, uz } from "../../brand/text";
import { BrandMark } from "../../components/BrandMark";
import { Headline } from "../../components/Headline";
import { LogoEnd } from "../../components/LogoEnd";
import { evenCaptions } from "../../components/Subtitles";
import { fadeInOut, progress } from "../../lib/motion";
import { ReelFrame } from "../../templates/ReelFrame";

// Checks the brand kit: logo, headline, subtitles, every special letter (Uzbek Latin, Uzbek Cyrillic,
// Russian), safe zones. 5 s: 3 s of type, then the 2 s logo ending.

export const brandTestSchema = z.object({ guides: z.boolean() });

const SUB_TEXT =
  "O‘zbekcha: g‘alla, sho‘rva, ma’lumot. Ўзбекча: ғалла, шўрва, ҳисоб, қарз. Русский: щи, съезд, ёлка.";

const Specimen: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows = [
    { label: "UZ lotin", text: UZ_LATIN_SPECIALS },
    { label: "UZ кирилл", text: UZ_CYRILLIC_SPECIALS },
    { label: "RU", text: RU_SPECIALS },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rows.map((r, i) => {
        const p = progress(frame, 0.5 * fps + i * 4, 0.4 * fps);
        return (
          <div key={r.label} style={{ opacity: p, translate: `${(1 - p) * -24}px 0px` }}>
            <div style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.textOnDarkMuted }}>{r.label}</div>
            <div style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: TYPE.label + 4, color: COLOR.textOnDark }}>{uz(r.text)}</div>
          </div>
        );
      })}
    </div>
  );
};

const TypeScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const o = fadeInOut(frame, 0, 3 * fps, 1, 6);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div
        style={{
          position: "absolute",
          left: SAFE_BOX.x,
          top: SAFE_BOX.y,
          width: SAFE_BOX.width,
          display: "flex",
          flexDirection: "column",
          gap: 36,
        }}
      >
        <BrandMark size={64} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Headline text="Do‘koningiz *bir joyda.*" size={TYPE.headline} delay={4} />
          <Headline text="Магазин — *в одном* месте." size={TYPE.headlineMin} delay={12} />
        </div>
        <Specimen />
      </div>
    </AbsoluteFill>
  );
};

export const BrandTest: React.FC<z.infer<typeof brandTestSchema>> = ({ guides }) => {
  const { fps } = useVideoConfig();
  return (
    <ReelFrame guides={guides} captions={evenCaptions(SUB_TEXT, 200, 2900)}>
      <Sequence durationInFrames={3 * fps} name="Type">
        <TypeScene />
      </Sequence>
      <Audio src={staticFile("episodes/brand-test/bed.wav")} volume={0.5} />
      <Sequence from={3 * fps - 8} durationInFrames={20} name="Whoosh">
        <Audio src={staticFile("shared/sfx/whoosh.wav")} volume={0.35} />
      </Sequence>
      <Sequence from={3 * fps + 10} durationInFrames={15} name="Scan beep">
        <Audio src={staticFile("shared/sfx/scan-beep.mp3")} volume={0.6} />
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={2 * fps} name="Logo end">
        <LogoEnd line="Kassa, ombor, moliya, nasiya — bir joyda" />
      </Sequence>
    </ReelFrame>
  );
};
