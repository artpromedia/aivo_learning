import { DeniedState } from "@/components/ui/DeniedState";
import { resolveDeniedCopy } from "@/lib/auth/denied-copy";

/**
 * In-place HTTP 403 boundary for every `/platform/*` console route (D18 T13 / SD-9).
 * Renders inside `PlatformLayout` so the navigation stays usable and the
 * requested URL is preserved with no redirect.
 */
export default async function PlatformForbidden() {
  const copy = await resolveDeniedCopy();
  return (
    <DeniedState
      title={copy.title}
      subtitle={copy.subtitle}
      body={copy.body}
      backLabel={copy.backLabel}
    />
  );
}
