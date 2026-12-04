export function SkeletonRows({ columns = 5, rows = 6 }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={`skeleton-row-${row}`} aria-hidden="true">
      {Array.from({ length: columns }, (_, column) => (
        <td className="td" key={`skeleton-cell-${column}`}>
          <span
            className={`skeleton-shimmer skeleton-cell ${column === 0 ? "wide" : ""}`}
          />
        </td>
      ))}
    </tr>
  ));
}

export function SkeletonPanel({ rows = 4 }) {
  return (
    <div className="skeleton-panel" aria-label="Loading content" role="status">
      {Array.from({ length: rows }, (_, index) => (
        <span className="skeleton-shimmer skeleton-line" key={index} />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" aria-label="Loading dashboard" role="status">
      <div className="skeleton-shimmer dashboard-skeleton-hero" />
      <div className="dashboard-skeleton-metrics">
        {Array.from({ length: 8 }, (_, index) => (
          <div className="skeleton-shimmer dashboard-skeleton-metric" key={index} />
        ))}
      </div>
      <div className="dashboard-skeleton-charts">
        <div className="skeleton-shimmer dashboard-skeleton-chart" />
        <div className="skeleton-shimmer dashboard-skeleton-chart" />
      </div>
    </div>
  );
}

export function DashboardChartsSkeleton() {
  return (
    <section
      className="dashboard-charts-grid"
      aria-label="Loading dashboard charts"
      role="status"
    >
      {[0, 1].map((index) => (
        <div className="dashboard-chart-card" key={index}>
          <div className="chart-skeleton-heading">
            <span className="skeleton-shimmer chart-skeleton-icon" />
            <span className="skeleton-shimmer chart-skeleton-title" />
          </div>
          <div className="skeleton-shimmer chart-skeleton-canvas" />
        </div>
      ))}
    </section>
  );
}

export default function PageSkeleton() {
  return (
    <div className="page-skeleton" aria-label="Loading page" role="status">
      <div className="skeleton-shimmer page-skeleton-heading" />
      <div className="skeleton-shimmer page-skeleton-toolbar" />
      <div className="skeleton-shimmer page-skeleton-table" />
    </div>
  );
}
