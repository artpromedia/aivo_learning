import type {LucideIcon, LucideProps} from 'lucide-react';
import {Search, ShoppingBag, ArrowRight, ArrowUpRight, ChevronRight, Plus, Minus, X, Menu, Check, Leaf, Sparkles, Grid2X2, Heart, Lock, TriangleAlert, CircleCheck, Clock} from 'lucide-react';

const icons:Record<string,LucideIcon>={warning:TriangleAlert,success:CircleCheck,pending:Clock,search:Search,bag:ShoppingBag,arrow:ArrowRight,external:ArrowUpRight,chevron:ChevronRight,plus:Plus,minus:Minus,close:X,menu:Menu,check:Check,leaf:Leaf,spark:Sparkles,grid:Grid2X2,heart:Heart,lock:Lock};

export function Icon({name,...props}:LucideProps&{name:string}) {
  const Component=icons[name]??ArrowRight;
  return <Component width={20} height={20} strokeWidth={1.75} aria-hidden="true" {...props}/>;
}
