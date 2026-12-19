const $=id=>document.getElementById(id);
const cards=new Map();
let s=null,at=0,bgId,timer,dragging=false;

function clock(){
  const d=new Date();
  $('today').textContent=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  $('clock').title=`${$('today').textContent} ${$('weather').textContent}`;
  $('time').textContent=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}).replace(/\s?[AP]M/i,'');
}
function card(t){
  const el=document.createElement('div'),img=new Image(),b=document.createElement('b'),sp=document.createElement('span');
  const cover=document.createElement('div');cover.className='cover';
  el.className='card';img.src=t.art;img.alt='';b.textContent=t.name;sp.textContent=t.artist;
  cover.append(img);el.append(cover,b,sp);$('stage').append(el);return el;
}
function centre(){ // one long-lived centre card, so the YouTube player inside it is never reloaded
  const el=document.createElement('div'),cover=document.createElement('div'),img=new Image();
  el.className='card now';cover.className='cover';img.alt='';cover.append(img,$('video'));
  const b=document.createElement('b'),sp=document.createElement('span'),badge=document.createElement('em'),eq=document.createElement('canvas');eq.width=420;eq.height=44;
  badge.className='badge';eq.className='eq';el.append(cover,b,sp,badge,eq);
  el.parts={img,b,sp,badge};$('stage').append(el);cards.set('now',el);return el;
}
const place=o=>`translate(-50%,-50%) translateX(var(--drag,0px)) translateX(${o*104}%) translateZ(${-Math.abs(o)*120}px) rotateY(${-Math.sign(o)*26}deg) scale(${1-Math.abs(o)*.14})`;
function render(){
  const c=cards.get('now')||centre(),t=s?.track,{img,b,sp,badge}=c.parts;
  c.style.transform=place(0);c.style.zIndex=10;
  if(t){if(img.src!==t.art)img.src=t.art;b.textContent=t.name;sp.textContent=t.artist}
  else if(document.body.dataset.auth==='out'){b.textContent='Not signed in';sp.textContent='Press Sign in, top right'}
  else{b.textContent='Nothing playing';sp.textContent='Pick a song from the drawer'}
  badge.textContent=source==='youtube'?'YouTube Music':'Spotify';
  c.onclick=()=>{if(source==='spotify'&&s)send(s.playing?'pause':'play')};
  const sides=s?[...s.prev.slice(-1).map(x=>[x,-1]),...s.next.slice(0,1).map(x=>[x,1])]:[];
  const keep=new Set(sides.map(([x])=>x.id));
  for(const [id,el] of cards)if(id!=='now'&&!keep.has(id)){el.remove();cards.delete(id)}
  for(const [x,o] of sides){
    let el=cards.get(x.id);
    if(!el){el=card(x);cards.set(x.id,el);el.style.transform=place(o*2);el.offsetWidth}
    el.style.transform=place(o);el.style.zIndex=5;el.style.filter='brightness(.8)';
    el.onclick=()=>send(o>0?'next':'previous');
  }
  $('title').textContent=t?.name||'Nothing playing';
  $('artist').textContent=t?.artist||'';
  if(t)$('thumb').src=t.art;
  if(s&&document.activeElement!==$('volume'))$('volume').value=s.volume;
  if(t&&t.id!==bgId){
    bgId=t.id;
    const im=new Image();im.src=t.art;im.alt='';
    im.onload=()=>{$('bg').append(im);setTimeout(()=>{while($('bg').children.length>1)$('bg').firstChild.remove()},1300)};
  }
}
async function refresh(){
  clearTimeout(timer);
  const r=await backend.state();
  if(r.error?.startsWith('signed-out')){needSignIn(r.error);return}
  document.body.removeAttribute('data-auth');
  $('setup').hidden=true;
  $('toast').textContent=r.error||'';
  if(!r.error){s=r.data;at=Date.now();render()}
  timer=setTimeout(refresh,r.error?10000:4000);
}
async function send(cmd,value,times=1){
  clearTimeout(timer);
  for(let i=0;i<times;i++){
    const r=await backend.command(cmd,value);
    if(r.error){$('toast').textContent=r.error;break}
  }
  timer=setTimeout(refresh,500);
}
setInterval(()=>{
  clock();
  if(!s||dragging)return;
  $('seek').max=s.track.ms;
  $('seek').value=s.pos+(s.playing?Date.now()-at:0);
},500);
$('toggle').onclick=()=>send(s?.playing?'pause':'play');
$('next').onclick=()=>send('next');
$('previous').onclick=()=>send('previous');
$('shuffle').onclick=()=>send('shuffle',!s?.shuffle);
$('seek').oninput=()=>dragging=true;
$('seek').onchange=e=>{dragging=false;if(s){s.pos=+e.target.value;at=Date.now();send('seek',s.pos)}};
$('volume').onchange=e=>send('volume',+e.target.value);
$('full').onclick=()=>halo.fullscreen();
$('signout').onclick=async()=>{await (source==='youtube'?halo.yt('logout'):halo.logout());queue=[];index=-1;player?.stopVideo?.();refresh()};
const DEV={yt:'This copy of Halo has no Google app ID bundled. Add one to config.json (see README), or paste your own client ID and secret (or the downloaded JSON) below.',
  sp:'This copy of Halo has no Spotify app ID bundled. Add one to config.json (see README), or paste your own Client ID below. Redirect URI: http://127.0.0.1:8888/callback'};
