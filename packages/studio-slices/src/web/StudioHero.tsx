import * as React from 'react';
import './Gallery.css';

export function StudioHero({
  title,
  subtitle,
  imageSrc = '/aivo-studios/studio-table.webp',
  subtitleRole,
  testId,
  focusTitle,
  children,
}: {
  title: string;
  subtitle: string;
  imageSrc?: string | null;
  subtitleRole?: 'status' | 'alert';
  testId?: string;
  focusTitle?: boolean;
  children?: React.ReactNode;
}) {
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle, title]);
  return (
    <header className="aivo-gallery-hero" data-testid={testId}>
      {imageSrc && (
        <img src={imageSrc} alt="" className="aivo-gallery-hero-image" />
      )}
      <div className="aivo-gallery-hero-copy">
        <h1 ref={titleRef} tabIndex={focusTitle ? -1 : undefined}>{title}</h1>
        {subtitle && <p role={subtitleRole}>{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}
