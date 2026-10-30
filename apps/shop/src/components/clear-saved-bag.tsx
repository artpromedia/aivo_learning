'use client';
import {useState} from 'react';
import {useShop} from './shop-provider';
export function ClearSavedBag(){const {clear}=useShop();const [done,setDone]=useState(false);return <div className="storage-control"><button className="button button-outline" onClick={()=>{clear();setDone(true);}}>Clear this browser’s saved bag</button>{done&&<p role="status">The saved bag is empty on this browser. Paid orders and transaction records are unaffected.</p>}</div>;}
