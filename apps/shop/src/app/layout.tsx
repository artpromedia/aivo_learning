import type {Metadata} from 'next';
import {ShopProvider} from '@/components/shop-provider';
import {Header,Footer} from '@/components/shell';
import './globals.css';
export const metadata:Metadata={title:{default:'Aivo Shop — Little things. Big possibilities.',template:'%s | Aivo Shop'},description:'Explore Aivo Pad, comfort wear, backpacks, and creative essentials for children and families.',robots:{index:false,follow:false}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body><a className="skip-link" href="#main">Skip to content</a><ShopProvider><Header/>{children}<Footer/></ShopProvider></body></html>}
