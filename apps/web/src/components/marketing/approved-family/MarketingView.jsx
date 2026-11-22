"use client";
import React, { useEffect, useRef } from "react";
import Home from "./pages/Home";
import HowItWorks from "./pages/HowItWorks";
import FamilyExperiences from "./pages/FamilyExperiences";
import Pricing from "./pages/Pricing";
import Educators from "./pages/Educators";
import { LinkResolver } from "./ApprovedLink";
import { bindPage } from "./behaviors";

export const pages = {
  index: Home,
  "how-it-works": HowItWorks,
  "family-stories": FamilyExperiences,
  pricing: Pricing,
  educators: Educators,
};
export default function MarketingView({ page = "index", resolveHref, pricingContent, languagePicker, mobileAppLinks, footerAppLinks, homepageAppDownload }) {
  const root = useRef(null);
  useEffect(() => {
    const el = root.current;
    return bindPage(el);
  }, [page]);
  const Page = pages[page] || Home;
  return (
    <LinkResolver.Provider
      value={resolveHref ? (href) => resolveHref(href, page) : undefined}
    >
      <div key={page} ref={root}>
        <Page pricingContent={pricingContent} languagePicker={languagePicker} mobileAppLinks={mobileAppLinks} footerAppLinks={footerAppLinks} homepageAppDownload={homepageAppDownload} />
      </div>
    </LinkResolver.Provider>
  );
}
