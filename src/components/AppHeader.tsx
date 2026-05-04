import Link from "next/link";
import { Activity, BarChart3, ClipboardCheck, CreditCard, FileText, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/LogoutButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PRODUCT_NAME } from "@/lib/constants";
import { isPilotMode } from "@/lib/pilot";

type AppHeaderProps = {
  userName: string;
  userRole?: "DOCTOR" | "CLINIC_ADMIN";
};

export function AppHeader({ userName, userRole }: AppHeaderProps) {
  const pilotMode = isPilotMode();

  return (
    <header className="app-header">
      <Link href="/dashboard" className="app-logo" aria-label="Ir para dashboard">
        <span className="brand-mark compact">
          <Activity aria-hidden size={18} />
        </span>
        <span>{PRODUCT_NAME}</span>
      </Link>
      <div className="header-actions">
        <Link className="header-link" href="/consultations">
          <FileText aria-hidden size={16} />
          Consultas
        </Link>
        <Link className="header-link" href="/billing">
          <CreditCard aria-hidden size={16} />
          Cobrança
        </Link>
        <ThemeToggle />
        <Link className="header-link" href="/settings/privacy">
          <ShieldCheck aria-hidden size={16} />
          Privacidade
        </Link>
        {pilotMode ? (
          <Link className="header-link" href="/onboarding">
            <ClipboardCheck aria-hidden size={16} />
            Onboarding
          </Link>
        ) : null}
        {pilotMode && userRole === "CLINIC_ADMIN" ? (
          <Link className="header-link" href="/admin/pilot">
            <BarChart3 aria-hidden size={16} />
            Piloto
          </Link>
        ) : null}
        <span className="doctor-chip">{userName}</span>
        <LogoutButton />
      </div>
    </header>
  );
}
