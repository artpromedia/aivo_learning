import Link from 'next/link';
import { DraftPolicyNotice, PolicySections } from '@/components/policy-content';
import {
  shopPolicies,
  schoolSections,
  productGuideSections,
  orderSections,
  shopBusiness,
} from '@/lib/shop-policies';
import '@/components/inner-pages.css';
export const metadata = {
  title: 'Help, delivery & returns',
  description: 'Aivo Shop delivery, returns, refunds, school ordering, privacy, and product guidance.',
};
export default function Page() {
  const delivery = shopPolicies.find((p) => p.slug === 'delivery')!;
  const returns = shopPolicies.find((p) => p.slug === 'returns')!;
  const privacy = shopPolicies.find((p) => p.slug === 'privacy')!;
  return (
    <main id="main" className="container help-page shop-inner">
      <div className="page-heading">
        <span className="eyebrow">Aivo Shop</span>
        <h1>How can we help?</h1>
        <p>Delivery, returns, product guidance, and help planning your first Aivo order.</p>
      </div>
      <DraftPolicyNotice />
      <div className="policy-highlights" aria-label="Shop help">
        <Link href="/policies/delivery/">Delivery policy</Link>
        <Link href="/policies/returns/">Returns policy</Link>
        <Link href="/order-status/">Check order status</Link>
      </div>
      <div className="help-layout expanded-help">
        <nav aria-label="Help topics">
          <a href="#sizing">Fit & product guides</a>
          <a href="#shipping">Delivery & shipping</a>
          <a href="#returns">Returns & refunds</a>
          <a href="#orders">Orders & payments</a>
          <a href="#schools">Schools & organisations</a>
          <a href="#privacy">Privacy & storage</a>
          <a href="#terms">Store terms</a>
          <a href="#contact">Contact & support</a>
        </nav>
        <div className="help-content">
          <section id="sizing" className="help-topic">
            <span className="eyebrow">FIND THE RIGHT EVERYDAY FIT</span>
            <h2>Fit & product guides</h2>
            <PolicySections sections={productGuideSections} prefix="guides" heading="h3" />
          </section>
          <section id="shipping" className="help-topic">
            <span className="eyebrow">FROM OUR DOOR TO YOURS</span>
            <h2>Delivery & shipping</h2>
            <p>{delivery.intro}</p>
            <PolicySections sections={delivery.sections} prefix="delivery" heading="h3" />
            <Link className="text-link" href="/policies/delivery/">
              Open the delivery policy →
            </Link>
          </section>
          <section id="returns" className="help-topic">
            <span className="eyebrow">LET’S MAKE IT RIGHT</span>
            <h2>Returns, refunds & exchanges</h2>
            <p>{returns.intro}</p>
            <PolicySections sections={returns.sections} prefix="returns" heading="h3" />
            <Link className="text-link" href="/policies/returns/">
              Open the returns policy →
            </Link>
          </section>
          <section id="orders" className="help-topic">
            <span className="eyebrow">BEFORE YOU PLACE AN ORDER</span>
            <h2>Orders & payments</h2>
            <PolicySections sections={orderSections} prefix="orders" heading="h3" />
          </section>
          <section id="schools" className="help-topic">
            <span className="eyebrow">Aivo for your community</span>
            <h2>For schools & organisations</h2>
            <PolicySections sections={schoolSections} prefix="schools" heading="h3" />
          </section>
          <section id="privacy" className="help-topic">
            <span className="eyebrow">SHOP WITH CLEAR INFORMATION</span>
            <h2>Privacy & shop information</h2>
            <p>{privacy.intro}</p>
            <PolicySections sections={privacy.sections} prefix="privacy" heading="h3" storageControl />
            <Link className="text-link" href="/policies/privacy/">
              Open the shop privacy notice →
            </Link>
          </section>
          <section id="terms" className="help-topic">
            <span className="eyebrow">THE DETAILS THAT MATTER</span>
            <h2>Store terms</h2>
            <p>
              Our store terms cover adult buyers, physical merchandise, product selection, payment, order
              acceptance, intended use, and the relationship between products and learning subscriptions.
              They do not remove applicable consumer rights.
            </p>
            <Link className="button button-outline" href="/policies/terms/">
              Read the store terms →
            </Link>
          </section>
          <section id="contact" className="help-topic">
            <span className="eyebrow">A REAL TEAM, A SIMPLE NEXT STEP</span>
            <h2>Contact & support</h2>
            <p>
              For delivery, returns, product questions, and school quotes, email{' '}
              <a href={'mailto:' + shopBusiness.supportEmail}>{shopBusiness.supportEmail}</a>. Include
              the order number if you have one and a short description of what you need.
            </p>
            <p>
              Our response target is within 2 business days, Monday to Friday, excluding public holidays.
              If a product appears damaged or unsafe, stop using it while you seek help.
            </p>
            <p>
              For a privacy request, email{' '}
              <a href={'mailto:' + shopBusiness.privacyEmail}>{shopBusiness.privacyEmail}</a>. For a
              legal enquiry, email{' '}
              <a href={'mailto:' + shopBusiness.legalEmail}>{shopBusiness.legalEmail}</a>. Never email a
              password, full card number, or confidential information about a child.
            </p>
            <p className="seller-line">Shop operator: {shopBusiness.legalName}.</p>
          </section>
          <Link className="text-link" href="/#collection">
            Back to the collection →
          </Link>
        </div>
      </div>
    </main>
  );
}
