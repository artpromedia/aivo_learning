import React, { createContext, useContext } from "react";
export const LinkResolver = createContext(undefined);
export function ApprovedLink({ href, ...props }) {
  const resolveHref = useContext(LinkResolver);
  return <a {...props} href={resolveHref?.(href) ?? href} />;
}
