import * as React from "react";
import Svg, { Circle, Ellipse, Line, Path, Rect } from "react-native-svg";
import { ART } from "@mobile/theme";
import { FLAG_PATHS, REST_PATHS } from "./notation";

export function NotationGlyph({ value, rest }: { value: number; rest?: boolean }) {
  const dotted = [3, 6, 12].includes(value), base = dotted ? value / 1.5 : value, ink = ART.notationInk;
  return <Svg viewBox="0 0 50 60" width={36} height={44} accessible={false}>
    {rest ? <>
      {base >= 8 ? <><Rect x={12} y={20} width={20} height={7} fill={ink} /><Line x1={5} x2={40} y1={base === 16 ? 20 : 27} y2={base === 16 ? 20 : 27} stroke={ink} /></> : <>
        <Path d={base === 4 ? REST_PATHS.quarter : base === 2 ? REST_PATHS.eighth : REST_PATHS.sixteenth} fill={base === 4 ? ink : "none"} stroke={ink} strokeWidth={2} />
        {base === 2 && <Circle cx={17} cy={19} r={3.5} fill={ink} />}
        {base === 1 && <><Circle cx={20} cy={15} r={3.5} fill={ink} /><Circle cx={15} cy={27} r={3.5} fill={ink} /></>}
      </>}
    </> : <>
      <Ellipse cx={19} cy={41} rx={base === 16 ? 10 : 7} ry={4} fill={base >= 8 ? "none" : ink} stroke={ink} strokeWidth={2} />
      {base < 16 && <Line x1={26} x2={26} y1={41} y2={10} stroke={ink} strokeWidth={2} />}
      {base <= 2 && FLAG_PATHS.slice(0, base === 1 ? 2 : 1).map((d, i) => <Path key={i} d={d} fill={ink} />)}
    </>}
    {dotted && <Circle cx={42} cy={rest ? 25 : 41} r={2.5} fill={ink} />}
  </Svg>;
}
