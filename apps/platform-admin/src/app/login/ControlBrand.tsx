import Image from "next/image";
import { useTranslations } from "next-intl";
import styles from "./ControlLogin.module.css";

/**
 * A static engraving. The two cubic segments share a tangent, so the
 * strands cross without seams at any size. Geometry only, no live data.
 * Render the paths on the server, outside the interactive form.
 */
function ContourField() {
  return (
    <svg
      className={styles.field}
      viewBox="0 0 720 420"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
    >
      <g strokeOpacity=".2" strokeWidth=".85">
        <circle cx="453" cy="201" r="167" />
        <circle cx="453" cy="201" r="184" strokeDasharray="2 6" />
        <path d="M453 0v408M30 201h660" strokeDasharray="2 7" />
      </g>
      <g strokeWidth=".9">
        {Array.from({ length: 65 }, (_, i) => {
          // Interpolate the control points in an integer coordinate space.
          const p = i / 64;
          const y = (a: number, b: number) => Math.round(a + (b - a) * p);
          return (
            <path
              key={i}
              strokeOpacity={i % 8 === 0 ? 1 : 0.38 + p * 0.45}
              d={`M-24 ${y(113, 346)} C176 ${y(27, 350)} 198 ${y(442, 54)} 399 ${y(255, 167)} S546 ${y(-19, 384)} 744 ${y(108, 222)}`}
            />
          );
        })}
      </g>
      <g strokeWidth="1.4">
        <path d="M443 34h20M453 24v20M443 368h20M453 358v20M610 201h20M620 191v20M276 201h20M286 191v20" />
        <circle cx="184" cy="218.5" r="4" fill="currentColor" />
        <circle cx="453" cy="201" r="6" fill="currentColor" />
        <circle cx="453" cy="201" r="14" />
      </g>
    </svg>
  );
}

export function ControlBrand() {
  const t = useTranslations("auth.brand");
  const region = process.env.PLATFORM_REGION_LABEL;
  return (
    <div className={styles.brand}>
      <Image
        className={styles.logo}
        src="/assets/aivo-logo-white-sm.png"
        alt="Aivo Learning"
        width={640}
        height={258}
        unoptimized
        priority
      />
      <div className={styles.statement}>
        <p className={styles.kicker}>{t("tagline")}</p>
        <p className={styles.headline}>{t("headline")}</p>
      </div>
      <ContourField />
      {region && <bdi className={styles.region}>{region}</bdi>}
    </div>
  );
}
