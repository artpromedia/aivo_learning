'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { products, categories, type Category } from '@/lib/catalog';
import { ProductCard } from './product-card';

// Display order is independent of product IDs, pricing and variant definitions.
const featured = [
  'create',
  'school',
  'vest',
  'crayons',
  'coloured-pencils',
  'compact',
  'paint',
  'pencils',
  'pens',
  'writing',
  'vest-connect',
  'harness',
  'hybrid',
  'hybrid-connect',
];
const rank = (id: string) => (featured.includes(id) ? featured.indexOf(id) : featured.length);
const tabs: Category[] = ['All', 'Art & Writing', 'Backpacks', 'Comfort & Walking'];

export function Collection() {
  const params = useSearchParams();
  const category = categories.find((c) => c === params.get('category')) ?? 'All';
  const searchValue = params.get('search');
  const [query, setQuery] = useState(searchValue && searchValue !== 'true' ? searchValue : '');
  const [sort, setSort] = useState('featured');
  const term = query.trim().toLowerCase();
  const filtered = products
    .filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        [p.name, p.subtitle, p.category].join(' ').toLowerCase().includes(term),
    )
    .sort((a, b) =>
      sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : rank(a.id) - rank(b.id),
    );

  function chooseCategory(value: Category, clear = false) {
    const url = new URL(window.location.href);
    if (value === 'All') url.searchParams.delete('category');
    else url.searchParams.set('category', value);
    if (clear) {
      url.searchParams.delete('search');
      setQuery('');
    }
    url.hash = 'collection';
    window.history.replaceState(null, '', url);
  }
  return (
    <section className="store-frame store-results" id="collection" aria-labelledby="collection-heading">
      <h2 id="collection-heading">Search the collection</h2>
      <div className="store-search">
        <input
          type="search"
          aria-label="Search products"
          placeholder="Try pencils or bags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="store-link" onClick={() => chooseCategory(category, true)}>
          Clear
        </button>
      </div>
      <div className="store-pills" role="group" aria-label="Product categories">
        {tabs.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => chooseCategory(c)}>
            {c === 'All' ? 'All items' : c}
          </button>
        ))}
      </div>
      <div className="store-sort">
        <span role="status">
          {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
        </span>
        <select value={sort} aria-label="Sort products" onChange={(e) => setSort(e.target.value)}>
          <option value="featured">Featured</option>
          <option value="low">Lowest price</option>
          <option value="high">Highest price</option>
        </select>
      </div>
      <div className="store-grid">
        {filtered.map((product) => (
          <ProductCard product={product} key={product.id} />
        ))}
      </div>
      {filtered.length === 0 && (
        <div className="store-support">
          <h3>No matches</h3>
          <p>Try a different search or explore the full collection.</p>
          <button className="button" type="button" onClick={() => chooseCategory('All', true)}>
            View all products
          </button>
        </div>
      )}
    </section>
  );
}
