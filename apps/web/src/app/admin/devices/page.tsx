import { DeviceBilling } from "@/components/admin/DeviceBilling";

// Admin-gated by the (admin) layout; routes also enforce device:manage / billing:manage.
export default function AdminDevicesPage() {
  return <DeviceBilling backHref="/admin" />;
}
