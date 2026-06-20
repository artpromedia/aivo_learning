"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/primitives/Button";

/** Submit button that reflects the enclosing form's pending state. */
export function AuthSubmitButton({
  children,
  leftIcon,
}: {
  children: React.ReactNode;
  leftIcon?: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" shape="rounded" fullWidth loading={pending} leftIcon={leftIcon}>
      {children}
    </Button>
  );
}
