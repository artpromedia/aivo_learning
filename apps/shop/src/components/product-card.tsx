'use client';
import Link from 'next/link';
import {useState} from 'react';
import {Product,money,palettes} from '@/lib/catalog';
import {mediaForProduct,productHref} from '@/lib/product-media';
import {Icon} from './icons';
export function ProductArt({product,color=0,view=0,className='',priority=false}:{product:Product;color?:number;view?:number;className?:string;priority?:boolean}){
 const views=mediaForProduct(product.id,color);const image=views[view]??views[0];
 return <div className={`product-art ${className}`} data-product-id={product.id} data-color={palettes[color].id}>
  <img key={image.src} src={image.src} alt={`${product.name} — ${palettes[color].name} — ${image.label}`} width={image.width} height={image.height} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'}/>
 </div>;
}
export function ProductCard({product}:{product:Product}){
 const [color,setColor]=useState(0);const href=productHref(product.slug,color);
 return <article className="product-card"><Link href={href} className={`product-image-link tone-${product.category==='Art & Writing'?'cream':product.category==='Backpacks'?'rose':'sage'}`}><ProductArt product={product} color={color}/>{product.tag&&<span className="product-tag">{product.tag}</span>}<span className="card-arrow"><Icon name="arrow"/></span></Link><div className="product-card-info"><div><span className="eyebrow small">{product.category}</span><h3><Link href={href}>{product.name}</Link></h3><p>{product.subtitle}</p></div><span className="price">{money(product.price)}</span></div><div className="card-colours" aria-label={`${product.name} colours`}>{palettes.map((p,i)=><button key={p.id} type="button" aria-label={`Show ${p.name} ${product.name}`} aria-pressed={color===i} onClick={()=>setColor(i)}><span style={{background:`linear-gradient(135deg,${p.hex} 50%,${p.accent} 50%)`}}/></button>)}<span className="colour-text">{palettes[color].name}</span></div></article>;
}