const FRIENDLY={yt:'Sign in with your Google account to use your YouTube Music library, playlists and search in Halo.',
  sp:'Connect your Spotify account to control playback and your playlists from Halo. Open Spotify on a device first (controls need Premium).'};
function needSignIn(err=''){ // quiet: no popup, just a clear Sign in button
  document.body.dataset.auth='out';s=null;render();
  $('uname').textContent='Sign in';$('avatar').firstChild.textContent='';
  $('toast').textContent=String(err).includes('expired')?'Session expired. Press Sign in (top right).':'';
  if(typeof profileFor!=='undefined')profileFor=null;
}
const closeSetup=()=>{$('setup').hidden=true};
$('setclose').onclick=closeSetup;$('setup').onclick=e=>{if(e.target===$('setup'))closeSetup()};
$('profile').onclick=()=>{if(document.body.dataset.auth==='out')showSetup()};
$('profile').onkeydown=e=>{if(e.key==='Enter'&&document.body.dataset.auth==='out')showSetup()};
for(const b of document.querySelectorAll('#steps button'))b.onclick=()=>halo.external(b.dataset.l);
async function showSetup(err=''){
  $('setup').hidden=false;
  const why=String(err).split(':')[1],yt=source==='youtube';
  $('setnote').textContent=why==='expired'?'Your session expired. Sign in again to continue.':'';
  const st=(await (yt?halo.yt('status'):halo.spotify('status'))).data||{};
  const web=yt&&!!st.web,has=yt?(web||!!st.hasClient):!!st.bundled,bundled=!!st.bundled||web;
  $('creds').hidden=has;$('steps').hidden=has;$('changecreds').hidden=!yt||!has||bundled;
  $('ytintro').textContent=bundled||has?FRIENDLY.yt:DEV.yt;$('spintro').textContent=bundled?FRIENDLY.sp:DEV.sp;
  $('cid').placeholder=yt?'Client ID, or paste the whole downloaded JSON':'Client ID';
  $('connect').textContent=yt?'Sign in with Google':'Connect Spotify';
}
$('changecreds').onclick=async()=>{await halo.yt('forgetClient');showSetup()};
$('connect').onclick=async()=>{
  const b=$('connect'),label=b.textContent;
  b.disabled=true;b.textContent='Waiting for you…';$('setnote').textContent='Finish signing in in the browser window that opened, then come back here.';
  const r=await (source==='youtube'?halo.yt('login',$('cid').value,$('secret').value):halo.login($('cid').value));
  b.disabled=false;b.textContent=label;
  if(r.error){$('setnote').textContent=r.error;return}
  $('cid').value=$('secret').value='';$('setnote').textContent='';refresh();
};
document.addEventListener('keydown',e=>{
  if(e.target.matches('input,button,textarea,select,webview'))return;
  if(e.code==='Space'){e.preventDefault();$('toggle').click()}
  if(e.code==='ArrowRight')send('next');
  if(e.code==='ArrowLeft')send('previous');
});
clock();render();
// start polling only once every script (lib.js defines `backend`) has run, otherwise the first call can throw and polling never starts
document.addEventListener('DOMContentLoaded',()=>refresh());

{ // drag the carousel: follows the pointer 1:1, flick or pull far enough to change track
  const st=$('stage');let x0=null,t0=0;
  st.onpointerdown=e=>{x0=e.clientX;t0=e.timeStamp};
  st.onpointermove=e=>{
    if(x0===null)return;const dx=e.clientX-x0;
    if(Math.abs(dx)>6&&!st.classList.contains('drag')){st.classList.add('drag');st.setPointerCapture(e.pointerId)}
    if(st.classList.contains('drag'))st.style.setProperty('--drag',dx*.6+'px');
  };
  st.onpointerup=st.onpointercancel=e=>{
    if(x0===null)return;const dx=e.clientX-x0,v=dx/(e.timeStamp-t0||1);x0=null;
    st.classList.remove('drag');st.style.setProperty('--drag','0px');
    if(Math.abs(dx)>80||Math.abs(v)>.6)send(dx<0?'next':'previous');
  };
  let wheel=0;
  st.onwheel=e=>{if(Date.now()-wheel<500)return;wheel=Date.now();send((e.deltaX||e.deltaY)>0?'next':'previous')};
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('panel').classList.remove('open');closeSetup()}});
