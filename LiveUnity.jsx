import React,{useEffect,useState} from 'react';
import {collection,doc,onSnapshot} from 'firebase/firestore';
import {httpsCallable} from 'firebase/functions';
import {db,functions} from './firebase.js';
import {tests} from './model.js';

export default function LiveUnity({user,participant,selection,open}) {
  const [session,setSession]=useState(null),[status,setStatus]=useState(''),[results,setResults]=useState([]),[error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!session||!user)return;
    const ref=doc(db,'users',user.uid,'vrSessions',session.sessionId);
    const fail=()=>setError('Could not read the Unity session from Firestore.');
    const unsub=onSnapshot(ref,s=>setStatus(s.data()?.status??'Session unavailable'),fail);
    const unsubResults=onSnapshot(collection(ref,'results'),s=>setResults(s.docs.map(d=>({...d.data(),id:d.id}))),fail);
    return ()=>{unsub();unsubResults();};
  },[session,user]);
  async function prepare(){
    setBusy(true);setError('');
    try {
      const response=await httpsCallable(functions,'createSession')({
        participantId:crypto.randomUUID(),eye:participant.eye,
        tests:tests.filter(t=>selection[t.id]).map(t=>({id:t.id,variant:selection[t.id]})),
      });
      setResults([]);setSession(response.data);setStatus('Awaiting pairing');
    } catch {setError('Could not prepare a Unity session. Check the Firebase configuration and deployment.');}
    finally{setBusy(false);}
  }
  return <><h1>Unity VR session</h1><p>Pair a Cardboard app signed in to the same Firebase account.</p>
    {!functions?<p>Configure Firebase to enable real pairing. <a href="#unity">Open the simulator</a>.</p>:!user?<p><a href="#login">Log in</a> to prepare a Unity session.</p>:!participant||!Object.keys(selection).length?
    <p><a href="#home">Register a participant</a> and choose tests first.</p>:<div className="card form">
      <button className="primary" disabled={busy} onClick={prepare}>Prepare Unity session</button>
      {session&&<><p role="status">{status}</p>{status==='Awaiting pairing'&&<p>Pairing code <strong>{session.code}</strong> · Expires at {new Date(session.expiresAt).toLocaleTimeString()}</p>}{!!results.length&&<button onClick={()=>open(results)}>View uploaded results</button>}</>}
      {error&&<p role="alert">{error}</p>}
    </div>}
  </>;
}
