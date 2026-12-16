// YouTube Music through Google sign-in (OAuth for desktop apps, PKCE, system browser)
const {shell,safeStorage,app}=require('electron');
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const TOKEN='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/youtube openid profile';
const fileTok=()=>path.join(app.getPath('userData'),'youtube.bin'),fileCli=()=>path.join(app.getPath('userData'),'youtube-client.bin');
const readEnc=f=>{try{return JSON.parse(safeStorage.decryptString(fs.readFileSync(f)))}catch{return null}};
const writeEnc=(f,o)=>{try{if(safeStorage.isEncryptionAvailable())fs.writeFileSync(f,safeStorage.encryptString(JSON.stringify(o)),{mode:0o600})}catch{}};
let tok,cli,pending,expired=false,refreshing=null;
const session=()=>tok===undefined?(tok=readEnc(fileTok())):tok;
const saved=()=>cli===undefined?(cli=readEnc(fileCli())):cli;
const bundled=()=>{const c=require('./config')();return c.googleClientId&&c.googleClientSecret?{id:c.googleClientId,secret:c.googleClientSecret}:null};
const client=()=>saved()||bundled();
function signedOut(why){tok=null;expired=why==='expired';fs.rmSync(fileTok(),{force:true});return new Error('signed-out:'+why)}

async function token(params,keep){
  const r=await fetch(TOKEN,{method:'POST',body:new URLSearchParams(params)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){
    if(j.error==='invalid_grant'&&params.grant_type==='refresh_token')throw signedOut('expired');
    throw new Error(j.error_description||j.error||'Google sign-in failed');
  }
  tok={access:j.access_token,refresh:j.refresh_token||keep,expires:Date.now()+(j.expires_in-60)*1000};expired=false;
  writeEnc(fileTok(),tok);
}
async function ensure(){
  if(!session())throw new Error('signed-out:'+(expired?'expired':'none'));
  if(Date.now()<tok.expires)return;
  const c=client();if(!c||!tok.refresh)throw signedOut('expired');
  refreshing??=token({client_id:c.id,client_secret:c.secret,refresh_token:tok.refresh,grant_type:'refresh_token'},tok.refresh).finally(()=>refreshing=null);
  await refreshing;
}
function parseClient(a,b){
  a=String(a||'').trim();b=String(b||'').trim();
  if(a.startsWith('{')){ // the JSON file Google lets you download
    let j;try{j=JSON.parse(a)}catch{throw new Error('That JSON is not valid.')}
    if(j.web&&!j.installed)throw new Error('That is a Web client. Create an OAuth client of type "Desktop app".');
    if(!j.installed?.client_id||!j.installed?.client_secret)throw new Error('client_id and client_secret were not found in that JSON.');
    return {id:j.installed.client_id,secret:j.installed.client_secret};
  }
  if(!a&&!b){const c=client();if(c)return c;throw new Error('Paste your Google client ID and secret first.')}
  if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(a)||b.length<10)throw new Error('The client ID ends in .apps.googleusercontent.com and the client secret is required.');
  return {id:a,secret:b};
}
const page=(title,msg)=>`<!doctype html><meta charset="utf-8"><title>Halo</title><body style="font:18px system-ui;background:#14161b;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>${title}</h1><p style="opacity:.7">${msg}</p></div>`;

