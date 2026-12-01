import React from 'react';
import {Plot,heatmap} from './plots.jsx';
import {stats} from './model.js';

export function Sample() {
  return <div className="sample">
    <div className="eyebrow">Report preview</div><h2>Sample report</h2><p>Illustrative sample, fictional data</p>
    <div className="samplePlot"><Plot label="Fictional stationary field" points={Array.from({length:53},(_,i)=>({x:(i%8-3.5)*6,y:(Math.floor(i/8)-3)*6,seen:i%5,total:5}))}/></div>
    <dl>{[['Fixation losses','2%'],['False positives','3%'],['False negatives','4%'],['Reliability','Good (92%)'],['MD','−4.21 dB'],['PSD','3.56 dB'],['Glaucoma Index','0.68'],['Result','Possible Glaucoma']].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <details><summary>Fictional kinetic isopter</summary><Plot kind="KINETIC" label="Fictional kinetic isopter" points={Array.from({length:8},(_,i)=>({angle:i,x:22*Math.cos(i*Math.PI/4),y:(18+i)*Math.sin(i*Math.PI/4),responseTime:500}))}/></details>
  </div>;
}
export async function makePdf(runs) {
  const {jsPDF} = await import('jspdf');
  const doc = new jsPDF();
  let y = 20;
  function line(value) {
    const lines=doc.splitTextToSize(String(value),175);
    for(const text of lines) {
      if(y > 277){doc.addPage(); y=20;}
      doc.text(text,17,y); y+=6;
    }
  }
  doc.setFontSize(17); line('GlaucoMetric | Research prototype');
  doc.setFontSize(10); line('Visual field session report. For research and demonstration only.');
  for (const run of runs) {
    const s=stats(run.trials);
    line(`${run.test} / ${run.variant} / ${run.eye} eye / ${run.status}`);
    line(`${run.source} | ${run.mode} | Calibration: ${run.calibration}`);
    line(`Seen ${s.seen}/${s.total} | Mean ${s.mean ?? '-'} ms | False positives ${s.fp}/${s.fpTotal} | False negatives ${s.fn}/${s.fnTotal}`);
    line('Fixation losses: Not measured. MD, PSD, Glaucoma Index and Result: Unavailable.');
    for(const t of run.trials) line(`${t.x?.toFixed(2) ?? '-'}, ${t.y?.toFixed(2) ?? '-'} deg | ${t.condition} | ${t.category} | ${t.outcome} | ${t.responseTime?.toFixed(0) ?? '-'} ms`);
    y+=5;
  }
  return doc;
}
export function Results({runs}) {
  const [error,setError]=React.useState('');
  return <>
    <div className="heading"><div><div className="eyebrow">Research prototype</div><h1>Session results</h1></div><button className="primary" onClick={async()=>{try{(await makePdf(runs)).save('GlaucoMetric-research-report.pdf');}catch{setError('The PDF could not be generated.');}}}>Download report</button></div>
    <p role="alert">{error}</p><div className="grid">
    {[...new Set(runs.filter(r=>r.test!=='KINETIC').map(r=>r.eye))].map(eye=><section className="card" key={eye}><h2 className="capitalize">{eye} eye · combined field</h2><Plot points={heatmap(runs.filter(r=>r.eye===eye))}/><p>Darker dots indicate more responses. Red rings indicate all missed. Grey dots indicate untested locations. The tables provide the response counts and trial outcomes.</p></section>)}</div>
    <div className="scroll"><table><caption>Session overview</caption><thead><tr>{['Test','Eye','Status','Seen / total','Mean response','False positives'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{runs.map(r=>{const s=stats(r.trials);return <tr key={r.id}><td>{r.test}</td><td>{r.eye}</td><td>{r.status}</td><td>{s.seen}/{s.total}</td><td>{s.mean===null?'—':s.mean+' ms'}</td><td>{s.fp}/{s.fpTotal}</td></tr>;})}</tbody></table></div>
    {runs.map(r=>{const s=stats(r.trials); const capture=r.trials.filter(t=>t.category==='primary'&&t.responseTime!==null); return <section className="card report" key={r.id}><h2>{r.test} · {r.variant} · {r.eye} eye</h2>
      <p>{r.source} · {r.mode} · {r.status} · Calibration {r.calibration.toLowerCase()}</p>
      {r.test==='KINETIC' ? capture.length>=4 ? <Plot points={capture} kind="KINETIC" label="Illustrative isopter"/> : <p>At least four responses are required to draw the illustrative isopter.</p> : <Plot points={heatmap([r])} radius={r.test==='PARA'?12:32}/>}
      <h3>Reliability</h3><p>False positives {s.fp}/{s.fpTotal} · False negatives {s.fn}/{s.fnTotal} · Fixation losses Not measured</p>
      <h3>Summary</h3><p>MD, PSD, Glaucoma Index and Result · Unavailable</p>
      {r.test==='GDT' && ['without glare','with glare'].map(c=>{const subset=stats(r.trials.filter(t=>t.condition===c)); return <p key={c}>{c}: {subset.seen}/{subset.total} seen</p>;})}
      <div className="scroll"><table><caption>Trial data</caption><thead><tr>{['X / Y (°)','Stimulus','Condition','Category','Outcome','Response'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{r.trials.map((t,i)=><tr key={i}><td>{t.x?.toFixed(2)??'—'} / {t.y?.toFixed(2)??'—'}</td><td>{t.stimulus??'—'}</td><td>{t.condition}</td><td>{t.category}</td><td>{t.outcome}</td><td>{t.responseTime===null?'—':Math.round(t.responseTime)+' ms'}</td></tr>)}</tbody></table></div>
    </section>;})}
  </>;
}
