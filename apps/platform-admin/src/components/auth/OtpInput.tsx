"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * Segmented 6-digit OTP input: auto-advance, backspace-to-previous, and
 * paste-to-fill. Calls onComplete when all six digits are present. Digit
 * order is a code, not prose — the row is pinned LTR under RTL locales.
 */
export function OtpInput({ onComplete, disabled }: { onComplete?: (code: string) => void; disabled?: boolean }) {
  const t = useTranslations("auth.mfa");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { refs.current[0]?.focus(); }, []);

  function set(i: number, v: string) {
    const digit = v.replace(/\D/g, "").slice(-1);
    const next = [...code];
    next[i] = digit;
    setCode(next);
    if (digit && refs.current[i + 1]) refs.current[i + 1]!.focus();
    if (next.every((d) => d)) onComplete?.(next.join(""));
  }
  function onKey(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !code[i] && refs.current[i - 1]) refs.current[i - 1]!.focus();
  }
  function onPaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const t = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!t) return;
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < t.length; i++) next[i] = t[i];
    setCode(next);
    refs.current[Math.min(t.length, 5)]?.focus();
    if (next.every((d) => d)) onComplete?.(next.join(""));
  }

  return (
    <div className="flex gap-2.5" dir="ltr">
      {code.map((v, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={v}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={t("digit", { index: i + 1 })}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-[54px] w-full min-w-0 rounded-xl border-[1.5px] text-center font-mono text-xl font-bold text-ink outline-none transition",
            v ? "border-aivo-primary-light bg-aivo-primary/5" : "platform-field border-plane-200 bg-white",
          )}
        />
      ))}
    </div>
  );
}
