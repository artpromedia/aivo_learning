"use client";

import * as React from "react";
import { Lock, Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/primitives/Input";

/** Password field with a show/hide toggle (reused across auth screens). */
export function PasswordInput({ showLabel = "Show password", hideLabel = "Hide password", ...props }: Omit<InputProps, "type" | "leftIcon" | "rightIcon"> & { showLabel?: string; hideLabel?: string }) {
  const [show, setShow] = React.useState(false);
  return (
    <Input
      type={show ? "text" : "password"}
      leftIcon={<Lock className="size-[18px]" aria-hidden />}
      rightIcon={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? hideLabel : showLabel}
          className="flex min-h-[48px] min-w-[48px] items-center justify-center text-muted hover:text-muted-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded"
        >
          {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      }
      {...props}
    />
  );
}
