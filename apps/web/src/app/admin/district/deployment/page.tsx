import { DistrictDeployment } from "@/components/admin/DistrictDeployment";

/**
 * District "Deploy to schools". The district layout gates this route; the
 * backend re-checks role + district scope on every read and assignment.
 */
export default function DistrictDeploymentPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-2xl font-bold text-ink">Deploy to schools</h1>
      <DistrictDeployment scope="district" />
    </div>
  );
}
