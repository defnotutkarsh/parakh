import React from "react";
import { Composition } from "remotion";
import { ParakhDay1Teaser } from "./ParakhDay1Teaser";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ParakhDay1Teaser"
      component={ParakhDay1Teaser}
      durationInFrames={600}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};
