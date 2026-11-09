import { useEffect, useState } from "react";
import {
  availabilityKey,
  readEffectiveAvailability,
  type AvailabilityResult,
  type AvailabilityScope,
} from "./effective-availability";
export function useEffectiveAvailability(
  scope: AvailabilityScope,
  enabled = true,
): {
  result: AvailabilityResult;
  retry: () => void;
} {
  const key = JSON.stringify([availabilityKey(scope), enabled]);
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    result: AvailabilityResult;
  }>({ key, result: { status: "loading" } });
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = async (fresh: boolean) => {
      const result = await readEffectiveAvailability(scope, fresh);
      if (!live) return;
      setSnapshot({ key, result });
      if (result.status === "ready")
        timer = setTimeout(
          () => {
            setSnapshot({ key, result: { status: "stale" } });
            void read(true);
          },
          Math.min(2147483647, Math.max(0, result.expiresAt - Date.now())),
        );
      else if (result.status === "stale")
        timer = setTimeout(() => void read(true), 1000);
    };
    setSnapshot({ key, result: { status: "loading" } });
    if (enabled) void read(attempt > 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The serialized key contains every request field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  return {
    result: snapshot.key === key ? snapshot.result : { status: "loading" },
    retry: () => setAttempt((n) => n + 1),
  };
}
