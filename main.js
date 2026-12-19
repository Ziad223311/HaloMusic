const {app,BrowserWindow,ipcMain,shell,safeStorage,session}=require('electron');
const SITES={claude:'https://claude.ai',chatgpt:'https://chatgpt.com',whatsapp:'https://web.whatsapp.com',gmail:'https://mail.google.com'};
const PARTITION='persist:halo-widgets';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const yt=require('./yt'),ytweb=require('./ytweb'),roomApi=require('./room');
// Plain Google sign-in by default. If a Google app ID is bundled in config.json, the official API is used instead.
const ytImpl=()=>require('./config')().googleClientId?yt:ytweb.api;
const REDIRECT='http://127.0.0.1:8888/callback';
const SCOPES='user-read-playback-state user-modify-playback-state user-read-recently-played playlist-read-private playlist-read-collaborative playlist-modify-private playlist-modify-public';
const file=()=>path.join(app.getPath('userData'),'session.bin');
let auth=null,win,pending=null;

function load(){try{auth=JSON.parse(safeStorage.decryptString(fs.readFileSync(file())))}catch{auth=null}}
function save(){if(safeStorage.isEncryptionAvailable())fs.writeFileSync(file(),safeStorage.encryptString(JSON.stringify(auth)),{mode:0o600})}
function logout(){auth=null;fs.rmSync(file(),{force:true})}

async function token(params){
  const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams(params)});
  const j=await r.json();
  if(!r.ok){if(j.error==='invalid_grant')logout();throw new Error(j.error_description||'Sign-in failed')}
  auth={clientId:params.client_id,access:j.access_token,refresh:j.refresh_token||auth?.refresh,expires:Date.now()+(j.expires_in-60)*1000};
  save();
}

