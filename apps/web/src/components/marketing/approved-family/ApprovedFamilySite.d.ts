import type * as React from "react";

export type ApprovedFamilyPageKey =
  | "index"
  | "how-it-works"
  | "family-stories"
  | "pricing"
  | "educators";

export interface ApprovedFamilySiteProps {
  page?: ApprovedFamilyPageKey | string;
  routes?: Record<string, string>;
  pricingContent?: React.ReactNode;
  languagePicker?: React.ReactNode;
  mobileAppLinks?: React.ReactNode;
  footerAppLinks?: React.ReactNode;
  homepageAppDownload?: React.ReactNode;
}

export default function ApprovedFamilySite(props: ApprovedFamilySiteProps): React.JSX.Element;
