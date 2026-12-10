'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { type Product, money, palettes, variantId } from '@/lib/catalog';
import { mediaForProduct, colorFromSlug } from '@/lib/product-media';
import { MAX_QUANTITY } from '@/lib/cart-core.mjs';
import { useShop } from './shop-provider';
import { Swatches } from './product-card';
import { Icon } from './icons';
import { proposedDeliverySummary, proposedReturnsSummary } from '@/lib/shop-policies';

export function ProductDetail({ product }: { product: Product }) {
  const { lines, add, ready } = useShop();
  const params = useSearchParams();
  const color = colorFromSlug(params.get('color'));
  const photos = mediaForProduct(product.id, color);
  const views = photos.map((photo, i) => ({
    key: i ? 'rear' : 'front',
    label: i ? 'Back' : 'Front',
    src: photo.src,
    alt: product.name + ', ' + palettes[color].name + ', ' + photo.label,
  }));
  if (product.collectionImage)
    views.push({
      key: 'collection',
      label: 'Collection',
      src: product.collectionImage,
      alt: 'Collection featuring ' + product.name,
    });
  const active = views.find((v) => v.key === params.get('view')) ?? views[0];
  const zoom = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : '');
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState('');
  const id = variantId(product.id, color, size);
  const inBag = lines.find((line) => line.variantId === id)?.quantity ?? 0;
  const capacity = MAX_QUANTITY - inBag;
  const count = Math.min(quantity, Math.max(1, capacity));

  function choose(nextColor: number, nextView: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('color', palettes[nextColor].id);
    if (nextView === 'front') url.searchParams.delete('view');
    else url.searchParams.set('view', nextView);
    window.history.replaceState(null, '', url);
    if (color !== nextColor) {
      setAdded('');
      setQuantity(1);
    }
  }

  return (
    <div className="store-lead">
      <div className="store-frame store-pair store-detail">
        <div className="store-gallery">
          <button
            className="store-picture"
            type="button"
            aria-label={'Enlarge ' + active.alt}
            onClick={() => zoom.current?.showModal()}
          >
            <img src={active.src} alt={active.alt} fetchPriority="high" />
            <span>
              <Icon name="plus" />
            </span>
          </button>
          <div className="store-pills" role="group" aria-label="Product view">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={v.key === active.key}
                onClick={() => choose(color, v.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <dialog className="store-zoom" ref={zoom} aria-label={active.alt}>
            <button type="button" aria-label="Close" onClick={() => zoom.current?.close()}>
              <Icon name="close" />
            </button>
            <img src={active.src} alt={active.alt} />
          </dialog>
        </div>
        <div className="store-summary">
          <span className="store-label">{product.category}</span>
          <h1>{product.name}</h1>
          <strong>{money(product.price)} USD</strong>
          <Swatches
            label={product.name}
            color={color}
            onChange={(i) => choose(i, active.key === 'rear' ? 'rear' : 'front')}
          />
          {product.sizes.length > 1 && (
            <fieldset>
              <legend>Size</legend>
              <div className="store-pills">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={s === size}
                    onClick={() => {
                      setSize(s);
                      setAdded('');
                      setQuantity(1);
                    }}
                  >
                    {s}
                  </button>
                ))}
                <Link href="/help/#sizing" className="store-link">
                  Size guide
                </Link>
              </div>
            </fieldset>
          )}
          <div className="store-actions">
            <div className="quantity">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={count === 1 || !capacity}
                onClick={() => setQuantity(count - 1)}
              >
                <Icon name="minus" width={16} />
              </button>
              <span>{count}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={count >= capacity}
                onClick={() => setQuantity(count + 1)}
              >
                <Icon name="plus" width={16} />
              </button>
            </div>
            <button
              className="button"
              type="button"
              disabled={!ready || !size || !capacity}
              onClick={() => {
                add(id, count);
                setAdded(id);
                setQuantity(1);
              }}
            >
              {!size ? 'Choose a size' : !capacity ? 'Bag limit reached' : 'Add to bag'}
            </button>
            <Link href="/#collection" className="store-link">
              All items
            </Link>
          </div>
          {(added === id || inBag > 0) && (
            <p role="status">
              {inBag} in your bag.{' '}
              <Link className="store-link" href="/cart/">
                View bag
              </Link>
            </p>
          )}
          <div className="store-spec">
            <h2>Before you choose</h2>
            <p>{product.description}</p>
            <details>
              <summary>Product details</summary>
              <ul>
                {product.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </details>
            <details>
              <summary>Delivery and returns</summary>
              <p>{proposedDeliverySummary}</p>
              <p>{proposedReturnsSummary}</p>
              <div className="store-actions">
                <Link className="store-link" href="/policies/delivery/">
                  Delivery policy
                </Link>
                <Link className="store-link" href="/policies/returns/">
                  Returns policy
                </Link>
              </div>
            </details>
            <div className="store-actions">
              <Link className="store-link" href="/help/#contact">
                Ask a question
              </Link>
              <Link className="store-link" href="/help/#sizing">
                Sizing and options
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