function login(clientId){
  if(!/^[a-f0-9]{32}$/i.test(clientId))throw new Error('A Client ID is 32 letters and numbers.');
  pending?.close();
  const verifier=crypto.randomBytes(64).toString('base64url');
  const state=crypto.randomBytes(16).toString('hex');
  return new Promise((resolve,reject)=>{
    const server=pending=http.createServer(async(req,res)=>{
      const u=new URL(req.url,REDIRECT);
      if(u.pathname!=='/callback'||u.searchParams.get('state')!==state){res.writeHead(404);return res.end()}
      try{
        const code=u.searchParams.get('code');
        if(!code)throw new Error('Spotify access was not approved.');
        await token({client_id:clientId,grant_type:'authorization_code',code,redirect_uri:REDIRECT,code_verifier:verifier});
        res.end('Connected. You can close this tab.');resolve(true);
      }catch(e){res.end('Sign-in failed. Return to Halo.');reject(e)}
      server.close();
    });
    const timer=setTimeout(()=>{server.close();reject(new Error('Sign-in timed out.'))},180000);
    server.on('close',()=>clearTimeout(timer));
    server.on('error',()=>reject(new Error('Port 8888 is busy. Close what is using it.')));
    server.listen(8888,'127.0.0.1',()=>shell.openExternal('https://accounts.spotify.com/authorize?'+new URLSearchParams({
      client_id:clientId,response_type:'code',redirect_uri:REDIRECT,scope:SCOPES,state,code_challenge_method:'S256',
      code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')})));
  });
}

async function api(method,url,body){
  if(!auth)throw new Error('signed-out');
  if(Date.now()>auth.expires)await token({client_id:auth.clientId,grant_type:'refresh_token',refresh_token:auth.refresh});
  const r=await fetch('https://api.spotify.com/v1/'+(url==='me'||url.startsWith('playlists/')||url.startsWith('search')?url:'me/'+url),{method,headers:{Authorization:'Bearer '+auth.access,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  if(r.status===404)throw new Error('Open Spotify on a device and play a song.');
  if(r.status===403)throw new Error('Spotify refused this. Playback control needs Premium.');
  if(r.status===429)throw new Error('Too many requests. Wait a moment.');
  if(!r.ok)throw new Error('Spotify error '+r.status);
  const text=await r.text();
  try{return JSON.parse(text)}catch{return null}
}

const slim=t=>t&&{id:t.id,uri:t.uri,name:t.name,artist:(t.artists||[]).map(a=>a.name).join(', '),art:t.album?.images?.[0]?.url||'',ms:t.duration_ms};
let cache={id:null,prev:[],next:[]};
async function state(){
  const p=await api('GET','player');
  if(!p?.item)return null;
  if(p.item.id!==cache.id){
    const [q,h]=await Promise.all([api('GET','player/queue'),api('GET','player/recently-played?limit=10')]);
    const seen=new Set([p.item.id]);
    const uniq=(list,n=2)=>list.filter(t=>t&&!seen.has(t.id)&&seen.add(t.id)).slice(0,n);
    const prev=uniq((h?.items||[]).map(i=>slim(i.track))).reverse();
    cache={id:p.item.id,prev,next:uniq((q?.queue||[]).map(slim),8)};
  }
  return {track:slim(p.item),prev:cache.prev,next:cache.next,playing:p.is_playing,pos:p.progress_ms,shuffle:p.shuffle_state,volume:p.device?.volume_percent??50,output:p.device?.name||'',repeat:p.repeat_state};
}

const pid=id=>{if(!/^\w+$/.test(id))throw new Error('Bad playlist');return `playlists/${id}/items`};
const spot={
  status:()=>({bundled:!!require('./config')().spotifyClientId}),
  lists:async()=>(await api('GET','playlists?limit=50')).items.map(p=>({id:p.id,name:p.name})),
  tracks:async id=>(await api('GET',pid(id)+'?limit=50')).items.map(i=>slim(i.item||i.track)).filter(Boolean),
  search:async q=>(await api('GET','search?type=track&limit=10&q='+encodeURIComponent(q))).tracks.items.map(slim),
  add:(id,t)=>api('POST',pid(id),{uris:[t.uri]}),
  remove:(id,t)=>api('DELETE',pid(id),{items:[{uri:t.uri}]}),
  create:name=>api('POST','playlists',{name,public:false}),
  play:list=>api('PUT','player/play',{uris:list.map(t=>t.uri)}),
  profile:async()=>{const p=await api('GET','me');return {name:p.display_name||p.id,art:p.images?.[0]?.url||''}},
  playContext:uri=>{if(!/^spotify:(album|playlist):\w{22}$/.test(String(uri)))throw new Error('Bad item');return api('PUT','player/play',{context_uri:uri})},
  discography:async(artist,kind)=>{
    const q=encodeURIComponent(`artist:"${String(artist).replace(/"/g,'').slice(0,80)}"`);
    if(kind==='songs')return (await api('GET','search?type=track&limit=10&q='+q)).tracks.items.map(slim);
    const want=kind==='albums'?'album':'single';
    return (await api('GET','search?type=album&limit=10&q='+q)).albums.items.filter(a=>a.album_type===want)
      .map(a=>({id:a.id,uri:a.uri,name:a.name,artist:a.artists.map(x=>x.name).join(', '),art:a.images?.[0]?.url||'',ms:0,isAlbum:true}));
  }
};
const pick=(set,name)=>{if(!Object.hasOwn(set,name))throw new Error('Unknown action');return set[name]};
const num=(v,max)=>Math.round(Math.min(max,Math.max(0,Number(v)||0)));
const commands={
  play:()=>api('PUT','player/play'),pause:()=>api('PUT','player/pause'),
  next:()=>api('POST','player/next'),previous:()=>api('POST','player/previous'),
  seek:v=>api('PUT','player/seek?position_ms='+num(v,36e6)),
  volume:v=>api('PUT','player/volume?volume_percent='+num(v,100)),
  shuffle:v=>api('PUT','player/shuffle?state='+!!v),
  repeat:v=>api('PUT','player/repeat?state='+({all:'context',one:'track'}[v]||'off'))
};

function handle(name,fn){ipcMain.handle(name,async(e,...a)=>{
  if(e.senderFrame!==win.webContents.mainFrame)return {error:'blocked'};
  try{return {data:await fn(...a)}}catch(err){return {error:err.message}}
})}

app.whenReady().then(()=>{
  load();
  ytweb.init();
  session.fromPartition(ytweb.PART).setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  handle('login',id=>login(String(id).trim()||require('./config')().spotifyClientId));
  handle('logout',logout);
  handle('state',state);
  handle('external',id=>{
    const LINKS={gapi:'https://console.cloud.google.com/apis/library/youtube.googleapis.com',gconsent:'https://console.cloud.google.com/apis/credentials/consent',gcreds:'https://console.cloud.google.com/apis/credentials',spdash:'https://developer.spotify.com/dashboard'};
    const url=Object.hasOwn(SITES,id)?SITES[id]:Object.hasOwn(LINKS,id)?LINKS[id]:null;
    if(!url)throw new Error('Unknown link');return shell.openExternal(url);
  });
  handle('room',(a,...v)=>pick(roomApi,a)(...v));
  handle('weather',async city=>{
    const get=async u=>(await fetch(u)).json();
    const g=(await get('https://geocoding-api.open-meteo.com/v1/search?count=1&name='+encodeURIComponent(String(city).slice(0,60)))).results?.[0];
    if(!g)throw new Error('City not found.');
    const w=(await get(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code`)).current;
    const c=w.weather_code,sky=c===0?'Clear':c<4?'Cloudy':c<50?'Fog':c<70?'Rain':c<80?'Snow':c<95?'Showers':'Storm';
    return `${Math.round(w.temperature_2m)}° ${sky}`;
  });
  handle('yt',(a,...v)=>pick(ytImpl(),a)(...v));
  handle('spotify',(a,...v)=>pick(spot,a)(...v));
  handle('command',(c,v)=>{if(!Object.hasOwn(commands,c))throw new Error('Unknown command');return commands[c](v)});
  handle('fullscreen',()=>win.setFullScreen(!win.isFullScreen()));
  win=new BrowserWindow({width:1360,height:820,minWidth:1100,minHeight:680,backgroundColor:'#120806',icon:path.join(__dirname,'build','icon.png'),autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,sandbox:true,nodeIntegration:false,webviewTag:true,partition:ytweb.PART,devTools:!app.isPackaged}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  // Embedded web apps: separate persistent session, a normal Chrome identity, no access to Halo's code or tokens
  const plat=process.platform==='win32'?'Windows NT 10.0; Win64; x64':process.platform==='darwin'?'Macintosh; Intel Mac OS X 10_15_7':'X11; Linux x86_64';
  const ua=`Mozilla/5.0 (${plat}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
  const ws=session.fromPartition(PARTITION);
  ws.setUserAgent(ua);
  ws.setPermissionRequestHandler((_w,perm,cb)=>cb(perm==='notifications'||perm==='clipboard-sanitized-write'));
  win.webContents.on('will-attach-webview',(e,prefs,params)=>{
    delete prefs.preload;delete prefs.preloadURL;
    Object.assign(prefs,{nodeIntegration:false,nodeIntegrationInSubFrames:false,contextIsolation:true,sandbox:true,webSecurity:true});
    const ok=Object.values(SITES).some(u=>params.src===u||params.src.startsWith(u+'/'));
    if(params.partition!==PARTITION||!ok)e.preventDefault();
  });
  app.on('web-contents-created',(_e,wc)=>{
    if(wc.getType()!=='webview')return;
    wc.setUserAgent(ua);
    wc.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))shell.openExternal(url);return {action:'deny'}});
    wc.on('will-navigate',(ev,url)=>{if(!/^https:\/\//.test(url))ev.preventDefault()});
  });
  win.webContents.on('will-navigate',e=>e.preventDefault());
  // YouTube's player refuses file:// pages, so serve the UI from this computer only
  const types={'index.html':'text/html','style.css':'text/css','app.js':'text/javascript','lib.js':'text/javascript','polish.js':'text/javascript','room-ui.js':'text/javascript','widgets.js':'text/javascript'};
  const ui=http.createServer((q,res)=>{
    const name=q.url.slice(1)||'index.html';
    if(!Object.hasOwn(types,name)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':types[name],'Referrer-Policy':'strict-origin-when-cross-origin'});
    res.end(fs.readFileSync(path.join(__dirname,name)));
  });
  ui.on('error',()=>ui.listen(0,'127.0.0.1'));
  ui.listen(47831,'127.0.0.1',()=>win.loadURL(`http://127.0.0.1:${ui.address().port}/`));
});
app.on('window-all-closed',()=>app.quit());
