// YouTube Music with a plain Google sign-in window. No keys, no Google Cloud project.
// Unofficial: it talks to YouTube Music the same way its website does, using your own signed-in session.
const {BrowserWindow,session}=require('electron');
const crypto=require('crypto');
const PART='persist:halo-ytm',ORIGIN='https://music.youtube.com';
const ses=()=>session.fromPartition(PART);
let expired=false;
function chromeUA(){
  const plat=process.platform==='win32'?'Windows NT 10.0; Win64; x64':process.platform==='darwin'?'Macintosh; Intel Mac OS X 10_15_7':'X11; Linux x86_64';
  return `Mozilla/5.0 (${plat}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
}
const init=()=>ses().setUserAgent(chromeUA());
const ver=()=>{const d=new Date();return `1.${d.getUTCFullYear()}${String(d.getUTCMonth()+1).padStart(2,'0')}${String(d.getUTCDate()).padStart(2,'0')}.01.00`};
const ctx=()=>({client:{clientName:'WEB_REMIX',clientVersion:ver(),hl:'en',gl:'US'},user:{}});
async function sapisid(){
  const c=await ses().cookies.get({url:ORIGIN});
  return (c.find(x=>x.name==='SAPISID')||c.find(x=>x.name==='__Secure-3PAPISID'))?.value||null;
}
async function post(pathname,body,qs=''){
  const sid=await sapisid();
  if(!sid)throw new Error('signed-out:'+(expired?'expired':'none'));
  const ts=Math.floor(Date.now()/1000),hash=crypto.createHash('sha1').update(`${ts} ${sid} ${ORIGIN}`).digest('hex');
  const r=await ses().fetch(`${ORIGIN}/youtubei/v1/${pathname}?prettyPrint=false${qs}`,{method:'POST',credentials:'include',
    headers:{'Content-Type':'application/json',Authorization:`SAPISIDHASH ${ts}_${hash}`,Origin:ORIGIN,Referer:ORIGIN+'/','X-Goog-AuthUser':'0','X-Origin':ORIGIN,'X-Youtube-Client-Name':'67','X-Youtube-Client-Version':ver()},
    body:JSON.stringify({context:ctx(),...body})});
  if(r.status===401||r.status===403){expired=true;throw new Error('signed-out:expired')}
  if(!r.ok)throw new Error('YouTube Music error '+r.status);
  return r.json();
}
// The page layout changes often, so these look for known pieces anywhere in the reply instead of fixed paths.
function* walk(o){if(o&&typeof o==='object'){yield o;for(const k in o)yield* walk(o[k])}}
const findAll=(o,key)=>{const out=[];for(const n of walk(o))if(n&&!Array.isArray(n)&&Object.hasOwn(n,key))out.push(n[key]);return out};
const find=(o,key)=>findAll(o,key)[0];
const TIME=/^\d{1,2}:\d{2}(:\d{2})?$/,KINDS=new Set(['Song','Video','Single','EP','Album','Playlist']);
const secs=t=>t.split(':').reduce((a,v)=>a*60+(+v),0);
const art=(r,fallback='')=>{
  const t=r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  let u=t?.[t.length-1]?.url||fallback;
  if(u.startsWith('//'))u='https:'+u;
  return u.replace(/=w\d+-h\d+.*$/,'=w512-h512');
};
function song(r,fallbackArt){
  const col=i=>(r.flexColumns?.[i]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs||[]).map(x=>x.text).join('');
  const videoId=find(r,'videoId');if(!videoId)return null;
  const segs=col(1).split(' • ').map(x=>x.trim()).filter(Boolean);
  if(segs.length&&KINDS.has(segs[0]))segs.shift();
  let dur=segs.find(x=>TIME.test(x))||r.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text||'';
  return {id:videoId,uri:videoId,itemId:find(r,'playlistSetVideoId'),name:col(0),artist:segs[0]&&!TIME.test(segs[0])?segs[0]:'',art:art(r,fallbackArt),ms:TIME.test(dur)?secs(dur)*1000:0};
}
function songs(j,fallbackArt=''){
  const seen=new Set();
  return findAll(j,'musicResponsiveListItemRenderer').map(r=>song(r,fallbackArt)).filter(t=>t&&t.name&&!seen.has(t.id)&&seen.add(t.id));
}
const SONGS='EgWKAQIIAWoMEA4QChADEAQQCRAF',ALBUMS='EgWKAQIYAWoMEA4QChADEAQQCRAF';
async function search(q,params=SONGS){
  q=String(q).slice(0,100);
  let out=songs(await post('search',{query:q,params}));
  if(!out.length&&params)out=songs(await post('search',{query:q}));
  return out.slice(0,25);
}
const ok=async p=>{const j=await p;if(j?.status&&j.status!=='STATUS_SUCCEEDED')throw new Error('YouTube Music refused that change.');return j};

async function login(){
  const w=BrowserWindow.getAllWindows()[0];
  return new Promise((resolve,reject)=>{
    let done=false;
    const win=new BrowserWindow({width:520,height:740,title:'Sign in with Google',autoHideMenuBar:true,parent:w,
      webPreferences:{partition:PART,sandbox:true,contextIsolation:true,nodeIntegration:false}});
    const check=async()=>{
      if(done||win.isDestroyed())return;
      let host='';try{host=new URL(win.webContents.getURL()).hostname}catch{}
      if(host==='music.youtube.com'&&await sapisid()){done=true;expired=false;win.close();resolve(true)}
    };
    const timer=setInterval(check,1500);
    win.webContents.on('did-navigate',check);win.webContents.on('did-navigate-in-page',check);
    win.webContents.on('will-navigate',(e,url)=>{if(!/^https:\/\//.test(url))e.preventDefault()});
    win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))win.loadURL(url);return {action:'deny'}});
    win.on('closed',()=>{clearInterval(timer);if(!done)reject(new Error('The sign-in window was closed before finishing.'))});
    win.loadURL('https://accounts.google.com/ServiceLogin?service=youtube&hl=en&continue='+encodeURIComponent(ORIGIN+'/'));
  });
}
async function logout(){
  expired=false;
  for(const c of await ses().cookies.get({})){
    if(/(google|youtube)\./.test(c.domain))await ses().cookies.remove(`https://${c.domain.replace(/^\./,'')}${c.path}`,c.name).catch(()=>{});
  }
}
const api={
  login,logout,forgetClient:()=>{},
  async status(){return {web:true,hasClient:true,bundled:true,signedIn:!!await sapisid()&&!expired,expired}},
  async profile(){
    const h=find(await post('account/account_menu',{}),'activeAccountHeaderRenderer');
    let p=h?.accountPhoto?.thumbnails?.[0]?.url||'';if(p.startsWith('//'))p='https:'+p;
    return {name:h?.accountName?.runs?.[0]?.text||'You',art:p};
  },
  async lists(){
    const j=await post('browse',{browseId:'FEmusic_liked_playlists'});
    const mine=findAll(j,'musicTwoRowItemRenderer').map(r=>({id:(r.navigationEndpoint?.browseEndpoint?.browseId||'').replace(/^VL/,''),name:(r.title?.runs||[]).map(x=>x.text).join('')}))
      .filter(l=>l.id&&l.name&&!l.id.startsWith('MPRE')&&!l.id.startsWith('UC'));
    return [{id:'LM',name:'Liked Music',readOnly:true},...mine];
  },
  async tracks(id){
    id=String(id);
    let j=await post('browse',{browseId:id.startsWith('MPRE')?id:'VL'+id});
    const cover=art({thumbnail:find(j,'musicThumbnailRenderer')?{musicThumbnailRenderer:find(j,'musicThumbnailRenderer')}:null});
    let out=songs(j,cover);
    for(let n=0;n<2;n++){ // long playlists continue on more pages
      const tok=find(j,'continuationCommand')?.token;if(!tok||out.length>=300)break;
      j=await post('browse',{},`&ctoken=${encodeURIComponent(tok)}&continuation=${encodeURIComponent(tok)}&type=next`);
      out=out.concat(songs(j,cover));
    }
    return out;
  },
  search:q=>search(q),
  add:(playlistId,t)=>ok(post('browse/edit_playlist',{playlistId,actions:[{action:'ACTION_ADD_VIDEO',addedVideoId:t.id}]})),
  remove:(playlistId,t)=>ok(post('browse/edit_playlist',{playlistId,actions:[{action:'ACTION_REMOVE_VIDEO',removedVideoId:t.id,setVideoId:t.itemId}]})),
  create:title=>post('playlist/create',{title:String(title).slice(0,100),description:'',privacyStatus:'PRIVATE',videoIds:[]}),
  async discography(artist,kind){
    const q=String(artist).slice(0,80);
    if(kind!=='albums')return search(kind==='singles'?q+' single':q);
    const j=await post('search',{query:q,params:ALBUMS});
    return findAll(j,'musicResponsiveListItemRenderer').map(r=>{
      const id=r.navigationEndpoint?.browseEndpoint?.browseId||findAll(r,'browseId').find(b=>/^MPRE/.test(b));
      const col=i=>(r.flexColumns?.[i]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs||[]).map(x=>x.text).join('');
      const segs=col(1).split(' • ');if(KINDS.has(segs[0]))segs.shift();
      return id&&/^MPRE/.test(id)?{id,uri:id,name:col(0),artist:segs[0]||'',art:art(r),ms:0,isAlbum:true}:null;
    }).filter(Boolean).slice(0,10);
  }
};
module.exports={api,PART,init};
