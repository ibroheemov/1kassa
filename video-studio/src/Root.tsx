import React from "react";
import { Composition, Folder } from "remotion";
import { VIDEO } from "./brand/tokens";
import { loadBrandFonts } from "./brand/fonts";
import { BrandTest, brandTestSchema } from "./episodes/brand-test/BrandTest";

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
      <Folder name="Episodes">{/* episodes go here */}</Folder>
    </>
  );
};
