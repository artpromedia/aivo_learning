import { redirect } from "next/navigation";
import { ROUTE_ALIASES } from "@aivo/nav-registry";

/**
 * Kept alive as an alias.
 *
 * /therapist/clients and /therapist/caseload were two live routes for the same
 * job. The registry canonicalizes `caseload` and this route redirects to it —
 * deleting it would break every link already sent in an email or a message.
 */
export default function TherapistClientsPage() {
  redirect(ROUTE_ALIASES["/therapist/clients"]);
}
