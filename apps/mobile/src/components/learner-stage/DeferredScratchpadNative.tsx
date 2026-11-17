import * as React from "react";
export function StageScratchpadNative(props: React.ComponentProps<typeof import("./StageScratchpadNative").StageScratchpadNative>) {
  const [activated, setActivated] = React.useState(false);
  React.useEffect(() => { if (props.open) setActivated(true); }, [props.open]);
  if (!activated && !props.open) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { StageScratchpadNative: Scratchpad } = require("./StageScratchpadNative") as typeof import("./StageScratchpadNative");
  return <Scratchpad {...props} />;
}
