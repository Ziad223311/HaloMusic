// Icons, tabs, drawer content, dock details, weather, profile
const svg=d=>`<svg viewBox="0 0 24 24">${d}</svg>`;
const icon={previous:'<path class="f" d="M5 5h2v14H5zM20 5v14L9 12z"/>',next:'<path class="f" d="M17 5h2v14h-2zM4 5l11 7-11 7z"/>',
  play:'<path class="f" d="M7 4l13 8-13 8z"/>',listen:'<circle class="f" cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z" fill="#1a1d22" stroke="none"/>',alarm:'<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.5M4 6l3-3M20 6l-3-3"/>',plusc:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',pause:'<path class="f" d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
  shuffle:'<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c5 0 7-10 12-10h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  repeat:'<path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/>',
  full:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',power:'<path d="M12 3v9M7 6a8 8 0 1 0 10 0"/>',
  search:'<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  room:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3.5 3.5 0 0 1 0 7M22 20c0-3-2-5-4-5.5"/>',people:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  volume:'<path class="f" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',reload:'<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  pop:'<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>',plus:'<path d="M12 5v14M5 12h14"/>',note:'<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.5"/><circle cx="17" cy="16" r="2.5"/>'};
for(const b of document.querySelectorAll('[data-icon]'))b.insertAdjacentHTML('afterbegin',svg(icon[b.dataset.icon]));
const mmss=ms=>`${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
const mss=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
let tab='queue',disco='songs',rep='off',profileFor=null,lastId,lastPlaying;
const NAV={queue:'queue',playlists:'playlists',discography:'discography'};
const upcoming=()=>source==='youtube'?queue.slice(index+1,index+30):(s?.next||[]);

function showTab(name,keep){
  tab=name;if(!keep)open=null;
  for(const b of $('tabs').children)b.classList.toggle('on',b.dataset.tab===name);
  for(const b of $('mainnav').children)b.classList.toggle('on',b.dataset.go===name);
  if(name!=='discography')for(const b of $('pills').children)b.classList.remove('on');
  $('panel').dataset.tab=name;
  if(name==='queue')songs(s?[s.track,...upcoming()]:[]);
  else if(name==='discography')loadDisco();
  else if(name==='room')drawRoom();
  else if(!keep){$('results').replaceChildren();library().catch(x=>say(x.message))}
}
function loadDisco(){
  for(const b of $('pills').children)b.classList.toggle('on',b.dataset.k===disco);
  const a=(s?.track.artist||'').split(',')[0].trim();
  if(!a){$('results').replaceChildren(el('small','Play a song to see its artist'));return}
  guard(async()=>songs(await lib('discography',a,disco)))();
}
for(const b of $('tabs').children)b.onclick=()=>showTab(b.dataset.tab);
for(const b of $('pills').children)b.onclick=()=>{disco=b.dataset.k;tab==='discography'?loadDisco():showTab('discography')};
for(const b of $('mainnav').children)b.onclick=()=>b.dataset.go==='browse'?$('q').focus():showTab(b.dataset.go);
$('find').onclick=()=>$('q').focus();
$('roombtn').onclick=()=>showTab('room');
$('timerbtn').onclick=()=>{showW(0);$('tdurin').focus()};

// dock
function drawWave(p){
  const c=$('wave'),g=c.getContext('2d'),w=c.width,h=c.height,n=72;
  let x=[...(s?.track.id||'halo')].reduce((a,ch)=>(a*31+ch.charCodeAt(0))>>>0,7);
  g.clearRect(0,0,w,h);
  for(let i=0;i<n;i++){
    x=(x*1664525+1013904223)>>>0;
    const bh=Math.max(3,h*(.3+((x>>>8)&255)/400)*(.6+.4*Math.sin(i/n*Math.PI)));
    g.fillStyle=i/n<p?'#ffe2b8':'#ffffff4d';
    g.fillRect(i*(w/n)+1,(h-bh)/2,w/n-3,bh);
  }
}
const tick=()=>{const m=+$('seek').max||1,v=+$('seek').value||0;$('now').textContent=s?mmss(v):'0:00';$('total').textContent=s?mmss(s.track.ms):'0:00';drawWave(v/m)};
setInterval(tick,250);$('seek').addEventListener('input',tick);
$('repeat').onclick=()=>{rep={off:'all',all:'one',one:'off'}[rep];send('repeat',rep);paintRepeat()};
function paintRepeat(){$('repeat').classList.toggle('on',rep!=='off');$('repeat').title=`Repeat: ${rep}`}
$('power').onclick=()=>document.body.classList.add('standby');
for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,()=>{if(document.body.classList.contains('standby'))document.body.classList.remove('standby')},true);
$('settings').onclick=e=>{e.stopPropagation();$('settingspop').hidden=!$('settingspop').hidden};
document.addEventListener('click',e=>{if(!e.target.closest('#settingspop'))$('settingspop').hidden=true});

// keep drawer and widgets in step with playback
const base=render;
render=function(){
  base();
  const playing=!!s?.playing,id=s?.track.id;
  if(playing!==lastPlaying||!$('toggle').firstElementChild){lastPlaying=playing;$('toggle').innerHTML=svg(icon[playing?'pause':'play'])}
  document.body.classList.toggle('playing',playing);
  $('shuffle').setAttribute('aria-pressed',!!s?.shuffle);
  $('shuffle').classList.toggle('on',!!s?.shuffle);
  if(source==='spotify'&&s?.repeat){rep={off:'off',context:'all',track:'one'}[s.repeat]||'off';paintRepeat()}
  $('output').textContent='Output: '+(s?.output||(source==='youtube'?'This computer':'—'));
  if(s&&profileFor!==source){profileFor=source;lib('profile').then(p=>{$('uname').textContent=p.name;$('avatar').firstChild.textContent=[...p.name][0]||'';if(p.art)$('avatar').querySelector('img').src=p.art},()=>{profileFor=null})}
  if(id!==lastId){
    lastId=id;eqIdle=false;
    if(id&&history[0]?.id!==id){history.unshift(s.track);history.length=Math.min(history.length,30)}
    if(!$('q').value&&tab==='queue')showTab('queue');
    if(typeof wi!=='undefined'&&W[wi].id==='next')renderNext();
  }
};
const history=[];

// weather
async function weather(){
  const city=$('city').value.trim();if(!city)return;
  const r=await halo.weather(city);
  $('weather').textContent=r.data?'· '+r.data:'';if(r.error)say(r.error);
  try{localStorage.setItem('city',city)}catch{}
}
try{$('city').value=localStorage.getItem('city')||''}catch{}
$('city').onchange=weather;weather();setInterval(weather,18e5);
paintRepeat();

// centre-card waveform: decorative, moves while playing
let eqIdle=false;
function drawEq(){
  if(document.hidden)return;
  if(!s?.playing&&eqIdle)return;eqIdle=!s?.playing;
  const c=cards.get('now')?.querySelector('.eq');if(!c)return;
  const g=c.getContext('2d'),w=c.width,h=c.height,n=64,t=Date.now()/1000;
  let x=[...(s?.track.id||'halo')].reduce((a,ch)=>(a*31+ch.charCodeAt(0))>>>0,11);
  g.clearRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.8)';
  for(let i=0;i<n;i++){
    x=(x*1664525+1013904223)>>>0;
    const base=.2+((x>>>8)&255)/330,life=s?.playing?.55+.45*Math.sin(t*4+i*.7):.7;
    const bh=Math.max(2,h*base*life*(.55+.45*Math.sin(i/n*Math.PI)));
    g.fillRect(i*(w/n)+.5,(h-bh)/2,w/n-2.5,bh);
  }
}
setInterval(drawEq,90);
