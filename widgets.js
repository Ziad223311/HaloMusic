// Left widget panel: notes, timer, next up, and embedded web apps
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const W=[{id:'notes',name:'Notes & Tasks'},{id:'next',name:'Next Up'},
  {id:'claude',name:'Claude',url:'https://claude.ai'},{id:'chatgpt',name:'ChatGPT',url:'https://chatgpt.com'},
  {id:'whatsapp',name:'WhatsApp Web',url:'https://web.whatsapp.com'},{id:'gmail',name:'Gmail',url:'https://mail.google.com'}];
const pages={notes:$('p-notes'),next:$('p-next')};
let wi=Math.max(0,W.findIndex(w=>w.id===store.get('widget','notes')));

function showW(i){
  wi=(i+W.length)%W.length;const w=W[wi];store.set('widget',w.id);
  if(w.url&&!pages[w.id]){ // created on first visit, then kept mounted so chats stay alive
    const v=document.createElement('webview');
    v.className='page';v.setAttribute('partition','persist:halo-widgets');v.setAttribute('src',w.url);
    $('wbody').append(v);pages[w.id]=v;
  }
  for(const [id,p] of Object.entries(pages))p.classList.toggle('on',id===w.id);
  $('wname').textContent=w.name;
  $('left').dataset.w=w.id;
  [...$('dots').children].forEach((d,j)=>d.classList.toggle('on',j===wi));
  $('wreload').hidden=$('wpop').hidden=!w.url;
  if(w.id==='next'){renderNext();if(!lists.length)guard(async()=>{await library();renderNext()})()}
}
for(const [j,w] of W.entries()){const d=el('button','',()=>showW(j));d.title=w.name;d.setAttribute('aria-label',w.name);$('dots').append(d)}
$('wprev').onclick=()=>showW(wi-1);$('wnext').onclick=()=>showW(wi+1);
$('wreload').onclick=()=>pages[W[wi].id]?.reload?.();
$('wpop').onclick=()=>halo.external(W[wi].id);

// tasks and note
let tasks=store.get('tasks',[]);
function drawTasks(){
  $('tasks').replaceChildren(...tasks.map((k,i)=>{
    const li=document.createElement('li'),cb=Object.assign(document.createElement('input'),{type:'checkbox',checked:k.d}),sp=el('span',k.t);
    cb.onchange=()=>{k.d=cb.checked;store.set('tasks',tasks);drawTasks()};
    if(k.d)sp.className='done';
    const x=el('button','✕',()=>{tasks.splice(i,1);store.set('tasks',tasks);drawTasks()});x.setAttribute('aria-label','Delete task');
    li.append(cb,sp,x);return li;
  }));
}
$('newtask').onkeydown=e=>{
  const t=$('newtask').value.trim();
  if(e.key==='Enter'&&t){tasks.push({t,d:false});tasks=tasks.slice(-50);store.set('tasks',tasks);$('newtask').value='';drawTasks()}
};
$('note').value=store.get('note','');$('note').oninput=()=>store.set('note',$('note').value.slice(0,2000));
$('noteadd').onclick=()=>{const t=$('note').value.trim().slice(0,120);if(!t)return;tasks.push({t,d:false});store.set('tasks',tasks.slice(-50));$('note').value='';store.set('note','');drawTasks()};

// countdown timer (uses the clock, so it stays accurate)
const T={dur:store.get('dur',1500),left:store.get('dur',1500),end:0,run:false};
const fmt=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
function drawT(){
  if(document.activeElement!==$('tdurin'))$('tdurin').value=fmt(T.dur);
  $('tleft').textContent=fmt(T.left);$('tstart').disabled=T.run;$('tpause').disabled=!T.run;
}
function setDur(text){ // "25" means minutes, "25:30" means mm:ss
  const [m,sc]=String(text).split(':'),sec=Math.min(36000,Math.max(5,(Math.round(+m)||0)*60+(Math.round(+sc)||0)));
  T.dur=T.left=sec;T.run=false;store.set('dur',sec);drawT();
}
function beep(){try{const a=new AudioContext();[0,.3,.6].forEach(d=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=880;g.gain.value=.15;o.connect(g).connect(a.destination);o.start(a.currentTime+d);o.stop(a.currentTime+d+.18)})}catch{}}
$('tstart').onclick=()=>{if(T.left<=0)T.left=T.dur;T.end=Date.now()+T.left*1000;T.run=true;drawT()};
$('tpause').onclick=()=>{T.run=false;drawT()};
$('treset').onclick=()=>{T.run=false;T.left=T.dur;drawT()};
$('tdurin').onchange=()=>setDur($('tdurin').value);$('tdurin').onkeydown=e=>{if(e.key==='Enter')$('tdurin').blur()};$('tdurin').onblur=drawT;
setInterval(()=>{
  if(!T.run)return;
  T.left=Math.max(0,Math.ceil((T.end-Date.now())/1000));
  if(!T.left){T.run=false;beep();say('Timer finished')}
  drawT();
},250);

// next up + playlist tiles
function renderNext(){
  const ups=upcoming().slice(0,5);
  $('upnext').replaceChildren(...(ups.length?ups.map((t,i)=>{
    const r=document.createElement('div'),img=new Image(),b=document.createElement('button');
    r.className='song';img.src=t.art;img.alt='';b.className='t';b.append(el('b',t.name),el('small',t.artist));
    b.onclick=()=>room.id?say('In a room the host controls the order'):source==='youtube'?start(queue,index+1+i):send('next',null,i+1);
    const end=document.createElement('span');end.className='end';if(t.ms)end.append(el('time',mss(t.ms)));
    r.append(img,b,end,addMenu(t,'⋯'));return r;
  }):[el('small','Nothing queued yet')]));
  $('tiles').replaceChildren(...lists.slice(0,6).map(l=>{
    const h=[...l.name].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,5)%110;
    const b=el('button',l.name,()=>openList(l));b.style.background=`linear-gradient(135deg,hsl(${h+8} 75% 52%),hsl(${h+30} 80% 42%))`;return b;
  }));
}
drawTasks();drawT();showW(wi);
