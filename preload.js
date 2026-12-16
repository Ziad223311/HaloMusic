const {contextBridge,ipcRenderer}=require('electron');
const call=n=>(...a)=>ipcRenderer.invoke(n,...a);
contextBridge.exposeInMainWorld('halo',{login:call('login'),logout:call('logout'),state:call('state'),command:call('command'),fullscreen:call('fullscreen'),yt:call('yt'),external:call('external'),room:call('room'),weather:call('weather'),spotify:call('spotify')});
