'use client';

import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import styles from './portfolio-health.module.css';

type HealthCount={status:string;count:number};
const colors:Record<string,string>={
  RED:'var(--chart-red)',
  AMBER:'var(--chart-amber)',
  GREEN:'var(--chart-green)',
  UNKNOWN:'var(--chart-slate)',
  COMPLETED:'var(--chart-indigo)',
};

function HealthTooltip({active,payload}:{active?:boolean;payload?:{payload:HealthCount}[]}) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return <div className="chartTooltip"><strong>{item.status}</strong><span>{item.count} project{item.count===1?'':'s'}</span></div>;
}

export default function PortfolioHealth({counts}:{counts:HealthCount[]}) {
  if(!counts.some(item=>item.count)) return null;
  return <div className={styles.chart} aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={counts} layout="vertical" margin={{left:6,right:12,top:6,bottom:6}}>
        <XAxis type="number" allowDecimals={false} hide/>
        <YAxis type="category" dataKey="status" width={100} tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:11}}/>
        <Tooltip content={<HealthTooltip/>} cursor={{fill:'var(--progress-track)',opacity:0.45}}/>
        <Bar dataKey="count" barSize={20} radius={[0,6,6,0]} isAnimationActive={false}>
          {counts.map(item=><Cell key={item.status} fill={colors[item.status]}/>)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
