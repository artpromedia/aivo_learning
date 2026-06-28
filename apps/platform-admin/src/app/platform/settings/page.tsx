import { requireConsole } from "@/lib/auth/console";
import { SettingsConsole } from "@/components/consoles/settings";

export default async function Page() {
  // Settings is visible to every authenticated platform operator (PlatformRead).
  const { user } = await requireConsole("settings");
  return <SettingsConsole operator={{ name: user.name, email: user.email, role: user.role }} />;
}
