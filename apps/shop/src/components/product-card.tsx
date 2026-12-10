'use client';

import Link from 'next/link';
import { useState } from 'react';
import { type Product, money, palettes } from '@/lib/catalog';
import { mediaForProduct, productHref } from '@/lib/product-media';
import { Icon } from './icons';

const initialColors: Record<string, number> = {
  school: 1,
  vest: 2,
  crayons: 1,
  'coloured-pencils': 2,
  paint: 2,
  pens: 1,
  'vest-connect': 1,
  hybrid: 1,
  'hybrid-connect': 2,
};

export function ProductArt({
  product,
  color = 0,
  view = 0,
  className = '',
  priority = false,
}: {
  product: Product;
  color?: number;
  view?: number;
  className?: string;
  priority?: boolean;
}) {
  const views = mediaForProduct(product.id, color);
  const image = views[view] ?? views[0];
  return (
    <div
      className={'product-art ' + className}
      data-product-id={product.id}
      data-color={palettes[color].id}
    >
      <img
        key={image.src}
        src={image.src}
        alt={[product.name, palettes[color].name, image.label].join(', ')}
        width={image.width}
        height={image.height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
      />
    </div>
  );
}

export function Swatches({
  label,
  color,
  onChange,
}: {
  label: string;
  color: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="store-colors" role="group" aria-label={label + ' colors'}>
      {palettes.map((p, i) => (
        <button
          key={p.id}
          type="button"
          title={p.name}
          aria-label={'Show ' + p.name + ' ' + label}
          aria-pressed={color === i}
          onClick={() => onChange(i)}
        >
          <span
            style={{ background: 'linear-gradient(125deg,' + p.hex + ' 50%,' + p.accent + ' 50%)' }}
          />
        </button>
      ))}
      <span aria-live="polite">{palettes[color].name}</span>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const [color, setColor] = useState(initialColors[product.id] ?? 0);
  return (
    <article className="store-tile">
      <Link
        href={productHref(product.slug, color)}
        aria-label={product.name + ', ' + palettes[color].name}
      >
        <ProductArt product={product} color={color} />
        <span>{product.category}</span>
        <h3>
          {product.name}
          <Icon name="arrow" />
        </h3>
      </Link>
      <strong>{money(product.price)}</strong>
      <Swatches label={product.name} color={color} onChange={setColor} />
    </article>
  );
}
