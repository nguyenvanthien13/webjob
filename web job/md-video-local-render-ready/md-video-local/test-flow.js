// Kiểm tra toàn bộ quy trình trên bản sao tạm: node test-flow.js
const fs=require("fs"),os=require("os"),path=require("path"),{spawn}=require("child_process"),assert=require("assert");
const d=fs.mkdtempSync(path.join(os.tmpdir(),"md-"));["server.js","features.js","public"].forEach(f=>fs.cpSync(path.join(__dirname,f),path.join(d,f),{recursive:true}));
const P=3987,pw="Matkhau12345",srv=spawn("node",[path.join(d,"server.js")],{env:{...process.env,PORT:P,ADMIN_USER:"admin",ADMIN_PASS:pw,COOKIE_SECURE:"0",NODE_PATH:path.join(__dirname,"node_modules")},stdio:"ignore"});
const client=()=>{let ck="",cs="";return async(u,b,m,want=200)=>{const r=await fetch("http://127.0.0.1:"+P+u,{method:m||(b?"POST":"GET"),headers:{"content-type":"application/json",cookie:ck,"x-csrf":cs},body:b&&JSON.stringify(b)});const j=await r.json();assert.equal(r.status,want,u+" "+JSON.stringify(j));const c=r.headers.get("set-cookie");if(c)ck=c.split(";")[0];if(j.csrf)cs=j.csrf;return j}};
(async()=>{await new Promise(r=>setTimeout(r,1500));const ad=client(),st=client(),kh=client();
await ad("/api/login",{username:"admin",password:pw});await ad("/api/users",{u:"nhanvien",pw,role:"staff"});await st("/api/login",{username:"nhanvien",password:pw});
await kh("/api/register",{u:"khach",pw,name:"Khách",phone:"0901234567"});const{code}=await kh("/api/leads",{rec:{name:"Khách",phone:"0901234567",service:"Dựng video"}});
const id=(await ad("/api/hub")).orders[0].id,b="/api/hub/orders/"+id;
await st(b,{progress:10},"PUT",403);await ad(b,{assignee:"nhanvien",price:800000,due:"2099-01-01"},"PUT");
await ad(b+"/pay",{amount:400000});await st(b+"/pay",{amount:1},"POST",403);await kh(b+"/msg",{text:"Chào"});
await kh(b+"/review",{stars:5},"POST",400);await st(b,{status:"done"},"PUT");await kh(b+"/review",{stars:5});
const o=(await kh("/api/hub")).orders[0];assert(o.progress===100&&o.review&&!("adminNote"in o));assert(!("price"in(await st("/api/hub")).orders[0]));
await kh("/api/track",{code,phone:"0901234567"});await kh("/api/hub/tickets",{subject:"Hỏi",text:"Nội dung"});
const file=await ad("/api/hub/backup",{pw});await ad("/api/hub/restore",{pw,file});await ad("/api/hub",null,"GET",401);
await ad("/api/login",{username:"admin",password:pw});assert.equal((await ad("/api/hub")).orders[0].code,code);
console.log("✔ Toàn bộ quy trình đạt")})().catch(e=>{console.error("✘",e.message);process.exitCode=1}).finally(()=>{srv.kill();fs.rmSync(d,{recursive:true,force:true})});
