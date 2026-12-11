// Preserve the exact invitation path and query when carrying it through the
// verification screen. Browsers treat backslashes as slashes and strip tabs
// and line breaks before interpreting a URL.
export function registrationReturnTo(path?: string | null): string | undefined {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") ||
      path.includes("\\") || /[\r\n\t]/.test(path)) return undefined;
  return path;
}

export function registrationSignIn(path?: string | null): string {
  const destination = registrationReturnTo(path);
  return destination ? "/signin?returnTo=" + encodeURIComponent(destination) : "/signin";
}
