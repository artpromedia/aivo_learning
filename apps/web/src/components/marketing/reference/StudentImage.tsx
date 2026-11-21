import { studentAssets, type StudentBand } from "./assets";
import styles from "./reference.module.css";

type StudentImageProps = {
  band: StudentBand;
  priority?: boolean;
  sizes?: string;
  className?: string;
};

export function StudentImage({ band, priority = false, sizes = "(max-width: 760px) 92vw, 48vw", className = "" }: StudentImageProps) {
  const sources = studentAssets(band);
  const image = sources.find((asset) => asset.width === 1000);
  if (!image) throw new Error(`Unknown student image band: ${band}`);
  return (
    // Native img preserves the handoff's pre-sized WebP candidates without re-encoding.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.path}
      srcSet={sources.map((asset) => `${asset.path} ${asset.width}w`).join(", ")}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={`${styles.studentImage} ${className}`}
    />
  );
}
