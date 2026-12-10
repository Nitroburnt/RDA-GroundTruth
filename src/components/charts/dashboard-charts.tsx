'use client';

import { Bar, BarChart, Cell, Pie, PieChart, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export type ChartSlice = {
  label: string;
  value: number;
  color: string;
  displayValue?: string;
};

export type BarItem = {
  label: string;
  value: number;
  color?: string;
  displayValue?: string;
};

export const chartPalette = [
  'var(--chart-green)',
  'var(--chart-teal)',
  'var(--chart-sky)',
  'var(--chart-indigo)',
  'var(--chart-amber)',
  'var(--chart-red)',
];

function CustomTooltip({ active, payload }: { active?: boolean; payload?: { payload: ChartSlice | BarItem }[] }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="chartTooltip">
      <strong>{item.label}</strong>
      <span>{item.displayValue ?? item.value.toLocaleString('en-IN')}</span>
    </div>
  );
}

export function DonutChartCard({
  eyebrow,
  title,
  subtitle,
  slices,
  centerValue,
  centerLabel,
  emptyText = 'No data recorded yet.',
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  slices: ChartSlice[];
  centerValue: string;
  centerLabel: string;
  emptyText?: string;
}) {
  const nonZero = slices.filter(slice => slice.value > 0);
  const hasData = nonZero.length > 0;

  return (
    <article className="chartCard">
      <div className="chartHeader">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
          {subtitle && <p className="chartSub">{subtitle}</p>}
        </div>
      </div>
      {!hasData ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <>
          <div className="donutWrap" aria-hidden="true">
            <div className="donutCenter">
              <div>
                <strong>{centerValue}</strong>
                <span>{centerLabel}</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={nonZero}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={84}
                  paddingAngle={nonZero.length > 1 ? 2 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {nonZero.map((slice, index) => (
                    <Cell key={slice.label} fill={slice.color || chartPalette[index % chartPalette.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} wrapperStyle={{ zIndex: 10, pointerEvents: 'none' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="chartLegend">
            {slices.map((slice, index) => (
              <li key={slice.label}>
                <span className="legendDot" style={{ background: slice.color || chartPalette[index % chartPalette.length] }} />
                <span>{slice.label}:</span>
                <span className="legendVal">{slice.displayValue ?? slice.value.toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}

export function BarComparisonCard({
  eyebrow,
  title,
  subtitle,
  items,
  maxValue,
  showTrack = false,
  emptyText = 'No data recorded yet.',
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  items: BarItem[];
  maxValue?: number;
  showTrack?: boolean;
  emptyText?: string;
}) {
  const height = Math.max(150, Math.min(280, items.length * 36 + 24));

  return (
    <article className="chartCard">
      <div className="chartHeader">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
          {subtitle && <p className="chartSub">{subtitle}</p>}
        </div>
      </div>
      {items.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <div className="barWrap" style={{ blockSize: `${height}px` }} aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={items} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
              <XAxis type="number" domain={maxValue ? [0, maxValue] : [0, 'auto']} allowDecimals={false} hide />
              <YAxis
                type="category"
                dataKey="label"
                width={132}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--progress-track)', opacity: 0.45 }} />
              <Bar
                dataKey="value"
                barSize={18}
                radius={[0, 6, 6, 0]}
                isAnimationActive={false}
                background={showTrack && (({ x, y, width, height, index }) => (
                  <Rectangle x={x} y={y} width={width} height={height} radius={[0, 6, 6, 0]}
                    fill={items[index]?.color || 'var(--primary)'} fillOpacity={0.18} />
                ))}
              >
                {items.map((item, index) => (
                  <Cell key={`${item.label}-${index}`} fill={item.color || 'var(--primary)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </article>
  );
}
