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
}

export default function ApprovedFamilySite(props: ApprovedFamilySiteProps): React.JSX.Element;
