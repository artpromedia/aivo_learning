import Link from 'next/link';
import {notFound} from 'next/navigation';
import {products,getProduct} from '@/lib/catalog';
import {ProductDetail} from '@/components/product-detail';
import {ProductCard} from '@/components/product-card';
import '@/components/inner-pages.css';
export function generateStaticParams(){return products.map(p=>({slug:p.slug}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){const p=getProduct((await params).slug);return {title:p?.name||'Product',description:p?.description};}
export default async function ProductPage({params}:{params:Promise<{slug:string}>}){const p=getProduct((await params).slug);if(!p)notFound();const related=products.filter(x=>x.id!==p.id&&x.category===p.category).slice(0,4);return <main id="main" className="container shop-inner"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/#collection">Shop</Link><span>/</span><span>{p.name}</span></nav><ProductDetail product={p}/>{related.length>0&&<section className="related"><div className="section-heading"><div><span className="eyebrow">A LITTLE MORE TO DISCOVER</span><h2>They might love these, too.</h2></div></div><div className="product-grid">{related.map(x=><ProductCard key={x.id} product={x}/>)}</div></section>}</main>}
