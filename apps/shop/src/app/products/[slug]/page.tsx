import { notFound } from 'next/navigation';
import { products, getProduct } from '@/lib/catalog';
import { PadCollection } from '@/components/pad-collection';
import { ProductDetail } from '@/components/product-detail';
import { ProductCard } from '@/components/product-card';
import '@/components/inner-pages.css';

type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return [{ slug: 'aivo-pad' }, ...products.map((p) => ({ slug: p.slug }))];
}
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  if (slug === 'aivo-pad')
    return {
      title: 'Aivo Pad',
      description: 'Explore Aivo Pad and join the free waitlist for availability updates.',
    };
  const p = getProduct(slug);
  return { title: p?.name || 'Product', description: p?.description };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  if (slug === 'aivo-pad')
    return (
      <main id="main">
        <PadCollection standalone />
      </main>
    );
  const product = getProduct(slug);
  if (!product) notFound();
  const related = products
    .filter((x) => x.id !== product.id && x.category === product.category)
    .slice(0, 3);
  return (
    <main id="main" className="shop-inner store-product">
      <ProductDetail key={product.id} product={product} />
      {related.length > 0 && (
        <section className="store-frame store-results">
          <h2>More to explore</h2>
          <div className="store-grid">
            {related.map((x) => (
              <ProductCard key={x.id} product={x} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
