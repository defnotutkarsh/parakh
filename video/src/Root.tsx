import React from "react";
import { Composition } from "remotion";
import { ParakhDay1Teaser } from "./ParakhDay1Teaser";
import { ParakhDay3Skit } from "./ParakhDay3Skit";
import { ParakhDay3Film } from "./ParakhDay3Film";
import { HeardFilm, HEARD_FPS, HEARD_FRAMES } from "./heard/HeardFilm";
import { HeardDemo, DEMO_FRAMES } from "./heard/HeardDemo";
import { HeardShort, SHORT_FRAMES } from "./heard/HeardShort";
import { DAY3_FPS, DAY3_TOTAL_FRAMES } from "./day3Timeline";
import { FILM_FPS, FILM_TOTAL_FRAMES } from "./day3FilmTimeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Heard"
        component={HeardFilm}
        durationInFrames={HEARD_FRAMES}
        fps={HEARD_FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="HeardDemo"
        component={HeardDemo}
        durationInFrames={DEMO_FRAMES}
        fps={HEARD_FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="ParakhDay1Teaser"
        component={ParakhDay1Teaser}
        durationInFrames={600}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="ParakhDay3Skit"
        component={ParakhDay3Skit}
        durationInFrames={DAY3_TOTAL_FRAMES}
        fps={DAY3_FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="ParakhDay3SkitVertical"
        component={ParakhDay3Skit}
        durationInFrames={DAY3_TOTAL_FRAMES}
        fps={DAY3_FPS}
        width={1080}
        height={1920}
      />
      <Composition
        id="ParakhDay3Film"
        component={ParakhDay3Film}
        durationInFrames={FILM_TOTAL_FRAMES}
        fps={FILM_FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="ParakhDay3FilmVertical"
        component={ParakhDay3Film}
        durationInFrames={FILM_TOTAL_FRAMES}
        fps={FILM_FPS}
        width={1080}
        height={1920}
      />
      <Composition
        id="HeardShort"
        component={HeardShort}
        durationInFrames={SHORT_FRAMES}
        fps={HEARD_FPS}
        width={1920}
        height={1080}
        defaultProps={{ standIn: true }}
      />
      <Composition
        id="HeardShortVertical"
        component={HeardShort}
        durationInFrames={SHORT_FRAMES}
        fps={HEARD_FPS}
        width={1080}
        height={1920}
        defaultProps={{ standIn: true }}
      />
    </>
  );
};
