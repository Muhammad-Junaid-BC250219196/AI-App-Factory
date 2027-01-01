const {app,BrowserWindow,Menu,session,net,dialog}=require("electron");
const fs=require("node:fs"),path=require("node:path");
const origin="https://app-builder-two-drab.vercel.app";
const apps=JSON.parse(fs.readFileSync(path.join(__dirname,"apps.json"),"utf8"));
const routes=new Map([["/mobile/index.html","index.html"]]);
for(const [slug] of apps)for(const file of ["index.html","manifest.webmanifest","192.png","512.png"]){
 routes.set("/mobile/"+slug+"/"+file,slug+"/"+file);
}
const valid=url=>{const u=new URL(url);return u.origin===origin && routes.has(u.pathname)};
app.enableSandbox();
app.whenReady().then(()=>{
 const s=session.defaultSession;
 s.setPermissionRequestHandler((web,kind,callback,details)=>callback(kind==="media" && valid(web.getURL()) && details.mediaTypes?.length===1 && details.mediaTypes[0]==="audio"));
 s.protocol.handle("https",request=>{
   const u=new URL(request.url);
   if(valid(request.url)){
     const file=routes.get(u.pathname);
     const body=fs.readFileSync(path.join(__dirname,"mobile",file));
     return new Response(body,{headers:{"Content-Type":file.endsWith(".html")?"text/html;charset=utf-8":file.endsWith(".png")?"image/png":"application/manifest+json"}});
   }
   if(u.origin===origin && request.method==="POST" && ["/api/login","/api/logout","/api/pocket-ai"].includes(u.pathname))
     return net.fetch(request,{bypassCustomProtocolHandlers:true,redirect:"error"});
   return new Response("Not available",{status:403});
 });
 const win=new BrowserWindow({width:1150,height:880,minWidth:380,minHeight:550,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false}});
 win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
 win.webContents.on("will-navigate",(e,url)=>{if(!valid(url))e.preventDefault()});
 const open=(slug="")=>win.loadURL(origin+"/mobile/"+(slug?slug+"/":"")+"index.html").catch(()=>dialog.showErrorBox("Factory","Unable to load the selected application."));
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:"Applications",submenu:[{label:"All apps",accelerator:"Ctrl+Home",click:()=>open()},...apps.map(([slug,title])=>({label:title.replaceAll("&","&&"),click:()=>open(slug)})),{role:"quit"}]},{role:"editMenu"},{label:"View",submenu:[{role:"reload"},{role:"zoomIn"},{role:"zoomOut"},{role:"resetZoom"},{role:"togglefullscreen"}]}]));
 open();
});
app.on("window-all-closed",()=>app.quit());
