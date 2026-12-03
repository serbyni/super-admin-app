/** A lucky wheel drawn in SVG: slices alternate the two given colours, labels along the radius. */
export function WheelSvg({
  labels,
  colors,
  className = "",
}: {
  labels: string[];
  /** [fill, text] pairs, used in turn. */
  colors: [string, string][];
  className?: string;
}) {
  const n = Math.max(labels.length, 1);
  const r = 100;
  const step = (2 * Math.PI) / n;
  const pt = (a: number, rad = r) => [r + rad * Math.sin(a), r - rad * Math.cos(a)];
  return (
    <svg viewBox="-4 -4 208 208" className={className} role="presentation">
      <circle cx={r} cy={r} r={r + 2} fill={colors[0][0]} />
      {labels.map((label, i) => {
        const [fill, ink] = colors[i % colors.length];
        const [x0, y0] = pt(i * step);
        const [x1, y1] = pt((i + 1) * step);
        const mid = ((i + 0.5) * step * 180) / Math.PI;
        const flip = mid > 180;
        return (
          <g key={i}>
            <path
              d={`M${r} ${r} L${x0} ${y0} A${r} ${r} 0 ${step > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`}
              fill={fill}
              stroke={colors[0][1]}
              strokeWidth="0.75"
            />
            {/* Labels on the left half are turned so they never read upside down. */}
            <text
              transform={`rotate(${flip ? mid + 90 : mid - 90} ${r} ${r})`}
              x={flip ? 10 : 2 * r - 10}
              y={r}
              dy="0.35em"
              textAnchor={flip ? "start" : "end"}
              fontSize={n > 8 ? 8 : 10}
              fontWeight={700}
              fill={ink}
            >
              {label.length > 14 ? `${label.slice(0, 13)}…` : label}
            </text>
          </g>
        );
      })}
      <circle cx={r} cy={r} r={14} fill={colors[0][1]} stroke={colors[0][0]} strokeWidth="3" />
    </svg>
  );
}
