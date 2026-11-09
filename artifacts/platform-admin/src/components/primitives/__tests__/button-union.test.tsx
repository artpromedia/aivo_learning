import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, ButtonLink } from "@/components/primitives";

/**
 * Inert-by-construction (command-center spec, Phase 1): the discriminated
 * prop union makes a Button without a real outcome a COMPILE error — the
 * @ts-expect-error lines are enforced by `tsc --noEmit` in CI, so if someone
 * widens the union the typecheck gate fails, not just this suite.
 */
describe("Button action union", () => {
  it("rejects an outcome-less button at the type level", () => {
    // @ts-expect-error — a Button with no onClick/type=submit/formAction must not compile
    void (<Button>Dead</Button>);
    // @ts-expect-error — type="button" without a handler must not compile
    void (<Button type="button">Dead</Button>);
    expect(true).toBe(true);
  });

  it("accepts each legal shape and renders a real control", () => {
    expect(renderToStaticMarkup(<Button onClick={() => {}}>Go</Button>)).toContain('type="button"');
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toContain('type="submit"');
  });

  it("renders ButtonLink as a real anchor with its mandatory destination", () => {
    const html = renderToStaticMarkup(<ButtonLink href="/platform/provision">New tenant</ButtonLink>);
    expect(html).toContain("<a ");
    expect(html).toContain('href="/platform/provision"');
  });
});
