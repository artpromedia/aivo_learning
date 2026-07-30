# 13 · Migration from existing screens

Order of operations (no big-bang rewrites):
1. **Intent plumbing (no visual change):** RouteIntent type; resolveDeepRoute returns it; linking.ts keeps fragments; NavEntry widens (nav persistence v2); recovery cards replace null-drops. Existing screens ignore unknown intent fields safely.
2. **Subview adoption:** LearnerDetail consumes intent.subview/mode; gradebook + homework tabs added; edit sheet added. Parity rows for gradebook/homework/edit/brain-profile/curriculum stop pointing at the default tab implicitly — the same rows now carry subview metadata.
3. **New surfaces mount as contextual screens** (destinations.ts derives them from parity rows automatically): homework-session, quiz-take, quiz detail/editor, grade entry, curriculum editor, resource detail. FLOW_SCREENS gains only what has no web route.
4. **Onboarding steps insert into the existing native flow**; the server cursor replaces local step state; Billing/CareTeam screens are reused in-place.
5. **Exceptions registered** in nav-registry (platform+exception) and the parity runtime test extended to enforce: every web route → intent consumer OR declared exception; every declared subview → screen honors it (mount assertion).
Old behavior retired last: the "assignment link → generic homework" and "slug → library" mappings are kept as fallbacks behind the new surfaces for one release, then removed.
