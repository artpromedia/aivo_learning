/** `next/image` replacement: a plain <img> honoring fill/priority/sizes. */
import * as React from "react";

type StaticImport = { src: string; width?: number; height?: number };

export type ImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height"> & {
  src: string | StaticImport;
  width?: number | `${number}`;
  height?: number | `${number}`;
  fill?: boolean;
  priority?: boolean;
  quality?: number;
  placeholder?: string;
  blurDataURL?: string;
  unoptimized?: boolean;
  loader?: unknown;
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const Image = React.forwardRef<HTMLImageElement, ImageProps>(function Image(
  { src, width, height, fill, priority, quality: _q, placeholder: _p, blurDataURL: _b, unoptimized: _u, loader: _l, style, loading, ...rest },
  ref,
) {
  const raw = typeof src === "string" ? src : src.src;
  const resolved = raw.startsWith("/") && !raw.startsWith("//") ? BASE + raw : raw;
  const fillStyle: React.CSSProperties | undefined = fill
    ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style }
    : style;
  return (
    <img
      ref={ref}
      src={resolved}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      loading={loading ?? (priority ? "eager" : "lazy")}
      decoding="async"
      style={fillStyle}
      {...(priority ? { fetchPriority: "high" as const } : {})}
      {...rest}
    />
  );
});

export default Image;
