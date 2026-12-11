import Link from 'next/link';
import type { Route } from '@aivo/adult-journeys';
import { workspaceHref } from './route';

export function AdultWorkspaceEntry({
  route,
  children,
  prominent = false,
}: {
  route: Route;
  children: React.ReactNode;
  prominent?: boolean;
}) {
  const emphasis = prominent ? 'border border-action bg-surface' : 'underline underline-offset-4';
  return (
    <Link
      className={`inline-flex min-h-11 items-center rounded-input px-3 py-2 font-semibold text-action focus-visible:outline ${emphasis}`}
      href={workspaceHref(route)}
    >
      {children}
    </Link>
  );
}
