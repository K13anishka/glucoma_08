import React from 'react';
import {layout} from './model.js';
export function Plot({points, kind = 'stationary', radius = 32, label = 'Visual field map', variant}) {
  const mapped = points.filter(p => p.x !== null && p.y !== null);
  const polygon = mapped.filter(p => p.responseTime !== null).sort((a,b) => a.angle - b.angle);
  return <svg className={'plot '+(kind === 'SWAP' ? 'swap' : '')} viewBox={[-radius,-radius,radius*2,radius*2].join(' ')} role="img" aria-label={label}>
    {[.25,.5,.75,1].map(r => <circle key={r} cx="0" cy="0" r={radius*r-0.35} className="gridline" />)}
    <path d={`M-${radius} 0 H${radius} M0 -${radius} V${radius}`} className="gridline"/>
    {kind === 'kinetic-preview' && mapped.map((p,i)=><path key={i} d={`M0 0 L${p.x} ${-p.y}`} className="gridline"/>)}
    {kind === 'GDT' && <circle r="8" fill="var(--accent)" opacity=".13"/>}
    {(kind === 'KINETIC' && polygon.length >= 4) && <polygon points={polygon.map(p => `${p.x},${-p.y}`).join(' ')} className="isopter"/>}
    {mapped.map((p,i) => kind === 'FDT' ?
      <g key={i}>{[-2,-1,0,1,2].map(n => <path key={n} d={`M${p.x+n*.7} ${-p.y-2} v4`} stroke="var(--ink)" strokeWidth=".3"/>)}</g> :
      <circle key={i} cx={p.x} cy={-p.y} r={p.total ? 1.35 : 0.75} className={p.total && !p.seen ? 'miss' : p.total === 0 ? 'untested' : 'mark'} style={p.total && p.seen ? {opacity:.25+.75*p.seen/p.total} : {}} />)}
    <circle cx="0" cy="0" r=".55" fill="currentColor"/>
  </svg>;
}
export function Preview({id, variant, eye}) {
  return <Plot points={layout(id,variant,eye)} kind={id === 'KINETIC' ? 'kinetic-preview' : id} radius={id === 'PARA' ? 12 : 32} label={id + ' stimulus layout'} />;
}
export function heatmap(runs) {
  const points = new Map();
  for (const run of runs.filter(r => r.test !== 'KINETIC')) {
    for (const point of layout(run.test,run.variant,run.eye)) {
      const key = point.x + '/' + point.y;
      if (!points.has(key)) points.set(key,{...point,total:0,seen:0});
    }
    for (const trial of run.trials.filter(t => t.category === 'primary')) {
      const key = trial.x + '/' + trial.y;
      const point = points.get(key) ?? {x:trial.x,y:trial.y,total:0,seen:0};
      point.total++;
      point.seen += Number(trial.responseTime !== null);
      points.set(key, point);
    }
  }
  return [...points.values()];
}
