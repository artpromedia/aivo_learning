import { redirect } from "next/navigation";

// Step 1 deliverable lives at /design-system. Auth + role routing (Step 2)
// will replace this root with the marketing/auth entry.
export default function RootPage() {
  redirect("/design-system");
}
