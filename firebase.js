import {initializeApp} from 'firebase/app';
import {getFunctions,connectFunctionsEmulator} from 'firebase/functions';
import {getAuth,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';
const {VITE_FIREBASE_API_KEY:apiKey,VITE_FIREBASE_AUTH_DOMAIN:authDomain,VITE_FIREBASE_PROJECT_ID:projectId,VITE_FIREBASE_APP_ID:appId} = import.meta.env;
const app = apiKey && authDomain && projectId && appId ? initializeApp({apiKey,authDomain,projectId,appId}) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const functions = app ? getFunctions(app) : null;
if (app && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  connectAuthEmulator(auth,'http://127.0.0.1:9099');
  connectFirestoreEmulator(db,'127.0.0.1',8080);
  connectFunctionsEmulator(functions,'127.0.0.1',5001);
}
