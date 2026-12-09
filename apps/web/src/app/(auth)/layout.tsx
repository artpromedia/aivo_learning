import { AivoLogo } from "@/components/brand/AivoLogo";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { AuthAppPrompt } from "@/components/auth/AuthAppPrompt";

/**
 * One layout, every auth screen — which is what makes the language control a property of
 * the auth ZONE rather than of whichever screens remembered to mount it. It sits above the
 * card at the container's inline end (logical, so it mirrors under RTL), and changing
 * language re-renders this route in place: pathname, query (`returnTo`, invitation and
 * verification tokens), hash and the auth-state cookie all survive.
 *
 * The same reasoning mounts the "Prefer the AIVO app?" module ONCE, below whichever card
 * a page renders (legacy AuthShell or Clerk AuthScreenShell), so both shells share one
 * implementation. It is server-resolved from verified store configuration, renders nothing
 * when no store is live (the layout is visually identical without it), is suppressed on
 * transient callback/signout/processing routes, and never touches auth state.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-aivo-surface="auth" className="theme-warm aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AivoLogo className="h-auto min-w-0" />
        <AuthLanguageControl />
      </header>
      <div className="aivo-access-content">{children}</div>
      <AuthAppPrompt />
    </div>
  );
}
