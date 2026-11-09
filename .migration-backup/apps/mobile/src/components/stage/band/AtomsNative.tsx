import * as React from "react";
import type { BandRendererNativeProps } from "./bandNativeUi";
import { P4NativeWorkbench } from "./P4NativeWorkbench";
export function AtomsNative(props: BandRendererNativeProps & { prefersReducedMotion?: boolean }) { return <P4NativeWorkbench {...props} kind="atoms" />; }
