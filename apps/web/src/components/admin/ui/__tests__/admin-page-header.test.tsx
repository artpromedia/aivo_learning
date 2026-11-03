// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import { AdminPageHeader } from "../AdminPageHeader";

afterEach(cleanup);

function renderHeader(header: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
      {header}
    </NextIntlClientProvider>,
  );
}

describe("AdminPageHeader", () => {
  it("renders the title, description, and action slot", () => {
    renderHeader(
      <AdminPageHeader
        title="Schools"
        description="Schools in your district."
        actions={<button type="button">Add school</button>}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Schools" })).toBeTruthy();
    expect(screen.getByText("Schools in your district.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add school" })).toBeTruthy();
  });

  it("renders linked breadcrumbs and marks the last crumb as the current page", () => {
    renderHeader(
      <AdminPageHeader
        title="School detail"
        breadcrumbs={[
          { label: "District", href: "/admin/district" },
          { label: "Schools", href: "/admin/district/schools" },
          { label: "School detail", href: "/admin/district/schools/1" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav.querySelector('a[href="/admin/district"]')?.textContent).toBe("District");
    expect(nav.querySelector('a[href="/admin/district/schools"]')?.textContent).toBe("Schools");
    expect(nav.querySelector('a[href="/admin/district/schools/1"]')).toBeNull();
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("School detail");
  });
});
