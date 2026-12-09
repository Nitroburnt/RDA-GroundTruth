'use client';

import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import styles from './portfolio-health.module.css';

type HealthCount={status:string;count:number};
const colors:Record<string,string>={RED:'#b9464f',AMBER:'#b87816',GREEN:'#0f766e',UNKNOWN:'#64748b',COMPLETED:'#5262a8'};

export default function PortfolioHealth({counts}:{counts:HealthCount[]}) {
  if(!counts.some(item=>item.count)) return null;
  return <div className={styles.chart} aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={counts} layout="vertical" margin={{left:6,right:12,top:6,bottom:6}}>
        <XAxis type="number" allowDecimals={false} hide/>
        <YAxis type="category" dataKey="status" width={100} tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:11}}/>
        <Bar dataKey="count" barSize={20} radius={[0,6,6,0]} isAnimationActive={false}>
          {counts.map(item=><Cell key={item.status} fill={colors[item.status]}/>)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
