import React from "react";
import { Composition, Folder } from "remotion";
import { VIDEO } from "./brand/tokens";
import { loadBrandFonts } from "./brand/fonts";
import { BrandTest, brandTestSchema } from "./episodes/brand-test/BrandTest";
import { KASSA_HISOBI_SECONDS, KassaHisobi, kassaHisobiSchema } from "./episodes/2026-12-06-kassa-hisobi/Episode";
import { KASSA_TEASER_FRAMES, KassaFarqiTeaser, kassaTeaserSchema } from "./episodes/2026-12-06-kassa-farqi/Teaser";
import { QARZ_TEASER_FRAMES, QarzDaftariTeaser, qarzTeaserSchema } from "./episodes/2026-12-06-qarz-daftari/Teaser";

loadBrandFonts();

// Every composition is 1080x1920 at 30 fps. Register each episode in the "Episodes" folder with its
// date-slug id (e.g. 2026-12-10-nasiya-hook). Approved episodes are frozen: don't edit them.
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Folder name="Tests">
        <Composition
          id="BrandTest"
          component={BrandTest}
          schema={brandTestSchema}
          defaultProps={{ guides: true }}
          durationInFrames={5 * VIDEO.fps}
          fps={VIDEO.fps}
          width={VIDEO.width}
          height={VIDEO.height}
        />
      </Folder>
      <Folder name="Episodes">
        <Composition
          id="2026-12-06-kassa-hisobi"
          component={KassaHisobi}
          schema={kassaHisobiSchema}
          defaultProps={{ guides: false }}
          durationInFrames={KASSA_HISOBI_SECONDS * VIDEO.fps}
          fps={VIDEO.fps}
          width={VIDEO.width}
          height={VIDEO.height}
        />
        <Composition
          id="2026-12-06-qarz-daftari-teaser"
          component={QarzDaftariTeaser}
          schema={qarzTeaserSchema}
          defaultProps={{ guides: false }}
          durationInFrames={QARZ_TEASER_FRAMES}
          fps={VIDEO.fps}
          width={VIDEO.width}
          height={VIDEO.height}
        />
        <Composition
          id="2026-12-06-kassa-farqi-teaser"
          component={KassaFarqiTeaser}
          schema={kassaTeaserSchema}
          defaultProps={{ guides: false }}
          durationInFrames={KASSA_TEASER_FRAMES}
          fps={VIDEO.fps}
          width={VIDEO.width}
          height={VIDEO.height}
        />
      </Folder>
    </>
  );
};
