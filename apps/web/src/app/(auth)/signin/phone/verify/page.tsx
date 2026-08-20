import { redirect } from "next/navigation";
import { clerkWebEnabled, serverAuthCapabilities } from "@/lib/auth/provider-mode";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import { PhoneVerify } from "@/components/auth/clerk/PhoneVerify";

/** C2 — SMS code verification. Same capability gate as the entry route. */
export default function SigninPhoneVerifyPage() {
  if (!clerkWebEnabled() || serverAuthCapabilities().methods.phone_code !== "available") {
    redirect("/signin");
  }
  return (
    <AuthScreenShell>
      <PhoneVerify />
    </AuthScreenShell>
  );
}
