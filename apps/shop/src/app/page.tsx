import Link from 'next/link';
import { Suspense } from 'react';
import { Collection } from '@/components/collection';
import { PadCollection } from '@/components/pad-collection';
import { storeIsOpen } from '@/lib/store-status';

export default async function Home() {
  const open = await storeIsOpen();
  return (
    <main id="main">
      <section className="store-lead">
        <div className="store-frame store-pair">
          <div>
            <span className="store-label">Aivo Shop{!open && ' · Prelaunch'}</span>
            <h1>
              Ideas for <em>the school day.</em>
            </h1>
            <p>
              Explore art supplies, backpacks and everyday essentials. Choose a color and see how the
              pieces look together in your bag.
            </p>
            <div className="store-actions">
              <a href="#collection" className="button">
                Shop the collection
              </a>
              <a href="#pad-preview" className="store-link">
                Explore Aivo Pad
              </a>
            </div>
            {!open && <small>Checkout is closed. You can still save items in your bag.</small>}
          </div>
          <div className="store-hero-art">
            <img
              src="/images/AIVO_Create_Collection_Hero.webp"
              alt="Aivo Create art and writing supplies in navy, blue and lilac"
              width={1536}
              height={1024}
              fetchPriority="high"
            />
          </div>
        </div>
      </section>
      <Suspense
        fallback={
          <div className="store-frame" role="status">
            Loading the collection…
          </div>
        }
      >
        <Collection />
      </Suspense>
      <PadCollection />
      <section className="store-frame store-support">
        <h2>Shopping for a school?</h2>
        <Link href="/help/#schools" className="store-link">
          Ask about school orders
        </Link>
      </section>
    </main>
  );
}
