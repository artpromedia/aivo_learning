import { displayNameFor, initialsFrom } from "@aivo/identity-display";
import { User } from "lucide-react";
import type { User as AccountUser } from "@/lib/contracts/types";

export function AdminAccountAvatar({ user }: { user: AccountUser }) {
  const displayName = displayNameFor({
    name: user.name.trim() === "?" ? null : user.name,
    email: user.email,
    userId: user.id,
  });
  const initials = displayName ? initialsFrom(displayName) : "";

  if (!initials || initials === "?") {
    return (
      <span
        data-testid="admin-account-avatar"
        className="grid size-9 place-items-center rounded-full border border-default bg-surface text-ink"
      >
        <User className="size-4" aria-hidden />
      </span>
    );
  }

  return (
    <span
      data-testid="admin-account-avatar"
      aria-hidden="true"
      className="grid size-9 place-items-center overflow-hidden rounded-full border border-default bg-surface text-sm font-bold text-ink"
    >
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initials}
    </span>
  );
}
