'use client';

import { useState } from 'react';
import { palettes } from '@/lib/catalog';
import { mediaForProduct } from '@/lib/product-media';
import { MAIN_SITE_URL } from '@/lib/site';
import { Swatches } from './product-card';

export function PadCollection({ standalone = false }: { standalone?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const color = selected ?? 0;
  const picture =
    selected === null
      ? { src: '/images/AIVO_Pad_Navy_Sage_Hero.webp', width: 1600, height: 900 }
      : mediaForProduct('pad', color)[0];
  return (
    <section id="pad-preview" className="store-pad">
      <div className="store-frame store-pair">
        <img
          src={picture.src}
          width={picture.width}
          height={picture.height}
          loading="lazy"
          alt={'Aivo Pad in ' + palettes[color].name}
        />
        <div>
          <span className="store-label">Hardware preview</span>
          {standalone ? <h1>Aivo Pad</h1> : <h2>Aivo Pad</h2>}
          <p>
            Aivo Pad is in development. Explore the tablet designs and choose a color to see how it
            looks.
          </p>
          <Swatches label="Aivo Pad" color={color} onChange={setSelected} />
          <a className="button" href={MAIN_SITE_URL + '/aivo-pad'}>
            Explore Aivo Pad
          </a>
        </div>
      </div>
    </section>
  );
}
