/** `next/og` is server-only image rendering; unsupported in the browser build. */
export class ImageResponse {
  constructor() {
    throw new Error("ImageResponse (next/og) is server-only and unavailable in the client build");
  }
}
