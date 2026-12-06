import React from "react";
import { Composition } from "remotion";
import { AntikytheraShort, ANTIKYTHERA_FRAMES } from "./videos/antikythera/AntikytheraShort";
import { LookShowcase, LOOK_SHOWCASE_FRAMES } from "./videos/antikythera/LookShowcase";
import { FPS } from "./videos/antikythera/story";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="AntikytheraShort"
      component={AntikytheraShort}
      durationInFrames={ANTIKYTHERA_FRAMES}
      fps={FPS}
      width={720}
      height={1280}
    />
    <Composition
      id="LookShowcase"
      component={LookShowcase}
      durationInFrames={LOOK_SHOWCASE_FRAMES}
      fps={FPS}
      width={720}
      height={1280}
    />
  </>
);
