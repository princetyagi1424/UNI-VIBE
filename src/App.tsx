import {useCallback,useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {ArrowRight,Ban,Flag,Headphones,LogOut,MessageCircle,Mic,MicOff,ShieldCheck,Sparkles,Video,VideoOff,X,Save} from 'lucide-react';
import type {Session} from '@supabase/supabase-js';
import {supabase,type Profile,type ChatMessage} from './lib/supabase';
import {getGoogleIdToken} from './lib/firebase';

type Mode='video'|'voice'|'text';
type Match={id:string;partner:Profile;mode:Mode};
const iceServers:RTCIceServer[]=[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']},...(import.meta.env.VITE_TURN_URL?[{urls:import.meta.env.VITE_TURN_URL,username:import.meta.env.VITE_TURN_USERNAME,credential:import.meta.env.VITE_TURN_CREDENTIAL}]:[])];
const initials=(s:string)=>s.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'U';
const authErrorText=(value:string)=>{const v=value.toLowerCase();if(v.includes('auth/unauthorized-domain'))return 'Firebase has not allowed this website yet. In Firebase, open Authentication → Settings → Authorized domains and add '+window.location.hostname;if(v.includes('auth/operation-not-allowed'))return 'Google sign-in is off in Firebase. Enable it under Authentication → Sign-in method.';if(v.includes('auth/popup-blocked'))return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';if(v.includes('auth/popup-closed-by-user')||v.includes('auth/cancelled-popup-request'))return 'The Google window closed before sign-in finished. Please try again.';if(v.includes('audience'))return 'Supabase does not accept this Client ID yet. Add the Firebase Web client ID under Supabase → Authentication → Providers → Google → Client IDs.';if(v.includes('provider is not enabled')||v.includes('unsupported provider'))return 'Google sign-in is not enabled in Supabase yet. The project owner must enable Google under Authentication → Providers and add the Google OAuth Client ID and Secret.';if(v.includes('redirect')||v.includes('url not allowed'))return 'This website URL is not allowed for sign-in. Add the current website URL to Supabase Authentication → URL Configuration.';if(v.includes('university')||v.includes('verified')||v.includes('domain'))return 'Your university email domain is not approved yet. Ask the UniVibe administrator to verify and activate your university domain.';return value};

export default function App(){
 const [session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile|null>(null),[loading,setLoading]=useState(true);
 const [error,setError]=useState(''),[mode,setMode]=useState<Mode>('video'),[searching,setSearching]=useState(false),[status,setStatus]=useState('');
 const [match,setMatch]=useState<Match|null>(null),[messages,setMessages]=useState<ChatMessage[]>([]),[message,setMessage]=useState('');
 const [reportOpen,setReportOpen]=useState(false),[reason,setReason]=useState('harassment'),[details,setDetails]=useState('');
 const [profileOpen,setProfileOpen]=useState(false),[nameDraft,setNameDraft]=useState(''),[avatarDraft,setAvatarDraft]=useState(''),[savingProfile,setSavingProfile]=useState(false);
 const [toast,setToast]=useState(''),[micOn,setMicOn]=useState(true),[cameraOn,setCameraOn]=useState(true),[remoteReady,setRemoteReady]=useState(false);
 const [details2,setDetails2]=useState<{age:number;gender:string}|null|undefined>(undefined),[age,setAge]=useState(''),[gender,setGender]=useState(''),[wantGender,setWantGender]=useState('any'),[wantDomain,setWantDomain]=useState(''),[unis,setUnis]=useState<{domain:string;university_name:string;online:number}[]>([]),[unisOpen,setUnisOpen]=useState(false);
 const localVideo=useRef<HTMLVideoElement>(null),remoteVideo=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),matchRef=useRef<Match|null>(null),token=useRef(0),findRef=useRef<()=>void>(()=>{});
 const notify=(s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),3000)};
 const loadProfile=useCallback(async(id:string)=>{if(!supabase)return;const {data,error}=await supabase.from('profiles').select('user_id,display_name,avatar_url,university_domain,university_name,is_active').eq('user_id',id).maybeSingle();if(error)throw error;if(!data)throw new Error('Your university email domain is not approved yet.');setProfile(data as Profile)},[]);
 useEffect(()=>{if(!supabase){setLoading(false);return}let alive=true;supabase.auth.getSession().then(async({data,error})=>{if(error)setError(error.message);if(data.session){setSession(data.session);try{await loadProfile(data.session.user.id)}catch(e){setError(e instanceof Error?e.message:'Profile unavailable')}}if(alive)setLoading(false)});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{setSession(s);if(!s){setProfile(null);setMatch(null);setSearching(false)}else window.setTimeout(()=>loadProfile(s.user.id).catch(e=>setError(e instanceof Error?e.message:'Profile unavailable')),0)});return()=>{alive=false;subscription.unsubscribe()}},[loadProfile]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const callbackError=params.get('error_description')||params.get('error');if(callbackError){setError(authErrorText(callbackError));params.delete('error');params.delete('error_description');params.delete('error_code');const query=params.toString();window.history.replaceState({},document.title,window.location.pathname+(query?'?'+query:'')+window.location.hash)}},[]);
 useEffect(()=>{matchRef.current=match},[match]);
 const signIn=async()=>{if(!supabase)return;setError('');try{const idToken=await getGoogleIdToken();const {error}=await supabase.auth.signInWithIdToken({provider:'google',token:idToken});if(error)setError(authErrorText(error.message))}catch(e){setError(authErrorText(e instanceof Error?e.message:'Google sign-in could not start. Please try again.'))}};
 const uid=profile?.user_id;
 useEffect(()=>{setDetails2(undefined);if(!supabase||!uid)return;void supabase.from('student_details').select('age,gender').eq('user_id',uid).maybeSingle().then(({data,error})=>{if(error)setError(error.message);else setDetails2(data)})},[uid]);
 useEffect(()=>{if(!supabase||!uid)return;const load=()=>void supabase!.rpc('university_activity').then(({data})=>{if(data)setUnis(data)});load();const timer=window.setInterval(load,30000);return()=>window.clearInterval(timer)},[uid]);
 const saveDetails=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!uid)return;const years=Number(age);if(!Number.isInteger(years)||years<18||years>99){setError('UniVibe is only for students aged 18 or older.');return}if(!gender){setError('Choose your gender.');return}const {error}=await supabase.from('student_details').insert({user_id:uid,age:years,gender});if(error){setError(error.message);return}setError('');setDetails2({age:years,gender})};
 const stopMedia=useCallback(()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(localVideo.current)localVideo.current.srcObject=null;setMicOn(true);setCameraOn(true)},[]);
 const leave=async()=>{const active=matchRef.current;matchRef.current=null;setMatch(null);setMessages([]);setReportOpen(false);if(!supabase)return;await supabase.rpc('leave_student_match_queue');if(active)await supabase.from('conversations').update({status:'ended',ended_at:new Date().toISOString()}).eq('id',active.id)};
 const stop=async()=>{token.current++;setSearching(false);setStatus('');stopMedia();await leave()};
 const find=async()=>{const client=supabase;if(!client||!profile)return;const current=++token.current;const stale=()=>current!==token.current;setError('');setSearching(true);setStatus('Looking for a student who matches your filters…');
  try{await leave();if(stale())return;
   const wantVideo=mode==='video';
   if(mode==='text')stopMedia();else if(!stream.current||(stream.current.getVideoTracks().length>0)!==wantVideo){stopMedia();const media=await navigator.mediaDevices.getUserMedia({audio:true,video:wantVideo?{facingMode:'user'}:false});if(stale()){media.getTracks().forEach(t=>t.stop());return}stream.current=media;if(localVideo.current)localVideo.current.srcObject=media}
   let partnerId:string|null=null,conversationId:string|null=null;
   const join=async()=>{const {data,error}=await client.rpc('join_filtered_queue',{p_chat_mode:mode,p_want_gender:wantGender,p_want_domain:wantDomain||null});if(error)throw error;const row=Array.isArray(data)?data[0]:data;if(row?.queue_status==='matched'){partnerId=row.other_user_id;conversationId=row.new_conversation_id}};
   await join();
   for(let i=1;!partnerId&&!stale();i++){await new Promise(r=>setTimeout(r,1600));if(stale())return;
    const {data:q,error:qError}=await client.from('match_queue').select('status,matched_user_id,conversation_id').eq('user_id',profile.user_id).maybeSingle();if(qError)throw qError;
    if(q?.status==='matched'){partnerId=q.matched_user_id;conversationId=q.conversation_id}
    else if(i%(15+Math.floor(Math.random()*6))===0)await join();
    else if(i%10===0){const {error}=await client.rpc('touch_student_match_queue');if(error)throw error}}
   if(stale())return;
   const {data:p,error:pError}=await client.from('profiles').select('user_id,display_name,avatar_url,university_domain,university_name,is_active').eq('user_id',partnerId!).single();if(pError)throw pError;if(stale())return;
   const next={id:conversationId!,partner:p as Profile,mode};matchRef.current=next;setMatch(next);setSearching(false);setStatus('')
  }catch(e){if(!stale()){await stop();setError(e instanceof DOMException?'Camera or microphone is blocked. Allow access in your browser settings, then press Start.':(e as Error).message||'Matching failed')}}};
 findRef.current=find;
 const logout=async()=>{await stop();await supabase?.auth.signOut()};
 useEffect(()=>()=>{token.current++;stopMedia()},[stopMedia]);
 useEffect(()=>{const client=supabase;if(!client||!profile||!match)return;const {id,partner}=match;const me=profile.user_id;let dead=false,offered=false;
  const fail=(e:unknown)=>{if(!dead)notify((e as Error).message||'Connection problem')};
  const addMessage=(m:ChatMessage)=>setMessages(old=>dead||old.some(x=>x.id===m.id)?old:[...old,m].sort((a,b)=>a.created_at.localeCompare(b.created_at)));
  const ended=()=>{if(dead)return;dead=true;matchRef.current=null;notify('The other student left. Finding the next one…');findRef.current()};
  const pc=match.mode==='text'?null:new RTCPeerConnection({iceServers});
  const send=(kind:string,payload:unknown)=>client.from('call_signals').insert({conversation_id:id,sender_id:me,recipient_id:partner.user_id,kind,payload}).then(({error})=>{if(error)fail(error)});
  if(pc){stream.current?.getTracks().forEach(t=>pc.addTrack(t,stream.current!));
   pc.ontrack=e=>{if(remoteVideo.current)remoteVideo.current.srcObject=e.streams[0];setRemoteReady(true)};
   pc.onicecandidate=e=>{if(e.candidate&&!dead)void send('ice',e.candidate.toJSON())};
   let connected=false;pc.onconnectionstatechange=()=>{const state=pc.connectionState;if(state==='connected')connected=true;else if(state==='failed'&&!connected)notify('Could not connect the call on this network. Press Next.');else if(state==='disconnected'||state==='failed')window.setTimeout(()=>{if(dead||pc.connectionState==='connected')return;void client.from('conversations').update({status:'ended',ended_at:new Date().toISOString()}).eq('id',id).then(()=>ended())},8000)}}
  const ice:RTCIceCandidateInit[]=[],seen=new Set<string>();let chain=Promise.resolve();
  type Signal={id:string;conversation_id:string;kind:string;payload:any};
  const handle=async(x:Signal)=>{if(!pc||dead)return;
   if(x.kind==='ice'){if(pc.remoteDescription)await pc.addIceCandidate(x.payload);else ice.push(x.payload);return}
   if(x.kind!=='offer'&&x.kind!=='answer')return;
   await pc.setRemoteDescription(x.payload);for(const c of ice.splice(0))await pc.addIceCandidate(c);
   if(x.kind==='offer'){await pc.setLocalDescription(await pc.createAnswer());await send('answer',pc.localDescription)}};
  const push=(x:Signal)=>{if(x.conversation_id!==id||seen.has(x.id))return;seen.add(x.id);chain=chain.then(()=>handle(x)).catch(fail)};
  const channel=client.channel('room:'+id+':'+me)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'call_signals',filter:'recipient_id=eq.'+me},p=>push(p.new as Signal))
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'conversation_id=eq.'+id},p=>addMessage(p.new as ChatMessage))
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'conversations',filter:'id=eq.'+id},p=>{if((p.new as {status:string}).status==='ended')ended()})
   .subscribe(async state=>{if(state!=='SUBSCRIBED'||dead)return;
    const [c,m,x]=await Promise.all([client.from('conversations').select('status').eq('id',id).maybeSingle(),client.from('chat_messages').select('*').eq('conversation_id',id),client.from('call_signals').select('*').eq('conversation_id',id).eq('recipient_id',me).order('created_at')]);
    if(dead)return;if(c.data?.status==='ended'){ended();return}
    (m.data as ChatMessage[]|null)?.forEach(addMessage);(x.data as Signal[]|null)?.forEach(push);
    if(pc&&me<partner.user_id&&!offered){offered=true;try{await pc.setLocalDescription(await pc.createOffer());await send('offer',pc.localDescription)}catch(e){fail(e)}}});
  return()=>{dead=true;pc?.close();if(remoteVideo.current)remoteVideo.current.srcObject=null;setRemoteReady(false);void client.removeChannel(channel)}},[match?.id]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&(match||searching)){if(reportOpen)setReportOpen(false);else findRef.current()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[match,searching,reportOpen]);
 useEffect(()=>{document.querySelector('.messages')?.scrollTo(0,1e9)},[messages]);
 const sendMessage=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!profile||!match||!message.trim())return;const body=message.trim().slice(0,2000);setMessage('');const {error}=await supabase.from('chat_messages').insert({conversation_id:match.id,sender_id:profile.user_id,recipient_id:match.partner.user_id,body});if(error){setMessage(body);notify(error.message)}};
 const block=async()=>{if(!supabase||!profile||!match)return;const {error}=await supabase.from('student_blocks').insert({blocker_id:profile.user_id,blocked_id:match.partner.user_id});if(error&&!error.message.toLowerCase().includes('duplicate')){notify('Could not block student: '+error.message);return}notify('Student blocked.');findRef.current()};
 const report=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!profile||!match)return;const {error}=await supabase.from('student_reports').insert({reporter_id:profile.user_id,reported_id:match.partner.user_id,reason,details:details.trim()||null});if(error){notify('Could not submit report: '+error.message);return}notify('Report submitted.');setReportOpen(false);setDetails('')};
 const saveProfile=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!profile)return;const name=nameDraft.trim();if(name.length<2||name.length>40){notify('Name must be 2–40 characters.');return}let avatar:string|null=null;if(avatarDraft.trim()){try{const parsed=new URL(avatarDraft.trim());if(parsed.protocol!=='https:')throw new Error();avatar=parsed.toString()}catch{notify('Profile image must be a valid HTTPS image URL.');return}}setSavingProfile(true);const {data,error}=await supabase.from('profiles').update({display_name:name,avatar_url:avatar}).eq('user_id',profile.user_id).select('user_id,display_name,avatar_url,university_domain,university_name,is_active').single();setSavingProfile(false);if(error){notify(error.message);return}setProfile(data as Profile);setProfileOpen(false);notify('Profile updated.')};
 if(loading)return <div className="center"><Sparkles/> Loading UniVibe…</div>;
 
 if(session&&!profile&&!error)return <div className="center"><Sparkles/> Setting up your profile…</div>;
 if(session&&!profile)return <main className="auth"><div className="brand"><Sparkles/> uni<span>vibe</span></div><section className="hero"><p className="eyebrow">UNIVERSITY VERIFICATION</p><h1>One more step<br/><em>to join UniVibe.</em></h1><p>Your Google account is signed in, but we could not load an approved university profile.</p><div className="error">{error||'Your university email domain may not be approved yet. Only verified university domains can join.'}</div><button className="primary" onClick={logout}><LogOut size={17}/> Sign out</button><small><ShieldCheck size={15}/> Contact the UniVibe administrator if your university domain should be supported.</small></section><footer>UniVibe · A safer space for campus connections</footer></main>;
 if(!session||!profile)return <main className="auth"><div className="brand"><Sparkles/> uni<span>vibe</span></div><section className="hero"><p className="eyebrow">YOUR CAMPUS. YOUR PEOPLE.</p><h1>Good conversations<br/><em>start somewhere.</em></h1><p>Meet verified students from your university. Choose video, voice or text — no swiping required.</p><button className="primary" onClick={signIn}><b className="google">G</b> Continue with Google <ArrowRight size={18}/></button><small><ShieldCheck size={15}/> Google sign-in only · Verified university email required</small>{error&&<div className="error">{error}</div>}</section><footer>UniVibe · A safer space for campus connections</footer></main>;
 if(!details2)return <main className="auth"><div className="brand"><Sparkles/> uni<span>vibe</span></div>{details2===undefined&&!error?<section className="hero">Loading…</section>:<form className="report hero" onSubmit={saveDetails}><h2>Tell us about you</h2><label>Age<input type="number" inputMode="numeric" required value={age} onChange={e=>setAge(e.target.value)}/></label><label>Gender<select required value={gender} onChange={e=>setGender(e.target.value)}><option value="">Choose</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label><small>You must be 18 or older. These can’t be changed later.</small>{error&&<div className="error">{error}</div>}<button className="primary">Continue</button><button type="button" onClick={logout}>Sign out</button></form>}</main>;
 const busy=!!match||searching,toggle=(kind:'audio'|'video',on:boolean)=>stream.current?.getTracks().filter(t=>t.kind===kind).forEach(t=>t.enabled=on);
 return <main className="app"><header className="top"><div className="brand"><Sparkles/> uni<span>vibe</span></div>
  <nav className="modes">{(['video','voice','text'] as Mode[]).map(m=><button key={m} disabled={busy} onClick={()=>{setMode(m);stopMedia()}} className={mode===m?'chosen':''}>{m==='video'?<Video/>:m==='voice'?<Headphones/>:<MessageCircle/>}{m[0].toUpperCase()+m.slice(1)}</button>)}</nav>
  <button className="me" title="Edit profile" onClick={()=>{setNameDraft(profile.display_name||'');setAvatarDraft(profile.avatar_url||'');setProfileOpen(true)}}><span className="avatar">{profile.avatar_url?<img src={profile.avatar_url} alt=""/>:initials(profile.display_name||'Student')}</span><b>{profile.display_name||'Profile'}</b></button>
  <button className="icon" title="Sign out" onClick={async()=>{await stop();await supabase?.auth.signOut()}}><LogOut/></button></header>
 <div className="filters"><select aria-label="Gender filter" disabled={busy} value={wantGender} onChange={e=>setWantGender(e.target.value)}><option value="any">Any gender</option><option value="female">Female</option><option value="male">Male</option></select><select aria-label="University filter" disabled={busy} value={wantDomain} onChange={e=>setWantDomain(e.target.value)}><option value="">All universities</option>{unis.map(u=><option key={u.domain} value={u.domain}>{u.university_name} ({u.online} online)</option>)}</select><button onClick={()=>setUnisOpen(true)}>{unis.reduce((n,u)=>n+u.online,0)} online</button></div>
 <section className={'room '+mode}>
  <div className="stage">
   <div className="tile"><video ref={remoteVideo} autoPlay playsInline/>
    {(mode!=='video'||!remoteReady)&&<div className="empty">{searching?<><i className="spinner"/>{status}</>:match?<><span className="avatar big">{initials(match.partner.display_name||'Student')}</span>{mode==='text'?'Say hello in the chat':remoteReady?'You are talking':'Connecting…'}</>:<>Press Start to meet a student</>}</div>}
    <span className="tag">{match?(match.partner.display_name||'Student')+', '+match.partner.university_name:'Other student'}</span>
    {match&&<div className="safety"><button onClick={()=>setReportOpen(true)}><Flag/> Report</button><button onClick={block}><Ban/> Block</button></div>}</div>
   <div className="tile self"><video ref={localVideo} autoPlay muted playsInline/>
    {mode!=='video'&&<div className="empty"><span className="avatar big">{initials(profile.display_name||'Student')}</span></div>}<span className="tag">You</span></div>
  </div>
  <div className="chat"><div className="messages">{!messages.length&&<p>{match?'No messages yet. Say hi!':'Chat opens when you are matched.'}</p>}{messages.map(m=><div key={m.id} className={'bubble '+(m.sender_id===profile.user_id?'mine':'')}>{m.body}</div>)}</div>
   <form className="send" onSubmit={sendMessage}><input aria-label="Message" value={message} disabled={!match} onChange={e=>setMessage(e.target.value)} maxLength={2000} placeholder="Type a message"/><button className="primary" aria-label="Send" disabled={!match||!message.trim()}><ArrowRight/></button></form></div>
 </section>
 <div className="controls">
  <button className="go" disabled={searching} onClick={find}>{match?'Next':searching?'Searching…':'Start'}</button>
  <button className="halt" disabled={!busy} onClick={stop}>Stop</button>
  {mode!=='text'&&<button className="icon" disabled={!busy} aria-label="Microphone" onClick={()=>{toggle('audio',!micOn);setMicOn(!micOn)}}>{micOn?<Mic/>:<MicOff/>}</button>}
  {mode==='video'&&<button className="icon" disabled={!busy} aria-label="Camera" onClick={()=>{toggle('video',!cameraOn);setCameraOn(!cameraOn)}}>{cameraOn?<Video/>:<VideoOff/>}</button>}
 </div>
 {error&&<div className="error">{error}</div>}
 {profileOpen&&<div className="overlay"><form className="report profile-form" onSubmit={saveProfile}><button type="button" className="icon close" onClick={()=>setProfileOpen(false)}><X/></button><p className="eyebrow">YOUR ACCOUNT</p><h2>Edit profile</h2><label>DISPLAY NAME<input value={nameDraft} onChange={e=>setNameDraft(e.target.value)} maxLength={40} minLength={2} required placeholder="Your name"/></label><label>PROFILE IMAGE URL <small>HTTPS IMAGE LINK</small><input value={avatarDraft} onChange={e=>setAvatarDraft(e.target.value)} placeholder="https://example.com/photo.jpg"/></label><button className="primary" disabled={savingProfile}>{savingProfile?'Saving…':<><Save size={17}/> Save profile</>}</button></form></div>}
 {reportOpen&&match&&<div className="overlay"><form className="report" onSubmit={report}><button type="button" className="icon close" onClick={()=>setReportOpen(false)}><X/></button><p className="eyebrow">COMMUNITY SAFETY</p><h2>Report student</h2><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="harassment">Harassment</option><option value="nudity">Nudity</option><option value="spam">Spam</option><option value="underage">Underage user</option><option value="impersonation">Impersonation</option><option value="other">Other</option></select></label><label>Details<textarea value={details} onChange={e=>setDetails(e.target.value)} maxLength={1000}/></label><button className="primary">Submit report <ArrowRight/></button></form></div>}
 {unisOpen&&<div className="overlay" onClick={()=>setUnisOpen(false)}><div className="report unis" onClick={e=>e.stopPropagation()}><button className="icon close" aria-label="Close" onClick={()=>setUnisOpen(false)}><X/></button><h2>Online now</h2><ul>{unis.map(u=><li key={u.domain}><button disabled={busy} onClick={()=>{setWantDomain(u.domain);setUnisOpen(false)}}><span>{u.university_name}</span><b>{u.online}</b></button></li>)}</ul></div></div>}
 {toast&&<div className="toast" role="status">{toast}</div>}</main>
}
