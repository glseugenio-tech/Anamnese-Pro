import { isPilotMode } from "@/lib/pilot";

export function PilotBanner() {
  if (!isPilotMode()) return null;

  return (
    <div className="pilot-banner" role="status">
      Ambiente piloto — uso assistido e sujeito a revisão.
    </div>
  );
}
