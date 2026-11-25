import type { ReactNode } from 'react';
import './Gallery.css';

export function StudioHero({
  title,
  subtitle,
  imageSrc = '/aivo-studios/studio-table.webp',
  subtitleRole,
  testId,
  children,
}: {
  title: string;
  subtitle: string;
  imageSrc?: string | null;
  subtitleRole?: 'status' | 'alert';
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <header className="aivo-gallery-hero" data-testid={testId}>
      {imageSrc && (
        <img src={imageSrc} alt="" className="aivo-gallery-hero-image" />
      )}
      <div className="aivo-gallery-hero-copy">
        <h1>{title}</h1>
        {subtitle && <p role={subtitleRole}>{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}
