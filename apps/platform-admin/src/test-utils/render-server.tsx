import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";

/**
 * Render a server page tree to HTML, waiting for async server components.
 *
 * `renderToStaticMarkup` throws "A component suspended while responding to
 * synchronous input" when the tree holds an async server component (for
 * example `RecordLink`, which the tenants, access and intel pages render when
 * AIVO_PLATFORM_CONTROL_PLANE_V2 is on). Next.js renders those; this helper
 * does the same for tests by streaming the tree and waiting until every
 * boundary has resolved. An error inside the tree fails the render.
 */
export async function renderServerMarkup(node: ReactNode): Promise<string> {
  let failure: unknown = null;
  const stream = await renderToReadableStream(<>{node}</>, {
    onError(error) {
      failure ??= error;
    },
  });
  await stream.allReady;
  const html = await new Response(stream).text();
  if (failure) throw failure;
  return html.replace(/<!--\$-->|<!--\/\$-->|<!--\$\?-->|<template[^>]*><\/template>/g, "");
}
