import Link from "next/link";
import { launchHref, launchScreens, type LaunchArea, type LaunchScreen } from "./launch-routes";

const choices: Record<LaunchArea, readonly LaunchScreen[]> = {
  district: ["DA2", "DA6"],
  school: ["SA2", "SA4"],
  teacher: ["T2"],
};

/** Reach the new journey from the signed-in home without discarding existing duties. */
export function LaunchEntry({ area, school }: { area: LaunchArea; school?: string | null }) {
  return (
    <nav aria-label="Provisioning and readiness" className="mb-4 flex flex-wrap gap-3">
      {choices[area].map(id => (
        <Link key={id} href={launchHref(id, {school: school ?? undefined})}
          className="inline-flex min-h-11 items-center rounded-input border border-default bg-card px-4 py-2 font-semibold text-action focus-visible:outline-2">
          {launchScreens[id].title}
        </Link>
      ))}
    </nav>
  );
}
