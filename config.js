// Public app IDs, set once by whoever publishes Halo. People who use the app never see them.
// Put them in config.json next to this file (see config.example.json), or in config.json inside Halo's user-data folder.
const {app}=require('electron');
const fs=require('fs'),path=require('path');
const read=p=>{try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch{return {}}};
module.exports=()=>{
  const c={...read(path.join(__dirname,'config.json')),...read(path.join(app.getPath('userData'),'config.json'))};
  const t=k=>String(c[k]||'').trim();
  return {spotifyClientId:t('spotifyClientId'),googleClientId:t('googleClientId'),googleClientSecret:t('googleClientSecret')};
};