async function login(a,b){
  const c=parseClient(a,b);
  pending?.close();
  const verifier=crypto.randomBytes(64).toString('base64url'),state=crypto.randomBytes(16).toString('hex');
  return new Promise((ok,fail)=>{
    let redirect;
    const send=(res,code,html)=>{res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html)};
    const s=pending=http.createServer(async(q,res)=>{
      const u=new URL(q.url,'http://127.0.0.1');
      if(u.searchParams.get('state')!==state){res.writeHead(404);return res.end()}
      try{
        const err=u.searchParams.get('error');
        if(err)throw new Error(err==='access_denied'
          ?'Google said access denied. If your app is in Testing, add this Google account under OAuth consent screen > Test users.':'Google error: '+err);
        await token({client_id:c.id,client_secret:c.secret,code:u.searchParams.get('code')||'',code_verifier:verifier,grant_type:'authorization_code',redirect_uri:redirect});
        if(a||b){cli=c;writeEnc(fileCli(),c)}
        send(res,200,page('Connected','You can close this tab and return to Halo.'));ok(true);
      }catch(e){send(res,400,page('Sign-in failed','Return to Halo for details.'));fail(e)}
      s.close();
    });
    const t=setTimeout(()=>{s.close();fail(new Error('Sign-in timed out. Try again.'))},300000);
    s.on('close',()=>clearTimeout(t));
    s.on('error',()=>fail(new Error('Could not open a local port for the Google redirect.')));
    s.listen(0,'127.0.0.1',()=>{
      redirect='http://127.0.0.1:'+s.address().port;
      shell.openExternal('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
        client_id:c.id,redirect_uri:redirect,response_type:'code',state,scope:SCOPE,access_type:'offline',prompt:'consent select_account',
        code_challenge_method:'S256',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')}));
    });
  });
}
async function logout(){
  const t=tok?.refresh||tok?.access;
  tok=null;expired=false;fs.rmSync(fileTok(),{force:true});
  if(t)fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:t})}).catch(()=>{});
}
async function call(method,url,params,body,retry=true){
  await ensure();
  const r=await fetch(`https://www.googleapis.com/youtube/v3/${url}?${new URLSearchParams(params)}`,{method,headers:{Authorization:'Bearer '+tok.access,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  if(r.status===401&&retry){tok.expires=0;return call(method,url,params,body,false)}
  if(r.status===204)return null;
  const j=await r.json().catch(()=>({}));
  if(!r.ok){
    const text=JSON.stringify(j);
    if(/quota/i.test(text))throw new Error('Daily YouTube limit reached. It resets at midnight Pacific time.');
    if(r.status===401)throw signedOut('expired');
    if(/insufficientPermissions|forbidden/i.test(text))throw new Error('Google did not grant YouTube access. Sign out and sign in again, and approve every permission.');
    throw new Error(j.error?.message||'YouTube error');
  }
  return j;
}
const iso=d=>{const m=/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d||'')||[];return (((+m[1]||0)*24+(+m[2]||0))*60+(+m[3]||0))*60e3+(+m[4]||0)*1e3};
async function details(ids){ // real durations, and drop videos that cannot be embedded
  const m=new Map();
  for(let i=0;i<ids.length;i+=50){
    const j=await call('GET','videos',{part:'contentDetails,status',id:ids.slice(i,i+50).join(','),maxResults:50});
    for(const v of j.items)m.set(v.id,{ms:iso(v.contentDetails?.duration),ok:v.status?.embeddable!==false&&v.status?.privacyStatus!=='private'});
  }
  return m;
}
const thumb=s=>s.thumbnails?.high?.url||s.thumbnails?.medium?.url||s.thumbnails?.default?.url||'';
const song=(s,id,itemId)=>({id,uri:id,itemId,name:s.title,artist:(s.videoOwnerChannelTitle||s.channelTitle||'').replace(/ - Topic$/,''),art:thumb(s)});
async function withDetails(list){const d=await details(list.map(t=>t.id));return list.filter(t=>d.get(t.id)?.ok).map(t=>({...t,ms:d.get(t.id).ms}))}
async function all(url,params){
  const out=[];let pageToken='';
  do{const j=await call('GET',url,{...params,maxResults:50,pageToken});out.push(...j.items);pageToken=j.nextPageToken||''}while(pageToken&&out.length<500);
  return out;
}
const api={
  login,logout,
  forgetClient:()=>{cli=null;fs.rmSync(fileCli(),{force:true})},
  async status(){let signedIn=false;try{await ensure();signedIn=true}catch{}return {hasClient:!!client(),bundled:!!bundled(),signedIn,expired}},
  async profile(){
    await ensure();
    try{
      const r=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tok.access}});
      if(r.ok){const j=await r.json();return {name:j.name||j.email||'You',art:j.picture||''}}
    }catch{}
    const s=(await call('GET','channels',{part:'snippet',mine:true})).items?.[0]?.snippet;
    return {name:s?.title||'You',art:s?.thumbnails?.default?.url||''};
  },
  lists:async()=>[{id:'LL',name:'Liked videos',readOnly:true},...(await all('playlists',{part:'snippet',mine:true})).map(p=>({id:p.id,name:p.snippet.title}))],
  tracks:async id=>withDetails((await all('playlistItems',{part:'snippet',playlistId:id})).filter(i=>i.snippet.videoOwnerChannelTitle).map(i=>song(i.snippet,i.snippet.resourceId.videoId,i.id))),
  search:async q=>withDetails((await call('GET','search',{part:'snippet',type:'video',videoCategoryId:'10',videoEmbeddable:'true',maxResults:25,q:String(q).slice(0,100)})).items.map(i=>song(i.snippet,i.id.videoId))),
  add:(playlistId,t)=>call('POST','playlistItems',{part:'snippet'},{snippet:{playlistId,resourceId:{kind:'youtube#video',videoId:t.id}}}),
  remove:(_l,t)=>call('DELETE','playlistItems',{id:t.itemId}),
  create:title=>call('POST','playlists',{part:'snippet,status'},{snippet:{title:String(title).slice(0,100)},status:{privacyStatus:'private'}}),
  async discography(artist,kind){
    const q=String(artist).slice(0,80);
    if(kind!=='albums')return api.search(kind==='singles'?q+' single':q);
    return (await call('GET','search',{part:'snippet',type:'playlist',maxResults:10,q:q+' album'})).items
      .map(i=>({id:i.id.playlistId,uri:i.id.playlistId,name:i.snippet.title,artist:i.snippet.channelTitle.replace(/ - Topic$/,''),art:thumb(i.snippet),ms:0,isAlbum:true}));
  }
};
module.exports=api;
