import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createUserWithEmailAndPassword,onAuthStateChanged,signInWithEmailAndPassword,signOut,updateProfile} from 'firebase/auth';
import {doc,getDoc,setDoc} from 'firebase/firestore';
import '@fontsource/newsreader/latin-600.css';
import '@fontsource/public-sans/latin-400.css';
import '@fontsource/public-sans/latin-600.css';
import './style.css';
import {eyes,plan,readRuns,storeRuns,tests,validate} from './model.js';
import {Preview} from './plots.jsx';
import Runner,{useSpace} from './Runner.jsx';
import {Results,Sample} from './results.jsx';
import LiveUnity from './LiveUnity.jsx';
import {auth,db} from './firebase.js';

const navigate=page=>{location.hash=page;};
const initial={name:'',age:'',eye:''};
function Setup({participant,split,setSplit,fov,setFov,onStart}) {
  const [input,setInput]=useState('');
  const [practice,setPractice]=useState(false);
  const [active,setActive]=useState(false);
  const goodFov=Number(fov)>=64 && Number(fov)<=160;
  useSpace(()=>{if(!active)setInput('Space');});
  return <><div className="eyebrow">03 / Session setup</div><h1>Clicker and fixation check</h1>
    <div className="card setup"><h2>Display</h2><label className="check"><input type="checkbox" checked={split} onChange={e=>{setSplit(e.target.checked);setPractice(false);setActive(false);}}/> Headset split-screen</label>
    <label>Horizontal field of view per eye (°)<input type="number" min="64" max="160" value={fov} onChange={e=>{setFov(e.target.value);setPractice(false);setActive(false);}}/></label>
    {!goodFov && <p role="alert">Enter 64–160 degrees to keep the demo’s widest target in the horizontal scene.</p>}
    <p>Device calibration · Not supplied</p></div>
    <div className="card setup"><h2>Input check</h2><p>Press Space or use the button. Volume-only Bluetooth clickers send a media command the browser cannot reliably receive. Use the on-screen button as a fallback.</p>
    <button onClick={()=>setInput('On-screen button')}>Check on-screen input</button>
    <p role="status">{input ? `Input detected · ${input}` : 'Waiting for input'}</p></div>
    <div className="card setup"><h2>Fixation practice</h2><p>{practice?'Practice complete':'Complete one practice response before starting the session.'}</p>
    {active?<Runner queue={[]} participant={participant} split={split} fov={Number(fov)} practice onFinish={()=>{setPractice(true);setActive(false);}}/>:
      <button disabled={!input||!goodFov} onClick={()=>{setPractice(false);setActive(true);}}>Open fixation practice</button>}</div>
    <button className="primary" disabled={!practice||!input||!goodFov} onClick={onStart}>Start demo session</button></>;
}
function Account({page,user}) {
  const [msg,setMsg]=useState('');
  const [name,setName]=useState(user?.displayName??'');
  useEffect(()=>{
    if(page!=='profile'||!user||!db)return;
    let active=true;
    getDoc(doc(db,'users',user.uid)).then(s=>{if(active&&s.exists())setName(s.data().name);}).catch(()=>{if(active)setMsg('Could not load the saved profile.');});
    return ()=>{active=false;};
  },[page,user]);
  const title={login:'Log in',signup:'Sign up',profile:'Profile'}[page];
  async function submit(e) {
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    try {
      if(page==='profile'){
        await updateProfile(user,{displayName:name});
        await setDoc(doc(db,'users',user.uid),{name},{merge:true});
        setMsg('Profile saved.');
      } else {
        await (page==='signup'?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,data.get('email'),data.get('password'));
        navigate('dashboard');
      }
    } catch(error){setMsg(error.code??error.message);}
  }
  return <><h1>{title}</h1>{!auth?<p>Firebase is not configured. The browser demo is available without an account.</p>:page==='profile'&&!user?<a href="#login">Log in to open your profile</a>:<form className="card form" onSubmit={submit}>
    {page==='profile'?<><p>{user.email}</p><label>Display name<input value={name} onChange={e=>setName(e.target.value)} required maxLength={80}/></label></>:<><label>Email<input type="email" name="email" required/></label><label>Password<input name="password" type="password" minLength={6} required/></label></>}
    <div className="actions"><button className="primary">{page==='profile'?'Save profile':title}</button>{user&&<button type="button" onClick={()=>signOut(auth).then(()=>navigate('home')).catch(()=>setMsg('Sign-out failed.'))}>Sign out</button>}</div>
    <p role="status">{msg}</p></form>}</>;
}
function History({runs,open}) {
  const [filters,setFilters]=useState({eye:'',test:'',status:'',sort:'new'});
  const filtered=runs.filter(r=>['eye','test','status'].every(key=>!filters[key]||r[key]===filters[key]))
    .sort((a,b)=>filters.sort==='new'?b.date.localeCompare(a.date):a.date.localeCompare(b.date));
  return <><h1>Run history</h1><p>Browser demo and simulator records are labelled in this browser’s local history.</p><div className="actions">
    {Object.entries({eye:['right','left'],test:tests.map(t=>t.id),status:['Complete','Incomplete'],sort:['new','old']}).map(([key,options])=>
      <label className="capitalize" key={key}>{key}<select value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}>{key!=='sort'&&<option value="">All</option>}{options.map(x=><option key={x} value={x}>{x==='new'?'Newest first':x==='old'?'Oldest first':x}</option>)}</select></label>)}</div>
    {filtered.length?<div className="scroll"><table><thead><tr>{['Date','Test','Eye','Status','Source','Report'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{filtered.map(r=><tr key={r.id}><td>{new Date(r.date).toLocaleString()}</td><td>{r.test}</td><td>{r.eye}</td><td>{r.status}</td><td>{r.source}</td><td><button onClick={()=>open([r])}>Open</button></td></tr>)}</tbody></table></div>:<p>No runs match the current filters.</p>}</>;
}
function Simulator({save}) {
  const [session,setSession]=useState(null);
  const [status,setStatus]=useState('Idle');
  const [error,setError]=useState('');
  function prepare(){
    const number=crypto.getRandomValues(new Uint32Array(1))[0]%1000000;
    setSession({id:crypto.randomUUID(),code:String(number).padStart(6,'0'),date:new Date().toISOString(),expires:Date.now()+300000});
    setStatus('Awaiting simulated pairing');setError('');
  }
  function redeem(e){e.preventDefault(); if(Date.now()>=session.expires||new FormData(e.target).get('code')!==session.code){setError('The simulated code is incorrect or expired.');return;}setStatus('Simulated device paired');setError('');}
  function upload(){
    const trial=plan('SAP','24-2','right',()=>.5)[0];
    save([{id:session.id,test:'SAP',variant:'24-2',eye:'right',mode:'Unity simulator',
      participant:{name:'Fictional participant',age:22,eye:'right'},status:'Complete',source:'Unity simulator · fictional',
      calibration:'Not supplied',date:session.date,trials:[{...trial,mode:'Unity simulator',onset:1000,responseTime:340,outcome:'Seen'}]}],false);
    setStatus('Fictional result uploaded');
  }
  return <><div className="eyebrow">Integration demo</div><h1>Unity session simulator</h1><p>Pairing and uploads here are simulated in the browser. Results are fictional and clearly marked in History.</p><div className="card form"><button className="primary" onClick={prepare}>Prepare simulated session</button><p role="status">{status}</p>
    {status==='Awaiting simulated pairing'&&<form onSubmit={redeem}><p>Pairing code <strong>{session.code}</strong> · expires in five minutes</p><label>Enter simulated code<input name="code" inputMode="numeric" required/></label><button>Pair simulated device</button></form>}
    {['Simulated device paired','Fictional result uploaded'].includes(status)&&<button onClick={upload}>{status==='Fictional result uploaded'?'Retry simulated upload':'Upload fictional result'}</button>}
    <p role="alert">{error}</p></div></>;
}
function App() {
  const [page,setPage]=useState(location.hash.slice(1)||'home');
  const [form,setForm]=useState(initial), [participant,setParticipant]=useState(null), [errors,setErrors]=useState({});
  const [selection,setSelection]=useState({SAP:'24-2'}),[variants,setVariants]=useState({});
  const [split,setSplit]=useState(false),[fov,setFov]=useState(64),[queue,setQueue]=useState(null);
  const [runs,setRuns]=useState(()=>readRuns(localStorage)),[report,setReport]=useState([]);
  const [user,setUser]=useState(null),[storageError,setStorageError]=useState('');
  useEffect(()=>{if(auth)return onAuthStateChanged(auth,setUser);},[]);
  useEffect(()=>{const change=()=>{setPage(location.hash.slice(1)||'home');window.scrollTo(0,0);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  function register(e){
    e.preventDefault();
    const failures=validate(form);setErrors(failures);
    if(Object.keys(failures).length) return;
    setParticipant({...form,name:form.name.trim(),age:Number(form.age)});
    navigate('library');
  }
  function open(items){setReport(items);navigate('results');}
  function save(items,show=true){
    try{storeRuns(localStorage,items);setRuns(readRuns(localStorage));setStorageError('');}
    catch{setStorageError('The browser could not save these runs to local history.');}
    if(show){setQueue(null);open(items);}
  }
  const requireRegistration=<p>Complete <a href="#home">participant registration</a> first.</p>;
  const nav=[['home','Registration'],['library','Test library'],['dashboard','Dashboard'],['history','History']];
  return <><header><div className="shell mast"><a className="logo" href="#home"><svg viewBox="0 0 28 20" aria-hidden="true"><path d="M1 10s5-8 13-8 13 8 13 8-5 8-13 8S1 10 1 10Z"/><circle cx="14" cy="10" r="4"/></svg>GlaucoMetric</a><nav aria-label="Main navigation">{nav.map(([key,label])=><a key={key} href={'#'+key} aria-current={page===key?'page':undefined}>{label}</a>)}<a href={user?'#profile':'#login'}>{user?'Profile':'Log in'}</a></nav></div></header>
    <main className="shell">
    {storageError&&<p role="alert">{storageError}</p>}
    {page==='home'&&<div className="home"><section><div className="eyebrow">Final-year research project</div>
      <h1>AI-Enabled Virtual Reality-Based Portable Glaucoma Screening System</h1>
      <p className="intro">Research prototype for exploring visual field responses. For demonstration and research use only.</p>
      <form noValidate className="card form registration" onSubmit={register}><div className="eyebrow">01 / Session registration</div><h2>Participant details</h2>
      {[['name','Participant name','text'],['age','Age','number'],['eye','Eye to test','select']].map(([key,label,type])=><label key={key}>{label}
        {type==='select'?<select aria-label={label} value={form[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?'err-'+key:undefined} onChange={e=>setForm({...form,[key]:e.target.value})}><option value="">Select eye</option><option value="right">Right eye</option><option value="left">Left eye</option><option value="both">Both eyes in sequence</option></select>:<input aria-label={label} type={type} value={form[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?'err-'+key:undefined} onChange={e=>setForm({...form,[key]:e.target.value})} placeholder={key==='name'?'Enter name':'Years'}/>}
        {errors[key]&&<span role="alert" className="error" id={'err-'+key}>{errors[key]}</span>}</label>)}
      <button className="primary">Continue to test library <span aria-hidden="true">→</span></button></form>
    </section><aside className="card"><Sample/></aside></div>}
    {page==='library'&&<><div className="eyebrow">02 / Session configuration</div><div className="heading"><div><h1>Test library</h1><p>Choose the visual field tests to include in this session.</p></div><button onClick={()=>setSelection(Object.fromEntries(tests.map(t=>[t.id,variants[t.id]??t.variants[0]])))}>Select all</button></div>
      {!participant&&requireRegistration}{['Core','Specialized'].map(group=><section key={group} className="library"><h2>{group}</h2><div className="grid tests">{tests.filter(t=>t.group===group).map(t=>{
        const v=variants[t.id]??t.variants[0];return <article className="card test" key={t.id}><Preview id={t.id} variant={v} eye={participant?.eye==='left'?'left':'right'}/><h3>{t.id}</h3><p>{t.name}</p>
        {t.id==='SAP'&&<small>Illustrative grid</small>}{t.id==='FDT'&&<small>Static simulation</small>}
        <label>Variant<select value={v} onChange={e=>{setVariants({...variants,[t.id]:e.target.value});if(selection[t.id])setSelection({...selection,[t.id]:e.target.value});}}>{t.variants.map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={!!selection[t.id]} onChange={e=>{const next={...selection};if(e.target.checked)next[t.id]=v;else delete next[t.id];setSelection(next);}}/> Include in session</label></article>;})}</div></section>)}
      <div className="actions"><button className="primary" disabled={!participant||!Object.keys(selection).length} onClick={()=>navigate('setup')}>Continue to clicker check</button><p>Short demo · Full-test estimate {import.meta.env.VITE_FULL_TEST_ESTIMATE||'5–8 min'} per test.</p></div></>}
    {page==='setup'&&(participant&&Object.keys(selection).length?<Setup participant={participant} split={split} setSplit={setSplit} fov={fov} setFov={setFov} onStart={()=>{setQueue(eyes(participant.eye).flatMap(eye=>tests.filter(t=>selection[t.id]).map(t=>({id:t.id,variant:selection[t.id],eye}))));navigate('run');}}/>:requireRegistration)}
    {page==='run'&&(queue?<Runner queue={queue} participant={participant} fov={Number(fov)} split={split} onFinish={save}/>:<p>Complete the <a href="#setup">session setup</a> first.</p>)}
    {page==='results'&&(report.length?<Results runs={report}/>:<p>Open a saved run from <a href="#history">History</a>.</p>)}
    {page==='history'&&<History runs={runs} open={open}/>}
    {page==='dashboard'&&<><h1>Dashboard</h1><p>{user?.email??'Browser demo workspace'}</p><div className="grid"><section className="card"><h2>Browser demo</h2><p>{runs.filter(r=>r.source==='Browser demo').length} locally saved runs</p><a href="#home">Register a participant →</a></section><section className="card"><h2>Unity VR</h2><p>Explore pairing and fictional results in the simulator.</p><a href="#unity-live">Prepare a Unity VR session →</a><br/><a href="#unity">Open Unity session simulator →</a></section></div></>}
    {page==='unity-live'&&<LiveUnity user={user} participant={participant} selection={selection} open={open}/>}
    {page==='unity'&&<Simulator save={save}/>}
    {['login','signup','profile'].includes(page)&&<><Account key={page} page={page} user={user}/>{page==='login'&&<a href="#signup">Create an account</a>}</>}
    </main><footer><div className="shell"><span>GlaucoMetric</span><span>Research prototype · Visual field demonstration</span></div></footer></>;
}
createRoot(document.getElementById('root')).render(<App/>);
