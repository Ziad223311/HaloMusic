// Library panel, source switch and the YouTube player
let source='youtube',repeatMode='off',player,queue=[],index=-1,shown=[],open=null,lists=[];
const unwrap=async p=>{const r=await p;if(r.error){if(String(r.error).startsWith('signed-out')){needSignIn(r.error);throw new Error('Press Sign in (top right) first.')}throw new Error(r.error)}return r.data};
const say=m=>$('toast').textContent=m;
window.onYouTubeIframeAPIReady=()=>{player=new YT.Player('yt',{width:'100%',height:'100%',playerVars:{rel:0,playsinline:1,origin:location.origin},events:{
  onStateChange:e=>{if(e.data===0){if(room.id){if(room.st?.host)R('next',room.id)}else if(repeatMode==='one'){player.seekTo(0);player.playVideo()}else if(repeatMode==='all'&&index>=queue.length-1)start(queue,0);else step(1)}refresh()},onError:e=>{say(e.data===153?'YouTube refused the player (error 153). Restart Halo.':'This song cannot be played here. Skipping.');room.id?room.st?.host&&R('next',room.id):step(1)}}})};
function start(list,i){if(!player?.loadVideoById)return say('Player is still loading.');queue=list.slice();index=i;player.loadVideoById(queue[i].id);refresh()}
function step(d){if(queue[index+d])start(queue,index+d)}
const backend={
  async state(){
    if(source==='spotify')return halo.state();
    const st=await unwrap(halo.yt('status'));if(!st.signedIn)return {error:'signed-out:'+(st.expired?'expired':'none')};
    const t=queue[index];if(!t||!player?.getDuration)return {data:null};
    return {data:{track:{...t,ms:player.getDuration()*1000||1},prev:queue.slice(Math.max(0,index-2),index),next:queue.slice(index+1,index+3),
      playing:player.getPlayerState()===1,pos:player.getCurrentTime()*1000,shuffle:false,volume:player.getVolume(),output:'Halo player',repeat:repeatMode}};
  },
  async command(c,v){
    if(source==='spotify')return halo.command(c,v);
    if(!player?.playVideo)return {};
    if(room.id&&c==='next'){room.st?.host?await R('next',room.id).then(pollRoom):say('Only the host can skip');return {}}
    if(room.id&&(c==='previous'||c==='shuffle'))return {};
    ({play:()=>player.playVideo(),pause:()=>player.pauseVideo(),next:()=>step(1),previous:()=>step(-1),seek:()=>player.seekTo(v/1000,true),volume:()=>player.setVolume(v),repeat:()=>{repeatMode=v},
      shuffle:()=>{const rest=queue.slice(index+1).sort(()=>Math.random()-.5);queue.splice(index+1,rest.length,...rest)}})[c]();
    return {};
  }
};
const lib=(action,...a)=>unwrap(source==='youtube'?halo.yt(action,...a):halo.spotify(action,...a));
const el=(tag,text,onclick)=>{const e=document.createElement(tag);e.textContent=text;if(onclick)e.onclick=()=>Promise.resolve(onclick()).catch(x=>say(x.message));return e};
function addMenu(t,label){
  const pick=document.createElement('select');pick.className='menu';pick.ariaLabel='Add to playlist';
  pick.append(new Option(label,''),...lists.filter(l=>!l.readOnly).map(l=>new Option(l.name,l.id)));
  pick.onchange=()=>lib('add',pick.value,t).then(()=>say('Added'),x=>say(x.message)).finally(()=>pick.value='');
  return pick;
}
function songs(tracks){
  shown=tracks;
  const bar=open&&room.id?[Object.assign(el('button',`Add all ${tracks.length} to the room`,guard(()=>roomAdd(tracks.slice(0,50)))),{className:'bar'})]:[];
  $('results').replaceChildren(...bar,...(tracks.length?tracks:[el('small','Nothing here yet')]).map((t,i)=>{
    if(!t.id)return t;
    const row=document.createElement('div'),img=new Image(),name=document.createElement('button'),acts=document.createElement('span');
    row.className='song'+(s?.track?.id===t.id?' now':'');img.src=t.art;img.alt='';
    name.className='t';name.append(el('b',t.name),el('small',t.artist));
    name.onclick=guard(async()=>{
      if(room.id&&!t.isAlbum)return roomAdd([t]);
      if(t.isAlbum){if(source==='spotify'){await lib('playContext',t.uri);refresh()}else{const l=await lib('tracks',t.id);start(l,0)}return}
      source==='youtube'?start(shown,i):lib('play',shown.slice(i,i+50)).then(refresh);
    });
    acts.className='acts';
    if(!t.isAlbum){
      const pick=addMenu(t,'＋');
      acts.append(pick);
      if(room.id)acts.append(el('button','♪+',guard(()=>roomAdd([t]))));
      if(open&&!open.readOnly)acts.append(el('button','✕',async()=>{await lib('remove',open.id,t);row.remove()}));
    }
    row.append(img,name);
    const end=document.createElement('span');end.className='end';
    if(s?.track?.id===t.id){const q=document.createElement('i');q.className='eqi';q.innerHTML='<s></s><s></s><s></s>';end.append(q)}
    if(t.ms)end.append(el('time',mmss(t.ms)));
    row.append(end,acts);return row;
  }));
}
async function openList(l){open=l;showTab('playlists',true);songs(await lib('tracks',l.id))}
async function library(){
  lists=await lib('lists');
  $('lists').replaceChildren(...lists.map(l=>el('button',l.name,()=>openList(l))));
}
const guard=f=>()=>Promise.resolve(f()).catch(x=>say(x.message));
let typing,found=new Map();
const doSearch=async()=>{
  const v=$('q').value.trim();if(v.length<2)return;
  if(document.body.dataset.auth==='out')return say('Press Sign in (top right) first.');
  if(!found.has(v))found.set(v,await lib('search',v));
  if($('q').value.trim()!==v)return;
  open=null;$('panel').dataset.tab='search';$('tabs').querySelector('.on')?.classList.remove('on');songs(found.get(v));
};
$('q').oninput=()=>{clearTimeout(typing);if($('q').value.trim().length>=(source==='youtube'?3:2))typing=setTimeout(guard(doSearch),source==='youtube'?800:300)};
$('q').onkeydown=e=>{if(e.key==='Enter'){clearTimeout(typing);guard(doSearch)()}};
$('create').onclick=guard(async()=>{const n=$('newname').value.trim();if(!n)return;await lib('create',n);$('newname').value='';await library()});
$('source').onchange=()=>{player?.pauseVideo?.();source=$('source').value;document.body.dataset.source=source;s=null;bgId=null;if(!$('setup').hidden)showSetup();open=null;$('lists').replaceChildren();$('results').replaceChildren();$('panel').classList.remove('open');render();refresh()};
document.body.dataset.source=source;
