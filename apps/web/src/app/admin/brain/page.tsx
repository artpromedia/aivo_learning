import { AivoBrainConsole } from "@/components/brain/AivoBrainConsole";

// Admin-gated by the (admin) layout's requireRole; the console's routes also enforce brain:read/manage.
export default function AdminBrainPage() {
  return <AivoBrainConsole backHref="/admin" />;
}
