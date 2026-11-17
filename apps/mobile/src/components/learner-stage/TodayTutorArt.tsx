import * as React from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { TutorTileBox } from "@mobile/components/TutorTile";

const art: Record<string, ImageSourcePropType> = {
  nova: require("../../../../web/public/images/tutors/nova.png"),
  sage: require("../../../../web/public/images/tutors/sage.png"),
  spark: require("../../../../web/public/images/tutors/spark.png"),
  chrono: require("../../../../web/public/images/tutors/chrono.png"),
  pixel: require("../../../../web/public/images/tutors/pixel.png"),
  echo: require("../../../../web/public/images/tutors/echo.png"),
  harmony: require("../../../../web/public/images/tutors/harmony.png"),
  atlas: require("../../../../web/public/images/tutors/atlas.png"),
  cadence: require("../../../../web/public/images/tutors/cadence.png"),
  vigor: require("../../../../web/public/images/tutors/vigor.png"),
  lingua: require("../../../../web/public/images/tutors/lingua.png"),
  forge: require("../../../../web/public/images/tutors/forge.png"),
  compass: require("../../../../web/public/images/tutors/compass.png"),
  muse: require("../../../../web/public/images/tutors/muse.png"),
};

export function TodayTutorArt({ tutorId, size }: { tutorId: string; size: number }) {
  const source = Object.hasOwn(art, tutorId) ? art[tutorId] : undefined;
  return source ? <Image source={source} accessible={false} resizeMode="contain" style={{ width: size, height: size }} /> : <TutorTileBox tutorKey={tutorId} size={size} />;
}
