import type { ReactNode } from "react";

type MetricsCardProps = {
  icon: ReactNode;
  label: string;
  value: string | number;
  helper?: string;
};

export function MetricsCard({ icon, label, value, helper }: MetricsCardProps) {
  return (
    <article className="metric-card">
      {icon}
      <div>
        <span>{value}</span>
        <p>{label}</p>
        {helper ? <small>{helper}</small> : null}
      </div>
    </article>
  );
}
