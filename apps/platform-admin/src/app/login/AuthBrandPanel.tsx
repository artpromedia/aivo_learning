import Image from "next/image";
import { ShieldCheck, KeyRound, ScrollText } from "lucide-react";

/**
 * Left brand panel for the auth screens. Dark slate field with violet/cyan glow
 * (the design system's hero mode), the AIVO logo, the value line, and the three
 * security assurances. Hidden below lg to keep the form full-width on mobile.
 */
export function AuthBrandPanel() {
  // Server component: same env source the control-plane topbar uses
  // (PlatformShell -> PlatformTopbar `region`). Unset in most deployments.
  const region = process.env.PLATFORM_REGION_LABEL;
  const assurances = [
    { icon: ShieldCheck, title: "SSO + MFA enforced", desc: "Every operator authenticates through AIVO SSO with mandatory 2FA." },
    { icon: KeyRound, title: "Step-up for sensitive actions", desc: "Suspensions, refunds, and impersonation require fresh re-authentication." },
    { icon: ScrollText, title: "Every action audited", desc: "Hash-chained audit trail across all platform services." },
  ];
  return (
    <div className="relative hidden flex-[1.05] overflow-hidden bg-[radial-gradient(120%_90%_at_18%_8%,#4C1D95_0%,#2E1065_38%,#0B1020_78%)] lg:flex">
      <div aria-hidden className="absolute -left-32 -top-20 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,#7C3AED,transparent_65%)] opacity-60 blur-[40px]" />
      <div aria-hidden className="absolute -bottom-32 -right-32 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,#06B6D4,transparent_65%)] opacity-40 blur-[48px]" />

      <div className="relative z-[2] flex w-full flex-col px-14 py-12">
        <div className="flex items-center gap-3">
          <span className="flex h-[46px] w-[46px] items-center justify-center rounded-[13px] border border-white/15 bg-white/10 backdrop-blur">
            <Image src="/brand/aivo-icon.png" alt="AIVO" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
          </span>
          <div>
            <div className="font-heading text-lg font-semibold leading-none text-white">AIVO Platform</div>
            <div className="mt-1 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-violet-300/90">Internal control plane</div>
          </div>
        </div>

        <div className="my-auto">
          {/* No status pill here: a green "all services operational" claim on
              an unauthenticated login page had no health read behind it —
              live service health belongs to the authenticated system-health
              console, which actually measures it. Same rule as the region
              label below: never state operational facts this page does not
              know. (WS7 claim-parity audit.) */}
          <h1 className="max-w-[13ch] font-heading text-[40px] font-semibold leading-[1.1] tracking-tight text-white">
            The operations layer behind every learner.
          </h1>
          <p className="mt-[18px] max-w-[42ch] text-[15.5px] leading-relaxed text-slate-200/70">
            Provision tenants, govern AI spend, and safeguard every learner on the AIVO platform — from one audited control plane.
          </p>

          <div className="mt-[34px] flex max-w-[40ch] flex-col gap-3.5">
            {assurances.map((a) => (
              <div key={a.title} className="flex items-start gap-3.5">
                <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-white/15 bg-white/10 text-violet-300">
                  <a.icon className="h-[17px] w-[17px]" />
                </span>
                <div>
                  <div className="text-[14px] font-bold text-white">{a.title}</div>
                  <div className="mt-px text-[12.5px] text-slate-200/60">{a.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3.5 text-[11px] font-extrabold tracking-[0.1em] text-white/40">
          <span>SOC 2</span><span className="h-[3px] w-[3px] rounded-full bg-white/30" />
          <span>FERPA</span><span className="h-[3px] w-[3px] rounded-full bg-white/30" />
          <span>COPPA</span>
          {/* Previously "us-east-1 · v3.2" — an invented region AND an invented
              version. Never state deployment facts the build does not know.
              Sourced from the deployment; hidden when unset. */}
          {region ? (
            <span className="ml-auto text-[12px] font-semibold text-white/40">{region}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
