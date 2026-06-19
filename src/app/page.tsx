import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";

// Entry point: signed-in users go to their role app; everyone else to sign-in.
// (Marketing site becomes the public root in a later step.)
export default async function RootPage() {
  const user = await getCurrentUser();
  redirect(user ? roleHome(user.role) : "/signin");
}
