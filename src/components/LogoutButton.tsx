"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      className="icon-button"
      type="button"
      title="Sair"
      aria-label="Sair"
      onClick={handleLogout}
    >
      <LogOut aria-hidden size={18} />
    </button>
  );
}
