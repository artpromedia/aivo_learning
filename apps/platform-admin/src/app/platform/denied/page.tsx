import { PageHeader, Card } from "@/components/primitives";

/** Permission-denied state for an authenticated platform user lacking a grant. */
export default function DeniedPage() {
  return (
    <div>
      <PageHeader title="Access denied" subtitle="You do not have permission for this area." />
      <Card>
        <p className="text-sm text-slate-600">
          Your platform role does not include the permission required for this resource. If you
          believe this is an error, contact platform security with the resource and your role.
        </p>
      </Card>
    </div>
  );
}
