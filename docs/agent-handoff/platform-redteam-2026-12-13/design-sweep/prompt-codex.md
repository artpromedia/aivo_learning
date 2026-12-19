# Codex: trust, legal and family-entry pages onto the new public site

Read `design-sweep/RULES.md` first; every rule there holds. Branch `codex/611-sweep-public-trust`.

The public-site switch (`AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`) is on in production, but it only
swaps the header and footer. These pages still render their old cream and green bodies inside the
new shell. `design-sweep/public-site-brand.md` explains why, gives the direction with file citations
(the "Shared rules for every prompt" section), and holds the four prompts you do.

**Do, in this order** (each is a section of `public-site-brand.md`):

1. **Prompt 1**: trust sub-pages and the legal hub (`/trust/ai-governance` first; the owner flagged it).
2. **Prompt 2**: pilot evidence, security and accessibility statements.
3. **Prompt 3**: legal documents.
4. **Prompt 6**: family account-entry pages and the `/start` campaign (ink buttons, one constant).

**Your files:** the route files those four prompts name, and new files under
`apps/web/src/components/public-site/` named for those pages (prefix them `Trust`, `Legal` or
`FamilyEntry`). Do not edit `PublicSite.module.css` or the language switcher (the lead's prompt 0
and 8), or the company, blog, contact, Aivo Pad, partners or institutions pages (Devin's).

Run the checks in the shared rules section of `public-site-brand.md` before each push, and push
after each prompt so the lead can integrate as you go.
