import React, {useEffect, useRef, useState} from 'react';
import {kineticPosition, plan, responseAllowed, windowMs} from './model.js';

export function draw(canvas, trial, elapsed, fov, split) {
  const width = Math.floor(canvas.clientWidth * devicePixelRatio);
  const height = Math.floor(canvas.clientHeight * devicePixelRatio);
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  const w = Math.floor(width / (split ? 2 : 1));
  const ppd = w / fov;
  const x0 = w / 2, y0 = height / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,w,height);
  ctx.clip();
  ctx.fillStyle = trial.id === 'SWAP' ? '#e8d34a' : '#808080';
  ctx.fillRect(0,0,w,height);
  if (trial.condition === 'with glare') {
    const glare = ctx.createRadialGradient(x0,y0,0,x0,y0,8*ppd);
    glare.addColorStop(0,'rgba(255,255,255,.35)');
    glare.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle = glare;
    ctx.fillRect(0,0,w,height);
  }
  ctx.strokeStyle = '#151915';
  ctx.lineWidth = 2 * devicePixelRatio;
  ctx.beginPath();
  ctx.moveTo(x0-5*devicePixelRatio,y0);
  ctx.lineTo(x0+5*devicePixelRatio,y0);
  ctx.moveTo(x0,y0-5*devicePixelRatio);
  ctx.lineTo(x0,y0+5*devicePixelRatio);
  ctx.stroke();
  if (trial.category !== 'catch' && elapsed >= 0 && elapsed < (trial.id === 'KINETIC' ? 5000 : 200)) {
    const p = trial.id === 'KINETIC' ? kineticPosition(trial,elapsed) : trial;
    const x = x0 + p.x*ppd, y = y0 - p.y*ppd;
    if (trial.id === 'FDT') {
      for (let n = -2; n <= 2; n++) {
        ctx.fillStyle = n % 2 ? '#404040' : '#d0d0d0';
        ctx.fillRect(x+n*ppd-ppd/2,y-2.5*ppd,ppd,5*ppd);
      }
    } else {
      const grey = trial.id === 'CST' ? Math.round(128*(1+trial.stimulus)) : 250 - ((trial.stimulus ?? 15)-15)*5;
      ctx.fillStyle = trial.id === 'SWAP' ? '#1f3bff' : `rgb(${grey},${grey},${grey})`;
      ctx.beginPath();
      ctx.arc(x,y,Math.max(.43*ppd,2.5*devicePixelRatio)/2,0,2*Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
  if (split) ctx.drawImage(canvas,0,0,w,height,w,0,w,height);
}
export function useSpace(fn) {
  useEffect(() => {
    const listener = event => {
      if (event.code !== 'Space' || event.repeat || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return;
      event.preventDefault();
      fn();
    };
    window.addEventListener('keydown',listener);
    return () => window.removeEventListener('keydown',listener);
  },[fn]);
}

export default function Runner({queue, participant, fov, split, practice, onFinish}) {
  const field = useRef(null), panel = useRef(null), wake = useRef(null);
  const [index,setIndex] = useState(0);
  const [stage,setStage] = useState('ready');
  const [note,setNote] = useState('');
  const machine = useRef(null);
  if (!machine.current) machine.current = {trials:practice ? [
    {id:'SAP',variant:'24-2',eye:participant.eye === 'left' ? 'left' : 'right', x:4,y:4,stimulus:15,condition:'standard',category:'primary'},
  ] : plan(queue[0].id,queue[0].variant,queue[0].eye), rows:[], saved:[], onset:null, response:null, due:null, i:0};
  const m = machine.current;
  const current = queue[index];
  const mode = split ? `Headset split-screen, uncalibrated FOV ${fov} degrees` : 'Browser demo';
  function pause(reason) {
    m.onset = m.response = m.due = null;
    setNote(reason);
    setStage(old => old === 'running' ? 'paused' : old);
  }
  function finish(status) {
    if (practice) {
      if (status === 'Complete' && m.rows[0]?.responseTime != null) onFinish();
      else {
        m.rows = []; m.i = 0; m.due = m.onset = m.response = null;
        setNote('Try again and press Space or tap the field after you see the target.');
        setStage('ready');
      }
      return;
    }
    const run = {id:crypto.randomUUID(), test:current.id, variant:current.variant, eye:current.eye,
      participant, mode, calibration:'Not supplied', status, trials:m.rows, date:new Date().toISOString(), source:'Browser demo'};
    const saved = [...m.saved,run];
    if (status === 'Incomplete' || index + 1 === queue.length) {
      if (document.fullscreenElement === panel.current) document.exitFullscreen().catch(() => {});
      onFinish(saved);
      return;
    }
    machine.current = {saved, trials:plan(queue[index+1].id,queue[index+1].variant,queue[index+1].eye),
      rows:[], onset:null,response:null,due:null,i:0};
    if (current.eye !== queue[index+1].eye) setStage('ready');
    setIndex(index+1);
  }
  function respond() {
    if (stage !== 'running' || document.hidden || m.onset === null) return;
    const trial = m.trials[m.i];
    const elapsed = performance.now() - m.onset;
    if (!responseAllowed(trial,elapsed,false,m.response !== null)) return;
    m.response = elapsed;
  }
  useSpace(respond);
  useEffect(() => {
    const hide = () => { if (document.hidden && stage === 'running') pause('Tab hidden. The interrupted trial will repeat.'); };
    document.addEventListener('visibilitychange',hide);
    let frame;
    const tick = now => {
      const trial = m.trials[m.i];
      if (stage === 'running' && !document.hidden) {
        m.due ??= now + 600 + Math.random()*500;
        if (now >= m.due) m.onset ??= now;
        if (m.onset !== null && now - m.onset >= windowMs(trial)) {
          const captured = trial.id === 'KINETIC' && trial.category === 'primary' && m.response !== null ? kineticPosition(trial,m.response) : {};
          m.rows.push({...trial,...captured,mode,onset:m.onset,responseTime:m.response,
            outcome:trial.category === 'catch' ? (m.response === null ? 'Correct rejection' : 'False positive') : (m.response === null ? 'Missed' : 'Seen')});
          m.i++;
          m.due = m.onset = m.response = null;
          if (m.i === m.trials.length) { finish('Complete'); return; }
        }
      }
      draw(field.current,m.trials[m.i],m.onset === null ? -1 : now-m.onset,fov,split);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange',hide); };
  },[stage,index,fov,split]);
  useEffect(() => () => {wake.current?.release().catch(() => {});},[]);
  async function fullscreen() {
    const failed = [];
    try { await panel.current.requestFullscreen(); } catch { failed.push('fullscreen'); }
    try { await screen.orientation.lock('landscape'); } catch { failed.push('orientation lock'); }
    try { wake.current = await navigator.wakeLock.request('screen'); } catch { failed.push('wake lock'); }
    setNote(failed.length ? 'Unavailable on this device: '+failed.join(', ')+'.' : '');
  }
  return <section ref={panel} className="runner">
    <div className="runnerbar"><div><div className="eyebrow">{practice ? 'Required practice' : `Short demo · Test ${index+1} of ${queue.length}`}</div>
    <h2>{practice ? 'Fixation practice' : `${current.id} · ${current.variant} · ${current.eye} eye`}</h2></div>
    {split && <button onClick={fullscreen}>Fullscreen</button>}</div>
    <p>{practice ? 'Keep your gaze on the centre cross. Press Space or tap after a target appears.' : 'Keep your gaze on the cross. Press Space or tap the field when you see a target.'}</p>
    {!practice && stage === 'ready' && <p>Prepare the {current.eye} eye before starting.</p>}
    <canvas ref={field} aria-label="Visual stimulus field" onPointerDown={respond} style={{aspectRatio:split?'2 / 1':'1 / 1'}}/>
    <div className="actions">
      {stage === 'running' ? <button onClick={() => pause('Paused. The current trial will repeat.')}>Pause</button> : <button className="primary" onClick={() => {setNote('');setStage('running');}}>{stage === 'paused' ? 'Resume' : practice ? 'Start practice' : 'Start eye'}</button>}
      {stage === 'running' && <button onClick={respond}>I saw a target</button>}
      {!practice && <button onClick={() => finish('Incomplete')}>End and save incomplete</button>}
    </div>
    <p role="status">{note}</p>
  </section>;
}
