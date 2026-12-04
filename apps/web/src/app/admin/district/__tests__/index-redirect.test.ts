import { redirect } from "next/navigation";
import { expect, it, vi } from "vitest";
import DistrictIndexPage from "../page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

it("redirects district index links to the district overview", () => {
  DistrictIndexPage();
  expect(redirect).toHaveBeenCalledWith("/admin/district/overview");
});
