"use client";

import * as React from "react";
import { Lock, Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/primitives/Input";

/** Password field with a show/hide toggle (reused across auth screens). */
export function PasswordInput(props: Omit<InputProps, "type" | "leftIcon" | "rightIcon">) {
  const [show, setShow] = React.useState(false);
  return (
    <Input
      type={show ? "text" : "password"}
      leftIcon={<Lock className="size-[18px]" aria-hidden />}
      rightIcon={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="flex text-muted-faint hover:text-muted-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded"
        >
          {show ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      }
      {...props}
    />
  );
}
