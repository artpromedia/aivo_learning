// Stand-in for next/navigation in the pin-gate render probe (no app router in jsdom).
export const pushed: string[] = [];
export const useRouter = () => ({ push: (to: string) => { pushed.push(to); }, replace: () => {}, refresh: () => {} });
export const useSearchParams = () => new URLSearchParams((globalThis as any).__probeSearch ?? "");
export const usePathname = () => "/onboarding/pin-gate";
export const redirect = (to: string) => { throw new Error(`REDIRECT:${to}`); };
