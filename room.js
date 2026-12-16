// Music rooms: talks to your Supabase project from here, so keys never reach the page
const {safeStorage,app}=require('electron');
const fs=require('fs'),path=require('path');
const file=()=>path.join(app.getPath('userData'),'room.bin');
let cfg;
const load=()=>{if(cfg===undefined)try{cfg=JSON.parse(safeStorage.decryptString(fs.readFileSync(file())))}catch{cfg=null}return cfg};
const save=()=>{if(safeStorage.isEncryptionAvailable())fs.writeFileSync(file(),safeStorage.encryptString(JSON.stringify(cfg)),{mode:0o600})};
async function auth(body,refresh){
  const r=await fetch(`${cfg.url}/auth/v1/${refresh?'token?grant_type=refresh_token':'signup'}`,{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json();
  if(!r.ok)throw new Error(j.msg||j.error_description||'Room sign-in failed. Is Anonymous sign-in enabled?');
  Object.assign(cfg,{access:j.access_token,refresh:j.refresh_token,expires:Date.now()+(j.expires_in-60)*1000});save();
}
async function rpc(name,args={}){
  if(!load())throw new Error('Set up rooms first.');
  if(Date.now()>cfg.expires)await auth({refresh_token:cfg.refresh},true);
  const r=await fetch(`${cfg.url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:cfg.key,Authorization:'Bearer '+cfg.access,'Content-Type':'application/json'},body:JSON.stringify(args)});
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error(j?.message||'Room error');
  return j;
}
const str=(v,n)=>String(v??'').slice(0,n);
const clean=t=>{
  if(!/^[\w-]{11}$/.test(t?.id))throw new Error('Bad song');
  const art=/^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com)\//.test(t.art)?str(t.art,300):'';
  return {id:t.id,uri:t.id,name:str(t.name,200),artist:str(t.artist,120),art};
};
module.exports={
  status:async()=>({configured:!!load(),username:cfg?.username}),
  async setup(url,key,name){
    url=str(url,100).trim().replace(/\/$/,'');key=str(key,600).trim();
    if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||key.length<20)throw new Error('Check the project URL and anon key.');
    if(!/^[a-z0-9_]{3,20}$/i.test(String(name).trim()))throw new Error('Username: 3-20 letters, numbers or _');
    cfg={url,key};
    try{await auth({});await rpc('set_username',{n:String(name).trim()});cfg.username=String(name).trim().toLowerCase();save()}
    catch(e){cfg=null;throw e}
  },
  friends:()=>rpc('friends_list'),request:n=>rpc('friend_request',{n:str(n,20)}),accept:n=>rpc('friend_accept',{n:str(n,20)}),
  rooms:()=>rpc('rooms_list'),create:n=>rpc('room_create',{n:str(n,40)}),join:r=>rpc('room_join',{r}),leave:r=>rpc('room_leave',{r}),
  state:r=>rpc('room_state',{r}),
  add:(r,list)=>rpc('queue_add',{r,t:(Array.isArray(list)?list:[]).slice(0,50).map(clean)}),
  remove:(r,i)=>rpc('queue_remove',{r,i}),move:(r,i,idx)=>rpc('queue_move',{r,i,idx:Math.trunc(Number(idx))||1}),next:r=>rpc('queue_next',{r})
};
