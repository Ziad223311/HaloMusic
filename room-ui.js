let room={id:null,st:null,skew:0},sig='';
const R=(a,...v)=>unwrap(halo.room(a,...v));
const input=(ph,type='text')=>Object.assign(document.createElement('input'),{placeholder:ph,type,autocomplete:'off'});
const paint=(key,nodes)=>{if(key!==sig){sig=key;$('roompane').replaceChildren(...nodes)}};
const act=f=>async()=>{try{await f()}catch(x){say(x.message)}};
const row=(text,...btns)=>{const d=el('div','');d.append(el('span',text),...btns);return d};

async function enter(id){
  room={id,st:null,skew:0};sig='';
  if(source!=='youtube'){$('source').value='youtube';$('source').onchange()}
  await pollRoom();drawRoom();
}
async function leave(){
  const id=room.id;room={id:null,st:null,skew:0};sig='';queue=[];index=-1;player?.stopVideo?.();
  try{await R('leave',id)}catch{}
  drawRoom();
}
async function pollRoom(){
  if(!room.id)return;
  try{
    const st=await R('state',room.id);room.st=st;room.skew=Date.parse(st.now)-Date.now();
    queue=st.queue.map(q=>({...q.track,itemId:q.id}));index=queue.length?0:-1;
    const head=queue[0];
    if(!head){player?.stopVideo?.();return}
    const at=(Date.now()+room.skew-Date.parse(st.started_at))/1000;
    if(player?.getVideoData?.().video_id!==head.id)player.loadVideoById({videoId:head.id,startSeconds:Math.max(0,at)});
    else if(Math.abs(player.getCurrentTime()-at)>4&&player.getPlayerState()===1)player.seekTo(at,true);
  }catch(x){
    if(/Not in this room/.test(x.message)){say('The room was closed.');room={id:null,st:null,skew:0};queue=[];index=-1;player?.stopVideo?.()}else say(x.message);
  }
  if($('panel').dataset.tab==='room')drawRoom();
}
async function roomAdd(list){await R('add',room.id,list);say(`Added ${list.length} to the room`);pollRoom()}

async function drawRoom(){
  if($('panel').dataset.tab!=='room')return;
  try{
    const stat=await R('status');
    if(!stat.configured){
      const u=input('Supabase project URL'),k=input('Anon public key','password'),n=input('Pick a username');
      return paint('setup',[el('p','Rooms use your own free Supabase project. See the README.'),u,k,n,el('button','Connect',act(async()=>{await R('setup',u.value,k.value,n.value);sig='';drawRoom()}))]);
    }
    if(room.id){
      const st=room.st;if(!st)return;
      return paint(JSON.stringify([st.queue.map(q=>q.id),st.members,st.host]),[
        el('h3',st.name),el('small',`Listening: ${st.members.join(', ')}`),
        row('',el('button','Leave',act(leave)),...(st.host?[el('button','Skip ⏭',act(()=>R('next',room.id).then(pollRoom)))]:[])),
        ...st.queue.map((q,i)=>row(`${i?i+'. ':'▶ '}${q.track.name} · ${q.by}`,
          ...(i>0?[el('button','↑',act(()=>R('move',room.id,q.id,i-1).then(pollRoom)))]:[]),
          ...(i>0&&i<st.queue.length-1?[el('button','↓',act(()=>R('move',room.id,q.id,i+1).then(pollRoom)))]:[]),
          ...(st.host||q.mine?[el('button','✕',act(()=>R('remove',room.id,q.id).then(pollRoom)))]:[]))),
        ...(st.queue.length?[]:[el('small','Queue is empty. Search a song and press ♪+')])]);
    }
    const [fr,rooms]=await Promise.all([R('friends'),R('rooms')]);
    const f=input('Friend username'),n=input('New room name');
    paint(JSON.stringify([fr,rooms]),[
      el('h3',`Friends (you are ${stat.username})`),
      row('',f,el('button','Add',act(async()=>{await R('request',f.value);sig='';drawRoom()}))),
      ...fr.map(x=>row(`${x.username} · ${x.status}`,...(x.status==='incoming'?[el('button','Accept',act(async()=>{await R('accept',x.username);sig='';drawRoom()}))]:[]))),
      el('h3','Rooms'),
      ...rooms.map(r=>row(`${r.name} · ${r.host} · ${r.listeners} here`,el('button','Join',act(()=>enter(r.id))))),
      row('',n,el('button','Create',act(async()=>{await enter(await R('create',n.value))})))]);
  }catch(x){say(x.message)}
}
setInterval(pollRoom,2000);
setInterval(()=>{if(!room.id)drawRoom()},5000);
const oldChange=$('source').onchange;
$('source').onchange=()=>{if(room.id&&$('source').value!=='youtube')leave();oldChange()};
