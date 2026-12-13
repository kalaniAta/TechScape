export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="card">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

export function LoadingState({ message = 'Loading analytics...' }: { message?: string }) {
  return <div className="card">{message}</div>;
}

export function ErrorState({ message }: { message: string }) {
  return <div className="alert-banner alert-error">{message}</div>;
}
