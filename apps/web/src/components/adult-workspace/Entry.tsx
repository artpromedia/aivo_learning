import Link from 'next/link';
import type { Route } from '@aivo/adult-journeys';
import { workspaceHref } from './route';

export function AdultWorkspaceEntry({ route, children }: { route: Route; children: React.ReactNode }) {
  return <Link className="inline-flex min-h-11 items-center rounded-input px-3 py-2 font-semibold text-action underline underline-offset-4 focus-visible:outline"
    href={workspaceHref(route)}>{children}</Link>;
}
