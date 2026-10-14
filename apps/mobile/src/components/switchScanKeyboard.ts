interface ScanKeyEvent {
  code: string;
  defaultPrevented?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  target?: EventTarget | null;
}

export function switchScanKeyboardAction(event: ScanKeyEvent): "select" | "next" | null {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null;
  const target = event.target as { closest?: (selector: string) => unknown; parentElement?: { closest?: (selector: string) => unknown } } | null;
  const element = typeof target?.closest === "function" ? target : target?.parentElement;
  if (element?.closest?.('input, textarea, select, button, a, [role="button"], [role="textbox"], [role="combobox"], [contenteditable]:not([contenteditable="false"])')) return null;
  if (event.code === "Space" || event.code === "Enter") return "select";
  if (event.code === "ArrowRight") return "next";
  return null;
}
