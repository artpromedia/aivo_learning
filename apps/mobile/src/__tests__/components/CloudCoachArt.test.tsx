import * as React from "react";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react-native";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";
import { CloudCoachArt, type CloudCoachPose } from "@mobile/components/CloudCoachArt";

const REPO_ROOT = path.resolve(__dirname, "../../../../..");
const COMPONENT_PATH = path.join(REPO_ROOT, "apps/mobile/src/components/CloudCoachArt.tsx");
const GENERATOR_PATH = path.join(REPO_ROOT, "packages/brand/scripts/cloud-coach-native.mjs");

describe("CX2-4: mobile CloudCoachArt vector component", () => {
  it("matches packages/brand/scripts/cloud-coach-native.mjs byte for byte", () => {
    const generated = execFileSync("node", [GENERATOR_PATH], { cwd: REPO_ROOT, encoding: "utf8" });
    const committed = fs.readFileSync(COMPONENT_PATH, "utf8");
    expect(committed).toBe(generated);
  });

  it("contains zero raw hex colour literals and reads illustration colours from ART", () => {
    const committed = fs.readFileSync(COMPONENT_PATH, "utf8");
    expect(committed.match(/#[0-9A-Fa-f]{3,8}\b/g)).toBeNull();
    expect(committed).toContain("ART.cloudCoachBody");
  });

  it("renders decorative, non-interactive artwork (VoiceOver/TalkBack/switch-scan skip)", () => {
    const { UNSAFE_getByType } = render(<CloudCoachArt pose="wave" size={110} />);
    const rootView = UNSAFE_getByType(View);
    expect(rootView.props.accessible).toBe(false);
    expect(rootView.props["aria-hidden"]).toBe(true);
    expect(rootView.props.style.pointerEvents).toBe("none");
    expect(rootView.props.style.width).toBe(110);
    expect(rootView.props.style.height).toBe(110);
  });

  it("uses icon mode at 24, 32, and 48 dp regardless of pose", () => {
    const iconXml = render(<CloudCoachArt pose="icon" size={48} />).UNSAFE_getByType(SvgXml).props.xml;
    for (const size of [24, 32, 48]) {
      const tree = render(<CloudCoachArt pose="presenting" size={size} />);
      const rootView = tree.UNSAFE_getByType(View);
      const svg = tree.UNSAFE_getByType(SvgXml);
      expect(rootView.props.style.width).toBe(size);
      expect(rootView.props.style.height).toBe(size);
      expect(svg.props.xml).toBe(iconXml);
    }
  });

  it("supports quiet and teen precedence (quiet wins; 80% reserved side) and RTL mirroring once", () => {
    const quietOnlyXml = render(<CloudCoachArt pose="quiet" size={100} />).UNSAFE_getByType(SvgXml).props.xml;
    const teenOnlyXml = render(<CloudCoachArt pose="teen" size={100} />).UNSAFE_getByType(SvgXml).props.xml;

    const quietTree = render(<CloudCoachArt pose="wave" size={100} quiet teen rtl />);
    const quietView = quietTree.UNSAFE_getByType(View);
    const quietSvg = quietTree.UNSAFE_getByType(SvgXml);
    expect(quietView.props.style.transform).toEqual([{ scaleX: -1 }]);
    expect(quietView.props.style.width).toBe(100);
    expect(quietSvg.props.override).toEqual({ width: 80, height: 80 });
    expect(quietSvg.props.xml).toBe(quietOnlyXml);

    const teenTree = render(<CloudCoachArt pose="wave" size={100} teen rtl={false} />);
    const teenView = teenTree.UNSAFE_getByType(View);
    const teenSvg = teenTree.UNSAFE_getByType(SvgXml);
    expect(teenView.props.style.transform).toBeUndefined();
    expect(teenSvg.props.override).toEqual({ width: 80, height: 80 });
    expect(teenSvg.props.xml).toBe(teenOnlyXml);
  });

  it("renders every approved pose offline without throwing", () => {
    const poses: CloudCoachPose[] = [
      "wave", "presenting", "pointing", "hint", "reading",
      "listening", "break", "adult", "well-done", "quiet", "teen", "icon",
    ];
    for (const pose of poses) {
      const { UNSAFE_getByType } = render(<CloudCoachArt pose={pose} size={96} />);
      expect(UNSAFE_getByType(View).props.accessible).toBe(false);
    }
  });

  it("removes all raw cloud-coach.png references from the seven migrated mobile screen files", () => {
    const migrated = [
      "apps/mobile/src/screens/Login.tsx",
      "apps/mobile/src/screens/Onboarding.tsx",
      "apps/mobile/src/screens/Homework.tsx",
      "apps/mobile/src/screens/Tutors.tsx",
      "apps/mobile/src/features/activation-v2/screens/WelcomeScreen.tsx",
      "apps/mobile/src/features/activation-v2/screens/PreviewScreen.tsx",
      "apps/mobile/src/features/activation-v2/screens/HandoffScreens.tsx",
    ];
    for (const rel of migrated) {
      const src = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
      expect(src).not.toContain("cloud-coach.png");
      expect(src).toContain("CloudCoachArt");
    }
  });
});
