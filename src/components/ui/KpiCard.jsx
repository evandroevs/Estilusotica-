export default function KpiCard({ title, value, subtitle }) {
  return (
    <div className="bg-gray-900 rounded-2xl px-5 py-4 flex flex-col gap-2" style={{ boxShadow: "var(--shadow-surface)" }}>
      <p className="text-[12.5px] font-medium text-gray-500 leading-tight">{title}</p>
      <p className="text-[25px] font-semibold text-white leading-none tabular-nums" style={{ letterSpacing: "-0.025em" }}>{value}</p>
      {subtitle && <p className="text-xs text-gray-500 leading-tight">{subtitle}</p>}
    </div>
  );
}
