import styles from './BarChartSvg.module.css';

export interface BarChartDatum {
  label: string;
  value: number;
}

export function BarChartSvg({
  title,
  data,
  valueFormatter = (v) => String(v),
}: {
  title: string;
  data: BarChartDatum[];
  valueFormatter?: (value: number) => string;
}) {
  if (data.length === 0) {
    return <p className={styles.caption}>No data available yet for {title.toLowerCase()}.</p>;
  }

  const maxValue = Math.max(1, ...data.map((d) => d.value));
  const rowHeight = 32;
  const width = 460;
  const labelWidth = 140;
  const valueWidth = 70;
  const barAreaWidth = width - labelWidth - valueWidth - 16;
  const height = data.length * rowHeight + 12;

  return (
    <div className={styles.chartWrap}>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title} bar chart`}
      >
        <title>{title}</title>
        {data.map((item, idx) => {
          const y = idx * rowHeight + 8;
          const barWidth = Math.max(2, (item.value / maxValue) * barAreaWidth);
          return (
            <g key={item.label} transform={`translate(0, ${y})`}>
              <text x={0} y={16} className={styles.label}>
                {item.label}
              </text>
              <rect
                x={labelWidth}
                y={4}
                width={barAreaWidth}
                height={16}
                rx={3}
                fill="var(--platform-color-surface-muted, #f3efea)"
              />
              <rect
                x={labelWidth}
                y={4}
                width={barWidth}
                height={16}
                rx={3}
                fill="var(--platform-color-primary, #1c1917)"
              />
              <text x={labelWidth + barAreaWidth + 10} y={16} className={styles.value}>
                {valueFormatter(item.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
