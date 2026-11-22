"use client";
import React from "react";
import MarketingView from "./MarketingView";
import "./family-control.css";

// Supply a plain route map from the server, including verified destinations for
// signup, support and trust. Each default here names an approved page.
const paths = {"index.html":"/","how-it-works.html":"/how-it-works","family-stories.html":"/family-experiences","pricing.html":"/pricing","educators.html":"/educators"};
export default function ApprovedFamilySite({page="index", routes={}, pricingContent, languagePicker, mobileAppLinks, footerAppLinks, homepageAppDownload}) {
  function resolveHref(href) {
    const [name, fragment] = href.split("#");
    const mapped = routes[name] ?? paths[name] ?? name;
    return mapped+(fragment === undefined ? "" : "#"+fragment);
  }
  return <div data-aivo-family-control><MarketingView page={page} resolveHref={resolveHref} pricingContent={pricingContent} languagePicker={languagePicker} mobileAppLinks={mobileAppLinks} footerAppLinks={footerAppLinks} homepageAppDownload={homepageAppDownload}/></div>;
}
