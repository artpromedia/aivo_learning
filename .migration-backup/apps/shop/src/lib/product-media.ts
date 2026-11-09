import rawMedia from './product-media.json';
import {palettes} from './catalog';
export type ProductView={src:string;label:string;width:number;height:number};
const media:Record<string,Record<string,ProductView[]>>=rawMedia;
export function mediaForProduct(id:string,color=0):ProductView[]{
 const palette=palettes[color];
 const result=palette&&media[id]?.[palette.id];
 if(!result?.length)throw new Error(`No approved imagery for ${id}, colour ${color}`);
 return result;
}
export function productHref(slug:string,color=0){return `/products/${slug}/?color=${palettes[color].id}`;}
export function colorFromSlug(value:string|null){const i=palettes.findIndex(p=>p.id===value);return i<0?0:i;}
