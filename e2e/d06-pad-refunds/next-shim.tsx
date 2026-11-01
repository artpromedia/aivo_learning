import React, { useMemo } from "react";
export default function Link({ href, children, ...props }: any) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
export function useSearchParams() {
  return useMemo(() => new URLSearchParams(location.search), []);
}
export function useRouter() {
  return useMemo(
    () => ({
      refresh() {},
      push(url: string) {
        location.href = url;
      },
      replace(url: string) {
        history.replaceState(null, "", url);
      },
    }),
    [],
  );
}
export function usePathname() {
  return location.pathname;
}
export function useParams() {
  return { locale: "en" };
}
