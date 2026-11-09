import { redirect } from "next/navigation";

/** Root → control plane. Auth is enforced by /platform's layout guard. */
export default function RootPage() {
  redirect("/platform");
}
