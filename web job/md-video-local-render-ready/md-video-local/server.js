const express=require("express"),crypto=require("crypto"),fs=require("fs"),path=require("path");
try{fs.readFileSync(path.join(__dirname,".env"),"utf8").split(/\r?\n/).forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2]})}catch{}
const PORT=process.env.PORT||3000,HOST=process.env.HOST||"127.0.0.1",SECURE=process.env.COOKIE_SECURE==="1",SITE=process.env.SITE_URL||"http://localhost:"+PORT;
const D=path.join(__dirname,"data"),UP=path.join(D,"uploads");fs.mkdirSync(UP,{recursive:true});
const F=n=>path.join(D,n),rd=(n,d)=>{try{return JSON.parse(fs.readFileSync(F(n),"utf8"))}catch{return d}};
const wr=(n,v)=>{const t=F(n)+".tmp";fs.writeFileSync(t,JSON.stringify(v,null,1));fs.renameSync(t,F(n))};
// Initialize public content on fresh deployments without replacing admin edits.
const seed=path.join(__dirname,"site-seed");
for(const name of ["branding.json","hero-media.json","products.json","content.json"]){
 const source=path.join(seed,name);
 if(fs.existsSync(F(name))||!fs.existsSync(source))continue;
 const value=JSON.parse(fs.readFileSync(source,"utf8"));
 const files=name==="branding.json"?[value.logo,value.intro]:Array.isArray(value)?value.map(item=>item.file):[];
 for(const file of files.filter(Boolean)){
  if(!/^[\w-]+\.(jpg|png|webp|mp4|webm|mov)$/.test(file))throw Error("Invalid seed media name");
  const dest=path.join(UP,file);
  if(!fs.existsSync(dest))fs.copyFileSync(path.join(seed,file),dest);
 }
 wr(name,value);
}
const log=(type,o={})=>fs.appendFileSync(F("audit.log"),JSON.stringify({t:new Date().toISOString(),type,...o})+"\n");
// ---- users (scrypt + salt riêng, vai trò admin/staff)
const hp=(p,s)=>crypto.scryptSync(String(p),s,32);
const mk=(u,p,role,must)=>{const s=crypto.randomBytes(16);return{u,s:s.toString("hex"),h:hp(p,s).toString("hex"),role,must:!!must}};
let users=rd("users.json",null);
if(!users){const p=process.env.ADMIN_PASS||crypto.randomBytes(9).toString("base64url");users=[mk(process.env.ADMIN_USER||"admin",p,"admin",true)];wr("users.json",users);console.log("Tài khoản admin: "+users[0].u+" / "+p+"  (hãy đổi ngay sau khi đăng nhập)")}
const check=(u,p)=>{const x=users.find(v=>v.u===u),h=hp(p,Buffer.from(x?x.s:"00".repeat(16),"hex"));return x&&crypto.timingSafeEqual(h,Buffer.from(x.h,"hex"))?x:null};
// ---- phiên, giới hạn, CSRF
const H=t=>crypto.createHash("sha256").update(String(t)).digest("hex");
class Sessions extends Map{get(t){return super.get(H(t))}set(t,e){super.set(H(t),{...e,seen:Date.now()});this.save();return this}delete(t){const x=super.delete(H(t));if(x)this.save();return x}
save(){wr("sessions.json",[...this])}revoke(u){[...this].forEach(([k,v])=>(!u||v.u===u)&&super.delete(k));this.save()}}
const sessions=new Sessions(),IDLE=2*36e5;rd("sessions.json",[]).forEach(([k,v])=>Map.prototype.set.call(sessions,k,v));
const fails=new Map(),posts=new Map(),tracks=new Map();
const cookie=r=>Object.fromEntries((r.headers.cookie||"").split(";").map(c=>c.trim().split("=")).filter(c=>c[0]));
const sess=r=>{const t=cookie(r).sid,e=sessions.get(t);if(e&&e.exp>Date.now()&&Date.now()-e.seen<IDLE){if(!r.path.startsWith("/api/hub")||r.method!=="GET")e.seen=Date.now();return e}sessions.delete(t);return null};
const hit=(m,k,max,ms)=>{const n=Date.now(),v=(m.get(k)||[]).filter(t=>n-t<ms);v.push(n);m.set(k,v);return v.length>max};
const auth=(...roles)=>(q,s,n)=>{const e=sess(q);if(!e)return s.status(401).json({error:"Chưa đăng nhập"});
if(roles.length&&!roles.includes(e.role))return s.status(403).json({error:"Không đủ quyền"});
if(q.method!=="GET"&&q.get("x-csrf")!==e.csrf)return s.status(403).json({error:"CSRF không hợp lệ"});q.user=e;n()};
// ---- phân quyền nhân viên (admin luôn có toàn quyền)
const PERMS=["orders_edit","orders_delete","export","content","media","branding"];
const permsOf=name=>{const x=users.find(v=>v.u===name);return!x||x.role==="user"?[]:x.role==="admin"?PERMS:Array.isArray(x.perms)?x.perms:["orders_edit"]};
const perm=p=>[auth("admin","staff"),(q,s,n)=>permsOf(q.user.u).includes(p)?n():s.status(403).json({error:"Tài khoản chưa được cấp quyền này"})];
const app=express();app.disable("x-powered-by");app.set("trust proxy",process.env.TRUST_PROXY==="1");app.use(express.json({limit:"60mb"}));
app.use((q,s,n)=>{s.set({"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-src https://www.youtube.com"});
if(SECURE)s.set("Strict-Transport-Security","max-age=31536000");
const o=q.get("origin");if(q.method!=="GET"&&o&&new URL(o).host!==q.get("host"))return s.status(403).json({error:"Origin không hợp lệ"});n()});
// ---- đăng nhập
app.post("/api/login",(q,s)=>{if(hit(fails,q.ip,5,6e5))return s.status(429).json({error:"Sai quá nhiều lần, thử lại sau 10 phút"});
const{username="",password=""}=q.body||{},u=check(String(username),String(password));if(!u){log("login_fail",{ip:q.ip,u:String(username).slice(0,40)});return s.status(401).json({error:"Sai tên đăng nhập hoặc mật khẩu"})}
fails.delete(q.ip);const t=crypto.randomBytes(32).toString("hex"),e={u:u.u,role:u.role,csrf:crypto.randomBytes(16).toString("hex"),exp:Date.now()+8*36e5};sessions.set(t,e);
s.set("Set-Cookie","sid="+t+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800"+(SECURE?"; Secure":""));log("login",{u:u.u,ip:q.ip});s.json({ok:true,csrf:e.csrf,role:u.role,must:u.must})});
app.post("/api/logout",(q,s)=>{sessions.delete(cookie(q).sid);s.set("Set-Cookie","sid=; Max-Age=0; Path=/");s.json({ok:true})});
app.get("/api/me",(q,s)=>{const e=sess(q),x=e&&users.find(v=>v.u===e.u);if(!e||!x)return s.json({admin:false,logged:false});
s.json({perms:permsOf(x.u),logged:true,admin:x.role!=="user",u:x.u,role:x.role,csrf:e.csrf,name:x.name||"",phone:x.phone||"",email:x.email||"",must:!!x.must})});
const regs=new Map();
app.post("/api/register",(q,s)=>{if(hit(regs,q.ip,5,36e5))return s.status(429).json({error:"Đăng ký quá nhiều lần, thử lại sau"});
const b=q.body||{},u=c(b.u,30).trim(),pw=String(b.pw||""),name=c(b.name,100).trim(),phone=c(b.phone,30).trim(),email=c(b.email,120).trim();
if(!/^[\w.-]{3,30}$/.test(u))return s.status(400).json({error:"Tên đăng nhập 3–30 ký tự (chữ, số, . _ -)"});
if(users.some(x=>x.u.toLowerCase()===u.toLowerCase()))return s.status(400).json({error:"Tên đăng nhập đã tồn tại"});
if(pw.length<10||!/\d/.test(pw)||!/[a-zA-Z]/.test(pw))return s.status(400).json({error:"Mật khẩu tối thiểu 10 ký tự, gồm chữ và số"});
if(!name)return s.status(400).json({error:"Vui lòng nhập họ tên"});
if(phone&&(phone.replace(/\D/g,"").length<9||!/^[\d\s+().-]+$/.test(phone)))return s.status(400).json({error:"Số điện thoại không hợp lệ"});
if(email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return s.status(400).json({error:"Email không hợp lệ"});
const x=Object.assign(mk(u,pw,"user",false),{name,phone,email,created:Date.now()});users.push(x);wr("users.json",users);log("register",{u,ip:q.ip});
const t=crypto.randomBytes(32).toString("hex"),e={u,role:"user",csrf:crypto.randomBytes(16).toString("hex"),exp:Date.now()+8*36e5};sessions.set(t,e);
s.set("Set-Cookie","sid="+t+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800"+(SECURE?"; Secure":""));s.json({ok:true,csrf:e.csrf,role:"user"})});
app.get("/api/my-leads",auth(),(q,s)=>s.json(rd("leads.json",[]).filter(l=>l.owner===q.user.u).map(l=>({code:l.code,pkg:l.pkg,service:l.service,status:l.status,createdAt:l.createdAt,history:l.history.map(h=>({t:h.t,a:h.a}))}))));
app.post("/api/password",auth(),(q,s)=>{const{old="",pw=""}=q.body||{},x=users.find(v=>v.u===q.user.u);
if(!check(x.u,String(old)))return s.status(401).json({error:"Mật khẩu cũ sai"});if(String(pw).length<10||!/\d/.test(pw)||!/[a-zA-Z]/.test(pw)||pw===old)return s.status(400).json({error:"Mật khẩu mới tối thiểu 10 ký tự, gồm chữ và số"});
Object.assign(x,mk(x.u,pw,x.role,false));wr("users.json",users);log("password",{u:x.u});sessions.revoke(x.u);s.json({ok:true})});
app.get("/api/users",auth("admin"),(q,s)=>s.json(users.map(({u,role,name,phone,email,created,must})=>({u,role,name,phone,email,created,must:!!must,perms:permsOf(u)}))));
app.patch("/api/users/:u",auth("admin"),(q,s)=>{const x=users.find(v=>v.u===q.params.u),b=q.body||{},bad=m=>s.status(400).json({error:m});if(!x)return s.status(404).json({error:"Không tìm thấy tài khoản"});
const role="role"in b?b.role:x.role;
if(role!==x.role){if(x.role==="user"||!["admin","staff"].includes(role))return bad("Vai trò không hợp lệ");if(x.u===q.user.u)return bad("Không thể tự đổi vai trò của mình");if(x.role==="admin"&&users.filter(v=>v.role==="admin").length<2)return bad("Phải còn ít nhất 1 admin")}
if("perms"in b&&!(Array.isArray(b.perms)&&b.perms.every(p=>PERMS.includes(p))))return bad("Quyền không hợp lệ");
const email="email"in b?String(b.email||"").trim().slice(0,120):x.email,phone="phone"in b?String(b.phone||"").trim().slice(0,30):x.phone;
if(email&&email!==x.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return bad("Email không hợp lệ");
if(phone&&phone!==x.phone&&!/^[\d\s+().-]{9,}$/.test(phone))return bad("Số điện thoại không hợp lệ");
const changed=role!==x.role;if("name"in b)x.name=String(b.name||"").trim().slice(0,100);x.email=email;x.phone=phone;x.role=role;if("perms"in b&&role==="staff")x.perms=[...new Set(b.perms)];
wr("users.json",users);if(changed)sessions.revoke(x.u);log("user_update",{by:q.user.u,u:x.u,role,perms:x.perms});s.json({ok:true})});
app.delete("/api/users/:u",auth("admin"),(q,s)=>{const x=users.find(v=>v.u===q.params.u);if(!x)return s.status(404).json({error:"Không tìm thấy tài khoản"});
if(x.u===q.user.u)return s.status(400).json({error:"Không thể tự xóa tài khoản đang dùng"});if(x.role==="admin"&&users.filter(v=>v.role==="admin").length<2)return s.status(400).json({error:"Phải còn ít nhất 1 admin"});
users=users.filter(v=>v!==x);wr("users.json",users);sessions.revoke(x.u);log("user_delete",{by:q.user.u,u:x.u});s.json({ok:true})});
app.post("/api/users/:u/reset",auth("admin"),(q,s)=>{const x=users.find(v=>v.u===q.params.u),pw=String((q.body||{}).pw||"");if(!x)return s.status(404).json({error:"Không tìm thấy tài khoản"});
if(pw.length<10||!/\d/.test(pw)||!/[a-zA-Z]/.test(pw))return s.status(400).json({error:"Mật khẩu tối thiểu 10 ký tự, gồm chữ và số"});
Object.assign(x,mk(x.u,pw,x.role,x.role!=="user"));wr("users.json",users);sessions.revoke(x.u);log("user_reset",{by:q.user.u,u:x.u});s.json({ok:true})});
app.post("/api/users",auth("admin"),(q,s)=>{const{u="",pw="",role="staff"}=q.body||{};if(!/^[\w.-]{3,30}$/.test(u)||users.some(x=>x.u===u)||pw.length<10||!["admin","staff"].includes(role))return s.status(400).json({error:"Dữ liệu không hợp lệ hoặc tên đã tồn tại"});
users.push(Object.assign(mk(u,pw,role,true),{created:Date.now()}));wr("users.json",users);log("user_add",{by:q.user.u,u,role});s.json({ok:true})});
// ---- nội dung (bảng giá, portfolio, FAQ, chính sách) quản lý từ admin
const DEF={contact:{facebook:"",messenger:"",zalo:"",phone:"",floating:true},promo:"",pricing:[{name:"Basic",price:"Từ 300.000đ",items:["Cắt ghép cơ bản","Nhạc nền","1 lần chỉnh sửa"]},{name:"Standard",price:"Từ 800.000đ",items:["Hiệu ứng, phụ đề","Chỉnh màu","2 lần chỉnh sửa"]},{name:"Premium",price:"Liên hệ",items:["Motion graphics","Kịch bản + dựng","3 lần chỉnh sửa"]}],portfolio:[],faq:[{q:"Bao lâu hoàn thành?",a:"Thường 2–5 ngày tùy độ phức tạp."}],policy:{revision:"Mỗi gói có số lần chỉnh sửa riêng; chỉnh sửa thêm tính phí.",payment:"Đặt cọc 50%, thanh toán phần còn lại khi bàn giao. Hoàn cọc nếu chưa bắt đầu dựng."},coupons:[]};
const cleanLink=(v,base,hosts)=>{v=String(v||"").trim().slice(0,300);if(!v)return"";if(/^https?:\/\//i.test(v)){try{const u=new URL(v);return/^https?:$/.test(u.protocol)?u.href:""}catch{return""}}
 if(hosts.test(v))return"https://"+v.replace(/^\/+/,"");return/^[\w.\-]{2,100}$/.test(v)?base+v:""};
const cleanContact=o=>{o=o&&typeof o==="object"?o:{};const z=String(o.zalo||"").trim().replace(/[\s.\-]/g,"");
 return{facebook:cleanLink(o.facebook,"https://facebook.com/",/^(www\.|m\.)?(facebook|fb)\.com\//i),messenger:cleanLink(o.messenger,"https://m.me/",/^(m\.me|messenger\.com)\//i),
 zalo:/^\+?\d{8,15}$/.test(z)?"https://zalo.me/"+z.replace("+",""):cleanLink(o.zalo,"https://zalo.me/",/^zalo\.me\//i),phone:String(o.phone||"").replace(/[^\d+]/g,"").slice(0,20),floating:o.floating!==false}};
const content=()=>({...DEF,...rd("content.json",{})});
app.get("/api/content",(q,s)=>{const c=content();s.json({...c,coupons:undefined})});
app.put("/api/content",perm("content"),(q,s)=>{const b=q.body||{};if(typeof b!=="object"||JSON.stringify(b).length>2e5)return s.status(400).json({error:"Dữ liệu quá lớn"});
const c={...content()};["contact","promo","pricing","portfolio","faq","policy","coupons"].forEach(k=>{if(k in b)c[k]=k==="contact"?cleanContact(b[k]):b[k]});wr("content.json",c);log("content",{by:q.user.u});s.json({ok:true})});
// ---- sản phẩm / media công khai trên trang chủ
const mediaTypes={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"};
const pk=v=>{const n=Number(v);return v!==null&&v!==""&&v!==undefined&&[0,1,2].includes(n)?n:null};
const parseMedia=d=>{const m=/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/.exec(d||"");if(!m||!mediaTypes[m[1]])return{error:"Định dạng ảnh/video không được hỗ trợ"};const buf=Buffer.from(m[2],"base64"),video=m[1].startsWith("video/");if(!buf.length||buf.length>(video?35:8)*1024*1024)return{error:video?"Video tối đa 35 MB":"Ảnh tối đa 8 MB"};const sig=buf.subarray(0,12);const ok=m[1]==="image/jpeg"?sig[0]===255&&sig[1]===216:m[1]==="image/png"?sig.subarray(0,4).toString("hex")==="89504e47":m[1]==="image/webp"?sig.subarray(8,12).toString()==="WEBP":m[1]==="video/mp4"||m[1]==="video/quicktime"?sig.subarray(4,8).toString()==="ftyp":sig.subarray(0,4).toString()==="\x1aE\xdf\xa3";if(!ok)return{error:"Tệp không đúng định dạng khai báo"};return{buf,video,ext:mediaTypes[m[1]]}};
const nc=(q,s,n)=>{s.set("Cache-Control","no-store");n()};
app.get("/api/products",nc,(q,s)=>s.json(rd("products.json",[])));
app.post("/api/products",perm("media"),(q,s)=>{const b=q.body||{},m=/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/.exec(b.data||"");if(!m||!mediaTypes[m[1]])return s.status(400).json({error:"Định dạng ảnh/video không được hỗ trợ"});const buf=Buffer.from(m[2],"base64"),video=m[1].startsWith("video/");if(!buf.length||buf.length>(video?35:8)*1024*1024)return s.status(400).json({error:video?"Video tối đa 35 MB":"Ảnh tối đa 8 MB"});const sig=buf.subarray(0,12);const valid=m[1]==="image/jpeg"?sig[0]===255&&sig[1]===216:m[1]==="image/png"?sig.subarray(0,4).toString("hex")==="89504e47":m[1]==="image/webp"?sig.subarray(8,12).toString()==="WEBP":m[1]==="video/mp4"||m[1]==="video/quicktime"?sig.subarray(4,8).toString()==="ftyp":sig.subarray(0,4).toString()==="\x1aE\xdf\xa3";if(!valid)return s.status(400).json({error:"Tệp không đúng định dạng khai báo"});const id=Date.now().toString(36)+crypto.randomBytes(4).toString("hex"),file=id+"."+mediaTypes[m[1]];fs.writeFileSync(path.join(UP,file),buf);const a=rd("products.json",[]),item={id,title:c(b.title,120).trim()||"Sản phẩm mới",description:c(b.description,500),pkg:pk(b.pkg),type:video?"video":"image",file,createdAt:Date.now()};a.unshift(item);wr("products.json",a);log("product_add",{by:q.user.u,id});s.json(item)});
app.put("/api/products/:id",perm("media"),(q,s)=>{const a=rd("products.json",[]),x=a.find(v=>v.id===q.params.id);if(!x)return s.status(404).json({error:"Không tìm thấy sản phẩm"});const b=q.body||{};
let nf=null;if(b.data){const r=parseMedia(b.data);if(r.error)return s.status(400).json({error:r.error});nf=x.id+"_"+Date.now().toString(36)+"."+r.ext;fs.writeFileSync(path.join(UP,nf),r.buf);try{fs.unlinkSync(path.join(UP,path.basename(x.file)))}catch{}x.file=nf;x.type=r.video?"video":"image"}
if("title"in b)x.title=c(b.title,120).trim()||x.title;if("description"in b)x.description=c(b.description,500);if("pkg"in b)x.pkg=pk(b.pkg);
wr("products.json",a);log("product_update",{by:q.user.u,id:x.id});s.json(x)});
app.delete("/api/products/:id",perm("media"),(q,s)=>{const a=rd("products.json",[]),item=a.find(x=>x.id===q.params.id);if(!item)return s.status(404).json({error:"Không tìm thấy sản phẩm"});try{fs.unlinkSync(path.join(UP,path.basename(item.file)))}catch{}wr("products.json",a.filter(x=>x.id!==item.id));log("product_delete",{by:q.user.u,id:item.id});s.json({ok:true})});
app.get("/media/:f",(q,s)=>{const f=path.basename(q.params.f);if(!/^[\w-]+\.(jpg|png|webp|mp4|webm|mov)$/.test(f))return s.sendStatus(400);const p=path.join(UP,f);if(!fs.existsSync(p))return s.sendStatus(404);s.set("Cache-Control","public, max-age=86400");s.sendFile(p)});

// ---- media trình chiếu khu vực hero trang chủ
// ---- thương hiệu: logo website + logo intro (chạy vài giây khi vào trang chủ)
const BR_DEF={logo:"",intro:"",introType:"video",introEnabled:true,introOnce:false,introSeconds:3,siteName:"Hoaky STUDIO",v:0},rmUp=f=>{try{if(f)fs.unlinkSync(path.join(UP,path.basename(f)))}catch{}};
const brand=()=>({...BR_DEF,...rd("branding.json",{})});
const brandOut=b=>{const u=f=>"/media/"+encodeURIComponent(f);return{logo:b.logo?u(b.logo):"/assets/logo.webp",intro:b.intro?{type:b.introType==="image"?"image":"video",src:u(b.intro)}:{type:"video",src:"/assets/logo-intro.mp4"},introEnabled:b.introEnabled!==false,introOnce:b.introOnce===true,siteName:String(b.siteName||"").trim()||"Hoaky STUDIO",introSeconds:Math.max(1,Math.min(8,Number(b.introSeconds)||3)),custom:{logo:!!b.logo,intro:!!b.intro},v:b.v||0}};
const checkBrand=(data,kind)=>{const r=parseMedia(data);if(r.error)return r;const mb=r.buf.length/1048576;
 if(kind==="logo"){if(r.video)return{error:"Logo website chỉ nhận ảnh JPG, PNG hoặc WebP"};if(mb>3)return{error:"Logo website tối đa 3 MB"}}
 else{if(r.video&&!["mp4","webm"].includes(r.ext))return{error:"Video intro chỉ nhận MP4 hoặc WebM"};if(mb>(r.video?15:5))return{error:r.video?"Video intro tối đa 15 MB":"Ảnh intro tối đa 5 MB"}}
 return{...r,commit(){const file="brand-"+kind+"-"+Date.now().toString(36)+crypto.randomBytes(2).toString("hex")+"."+r.ext;fs.writeFileSync(path.join(UP,file),r.buf);return{file,type:r.video?"video":"image"}}}};
app.get("/api/branding",nc,(q,s)=>s.json(brandOut(brand())));
app.put("/api/branding",perm("branding"),(q,s)=>{const b=q.body||{},cur=brand(),nx={...cur},old=[];
 let lg=null,it=null;
 if(b.logoData){lg=checkBrand(b.logoData,"logo");if(lg.error)return s.status(400).json({error:lg.error})}
 if(b.introData){it=checkBrand(b.introData,"intro");if(it.error)return s.status(400).json({error:it.error})}
 if("introEnabled"in b){if(typeof b.introEnabled!=="boolean")return s.status(400).json({error:"Giá trị bật/tắt intro không hợp lệ"});nx.introEnabled=b.introEnabled}
 if("introOnce"in b){if(typeof b.introOnce!=="boolean")return s.status(400).json({error:"Giá trị chế độ phát intro không hợp lệ"});nx.introOnce=b.introOnce}
 if("siteName"in b){const n=String(b.siteName||"").replace(/[\u0000-\u001f<>]/g,"").replace(/\s+/g," ").trim().slice(0,60);if(!n)return s.status(400).json({error:"Tên website không được để trống"});nx.siteName=n}
 if("introSeconds"in b){const n=Number(b.introSeconds);if(!(n>=1&&n<=8))return s.status(400).json({error:"Thời gian intro từ 1 đến 8 giây"});nx.introSeconds=Math.round(n*2)/2}
 if(lg){if(cur.logo)old.push(cur.logo);nx.logo=lg.commit().file}else if(b.resetLogo===true){if(cur.logo)old.push(cur.logo);nx.logo=""}
 if(it){if(cur.intro)old.push(cur.intro);const w=it.commit();nx.intro=w.file;nx.introType=w.type}else if(b.resetIntro===true){if(cur.intro)old.push(cur.intro);nx.intro="";nx.introType="video"}
 nx.v=Date.now();wr("branding.json",nx);old.forEach(rmUp);log("branding_update",{by:q.user.u,logo:!!lg||b.resetLogo===true,intro:!!it||b.resetIntro===true});s.json(brandOut(nx))});
app.get("/api/hero-media",nc,(q,s)=>s.json(rd("hero-media.json",[])));
app.post("/api/hero-media",perm("media"),(q,s)=>{const b=q.body||{},m=/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/.exec(b.data||"");if(!m||!mediaTypes[m[1]])return s.status(400).json({error:"Định dạng ảnh/video không được hỗ trợ"});const buf=Buffer.from(m[2],"base64"),video=m[1].startsWith("video/");if(!buf.length||buf.length>(video?35:8)*1024*1024)return s.status(400).json({error:video?"Video tối đa 35 MB":"Ảnh tối đa 8 MB"});const sig=buf.subarray(0,12);const valid=m[1]==="image/jpeg"?sig[0]===255&&sig[1]===216:m[1]==="image/png"?sig.subarray(0,4).toString("hex")==="89504e47":m[1]==="image/webp"?sig.subarray(8,12).toString()==="WEBP":m[1]==="video/mp4"||m[1]==="video/quicktime"?sig.subarray(4,8).toString()==="ftyp":sig.subarray(0,4).toString()==="\x1aE\xdf\xa3";if(!valid)return s.status(400).json({error:"Tệp không đúng định dạng khai báo"});const id=Date.now().toString(36)+crypto.randomBytes(4).toString("hex"),file=id+"."+mediaTypes[m[1]];fs.writeFileSync(path.join(UP,file),buf);const a=rd("hero-media.json",[]),item={id,type:video?"video":"image",file,createdAt:Date.now()};a.unshift(item);wr("hero-media.json",a);log("hero_media_add",{by:q.user.u,id});s.json(item)});
app.delete("/api/hero-media/:id",perm("media"),(q,s)=>{const a=rd("hero-media.json",[]),item=a.find(x=>x.id===q.params.id);if(!item)return s.status(404).json({error:"Không tìm thấy media"});try{fs.unlinkSync(path.join(UP,path.basename(item.file)))}catch{}wr("hero-media.json",a.filter(x=>x.id!==item.id));log("hero_media_delete",{by:q.user.u,id:item.id});s.json({ok:true})});
app.get("/api/coupon/:c",(q,s)=>{const x=(content().coupons||[]).find(v=>String(v.code).toUpperCase()===q.params.c.toUpperCase());s.json(x?{ok:true,label:x.label||""}:{ok:false})});
// ---- yêu cầu khách hàng
const ST=["new","consulting","doing","revising","done"],PF=["TikTok","YouTube","Facebook","Instagram","Khác"],c=(v,n)=>String(v||"").slice(0,n);
const code=()=>{const m=rd("meta.json",{n:0}),y=new Date().getFullYear();m.n++;wr("meta.json",m);return"MD-"+y+"-"+String(m.n).padStart(4,"0")};
app.post("/api/leads",(q,s)=>{if(hit(posts,q.ip,20,36e5))return s.status(429).json({error:"Gửi quá nhiều, thử lại sau"});
const b=q.body||{},r=b.rec||{};if(b.website)return s.json({ok:true});if(b.t&&Date.now()-b.t<2500)return s.status(429).json({error:"Bạn gửi hơi nhanh, vui lòng chờ vài giây rồi bấm Gửi lại."});
const name=c(r.name,100).trim(),phone=c(r.phone,30),email=c(r.email,120).trim();
if(!name)return s.status(400).json({error:"Vui lòng nhập họ tên"});if(phone.replace(/\D/g,"").length<9||!/^[\d\s+().-]+$/.test(phone))return s.status(400).json({error:"Số điện thoại không hợp lệ"});
if(email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return s.status(400).json({error:"Email không hợp lệ"});
const isOrder=r.form==="order",pics=Array.isArray(b.imgs)?b.imgs:[];
if(isOrder&&(pics.length<6||pics.length>12||!pics.every(d=>/^data:(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime));base64,/.test(d||""))))return s.status(400).json({error:"Vui lòng tải lên từ 6 đến 12 tệp ảnh/video (JPG, PNG, WEBP, MP4, WEBM, MOV)"});
const id=Date.now().toString(36)+crypto.randomBytes(3).toString("hex"),files=[];
let tot=0;(Array.isArray(b.imgs)?b.imgs.slice(0,12):[]).forEach((d,i)=>{const m=/^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+\/=]+)$/.exec(d||"");if(!m)return;const buf=Buffer.from(m[2],"base64"),video=m[1].startsWith("video/"),sg=buf.subarray(0,12);
if(!buf.length||buf.length>(video?25:5)*1048576||tot+buf.length>40*1048576)return;
const ok=m[1]==="image/jpeg"?sg[0]===255&&sg[1]===216:m[1]==="image/png"?sg.subarray(0,4).toString("hex")==="89504e47":m[1]==="image/webp"?sg.subarray(8,12).toString()==="WEBP":m[1]==="video/webm"?sg.subarray(0,4).toString("hex")==="1a45dfa3":sg.subarray(4,8).toString()==="ftyp";if(!ok)return;
tot+=buf.length;const f=id+"_"+i+"."+mediaTypes[m[1]];fs.writeFileSync(path.join(UP,f),buf);files.push(f)});
if(isOrder&&files.length!==pics.length){files.forEach(f=>{try{fs.unlinkSync(path.join(UP,f))}catch{}});return s.status(400).json({error:"Có tệp bị lỗi hoặc quá dung lượng (ảnh ≤ 5MB, video ≤ 25MB, tổng ≤ 40MB)"})}
const cp=(content().coupons||[]).some(v=>String(v.code).toUpperCase()===c(r.coupon,30).toUpperCase())?c(r.coupon,30).toUpperCase():"";
const se=sess(q),L={owner:se?se.u:"",id,code:code(),name,phone,email,pkg:c(r.pkg,120),service:c(r.service,120),platform:PF.includes(r.platform)?r.platform:"Khác",scriptName:c(r.scriptName,150).trim(),deadline:c(r.deadline,20),budget:c(r.budget,60),videoLink:/^https?:\/\//.test(r.videoLink||"")?c(r.videoLink,500):"",coupon:cp,note:c(r.note,2000),images:files,status:"new",adminNote:"",createdAt:Date.now(),history:[{t:Date.now(),by:"khách",a:"Tiếp nhận yêu cầu"}]};
const a=rd("leads.json",[]);a.unshift(L);wr("leads.json",a);log("lead_new",{code:L.code});s.json({ok:true,code:L.code})});
app.post("/api/track",(q,s)=>{if(hit(tracks,q.ip,15,6e5))return s.status(429).json({error:"Thử quá nhiều lần"});
const{code="",phone=""}=q.body||{},d=s=>String(s).replace(/\D/g,""),l=rd("leads.json",[]).find(x=>x.code===String(code).trim().toUpperCase()&&d(x.phone)===d(phone));
if(!l)return s.status(404).json({error:"Không tìm thấy yêu cầu (kiểm tra mã và số điện thoại)"});s.json({code:l.code,status:l.status,history:l.history.map(h=>({t:h.t,a:h.a}))})});
const A=auth("admin","staff");
app.get("/api/leads",A,(q,s)=>{const{q:k="",status="",pkg="",from="",to=""}=q.query,kw=String(k).toLowerCase();
s.json(rd("leads.json",[]).map(l=>q.user.role==="admin"?l:{...l,price:undefined,payments:undefined}).filter(l=>(!kw||[l.name,l.phone,l.email,l.code].some(v=>String(v||"").toLowerCase().includes(kw)))&&(!status||l.status===status)&&(!pkg||l.pkg===pkg)&&(!from||l.createdAt>=Date.parse(from))&&(!to||l.createdAt<=Date.parse(to)+864e5)))});
app.get("/api/stats",A,(q,s)=>{const a=rd("leads.json",[]),by=x=>a.filter(l=>l.status===x).length;s.json({total:a.length,new:by("new"),consulting:by("consulting"),doing:by("doing"),revising:by("revising"),done:by("done"),customers:new Set(a.map(l=>l.phone.replace(/\D/g,""))).size})});
app.patch("/api/leads/:id",perm("orders_edit"),(q,s)=>{const a=rd("leads.json",[]),l=a.find(x=>x.id===q.params.id);if(!l)return s.status(404).json({error:"Không thấy"});const b=q.body||{},ch=[];
if(b.status&&b.status!==l.status&&ST.includes(b.status)){ch.push("Trạng thái: "+l.status+" → "+b.status);l.status=b.status;l.doneAt=b.status==="done"?Date.now():0}
if("adminNote"in b&&b.adminNote!==l.adminNote){l.adminNote=c(b.adminNote,2000);ch.push("Sửa ghi chú")}
["name","phone","email","pkg"].forEach(k=>{if(k in b&&b[k]!==l[k]){l[k]=c(b[k],120);ch.push("Sửa "+k)}});
if(ch.length){l.history.push({t:Date.now(),by:q.user.u,a:ch.join("; ")});wr("leads.json",a);log("lead_update",{by:q.user.u,code:l.code,ch})}s.json(q.user.role==="admin"?l:{...l,price:undefined,payments:undefined})});
app.delete("/api/leads/:id",perm("orders_delete"),(q,s)=>{const a=rd("leads.json",[]),l=a.find(x=>x.id===q.params.id);if(!l)return s.status(404).json({error:"Không thấy"});
l.images.forEach(f=>{try{fs.unlinkSync(path.join(UP,path.basename(f)))}catch{}});wr("leads.json",a.filter(x=>x!==l));log("lead_delete",{by:q.user.u,code:l.code});s.json({ok:true})});
// ---- xuất CSV: tiêu đề tiếng Việt, giờ VN, SĐT giữ số 0, tiền là số, mở thẳng bằng Excel/Google Sheets (có BOM, CRLF)
const SVN={new:"Mới tiếp nhận",consulting:"Đang tư vấn",doing:"Đang thực hiện",revising:"Chờ chỉnh sửa",done:"Hoàn thành"},
 dtf=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const vnDT=t=>{const d=new Date(t);if(!t||isNaN(d))return"";const p=Object.fromEntries(dtf.formatToParts(d).map(x=>[x.type,x.value]));return p.day+"/"+p.month+"/"+p.year+" "+p.hour+":"+p.minute},
 vnDay=v=>/^\d{4}-\d\d-\d\d$/.test(String(v||""))?String(v).split("-").reverse().join("/"):String(v||""),
 vnPhone=v=>{let d=String(v||"").replace(/\D/g,"");if(d.startsWith("84")&&d.length>=11)d="0"+d.slice(2);return d.length===10?d.slice(0,4)+" "+d.slice(4,7)+" "+d.slice(7):d},
 vnMoney=v=>{const t=String(v??"").trim();return!t?"":/^[\d.,\s]+$/.test(t)?Number(t.replace(/\D/g,"")):t};
const CSVCOLS=[["Mã phiếu",l=>l.code],["Ngày tạo",l=>vnDT(l.createdAt)],["Khách hàng",l=>l.name],["Số điện thoại",l=>vnPhone(l.phone)],["Email",l=>l.email],
 ["Gói dịch vụ",l=>[l.pkg,l.service].filter(Boolean).join(" – ")],["Nền tảng",l=>l.platform],["Tên kịch bản",l=>l.scriptName],
 ["Giá chốt (VNĐ)",l=>l.price>0?l.price:""],["Đã thanh toán (VNĐ)",l=>(l.payments||[]).length?l.payments.reduce((a,p)=>a+p.amount,0):""],
 ["Còn lại (VNĐ)",l=>l.price>0?l.price-(l.payments||[]).reduce((a,p)=>a+p.amount,0):""],["Trạng thái",l=>SVN[l.status]||l.status],["Tiến độ (%)",l=>l.progress||0],
 ["Nhân viên phụ trách",l=>l.assignee],["Deadline nội bộ",l=>vnDay(l.due)],["Mã giảm giá",l=>l.coupon],["Yêu cầu của khách",l=>l.note],
 ["Số tệp đính kèm",l=>(l.images||[]).length],["Đánh giá (sao)",l=>l.review?l.review.stars:""],["Ghi chú nội bộ",l=>l.adminNote],
 ["Cập nhật gần nhất",l=>vnDT((l.history||[]).slice(-1)[0]?.t||l.createdAt)],["Tài khoản khách",l=>l.owner]];
app.get("/api/export.csv",perm("export"),(q,s)=>{const{q:k="",status="",pkg="",from="",to=""}=q.query,kw=String(k).toLowerCase();
 const cell=v=>{if(typeof v==="number"&&Number.isFinite(v))return String(v);v=String(v??"").replace(/\r\n?/g,"\n");if(/^[=+\-@\t]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};
 const rows=rd("leads.json",[]).filter(l=>(!kw||[l.name,l.phone,l.email,l.code].some(v=>String(v||"").toLowerCase().includes(kw)))&&(!status||l.status===status)&&(!pkg||l.pkg===pkg)&&(!from||l.createdAt>=Date.parse(from))&&(!to||l.createdAt<=Date.parse(to)+864e5));
 log("export",{by:q.user.u,rows:rows.length});
 s.set({"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=\"md-video_phieu-yeu-cau_"+new Date().toISOString().slice(0,10)+".csv\""});
 s.send("\ufeff"+[CSVCOLS.map(c=>cell(c[0])).join(","),...rows.map(l=>CSVCOLS.map(c=>cell(c[1](q.user.role==="admin"?l:{...l,price:undefined,payments:undefined}))).join(","))].join("\r\n")+"\r\n")});
app.get("/api/audit",auth("admin"),(q,s)=>{try{s.json(fs.readFileSync(F("audit.log"),"utf8").trim().split("\n").slice(-200).reverse().map(JSON.parse))}catch{s.json([])}});
app.get("/api/img/:f",A,(q,s)=>{const f=path.basename(q.params.f);if(!/^[\w]+\.(jpg|png|webp|mp4|webm|mov)$/.test(f))return s.sendStatus(400);const p=path.join(UP,f);fs.existsSync(p)?s.sendFile(p):s.sendStatus(404)});
// ---- SEO, sức khỏe, backup
app.get("/robots.txt",(q,s)=>s.type("text").send("User-agent: *\nDisallow: /admin.html\nDisallow: /api/\nSitemap: "+SITE+"/sitemap.xml\n"));
app.get("/sitemap.xml",(q,s)=>s.type("xml").send('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+["/","/order.html"].map(p=>"<url><loc>"+SITE+p+"</loc></url>").join("")+"</urlset>"));
app.get("/healthz",(q,s)=>s.json({ok:true,uptime:process.uptime(),leads:rd("leads.json",[]).length}));
// ---- thống kê & hoạt động công khai cho trang người dùng (không lộ thông tin khách)
const seen=new Map();
app.get("/api/public-stats",(q,s)=>{const v=rd("visits.json",{total:0,days:{}}),day=new Date().toISOString().slice(0,10);
if(q.query.count==="1"&&!(seen.get(q.ip)>Date.now()-18e5)){seen.set(q.ip,Date.now());v.total++;v.days[day]=(v.days[day]||0)+1;const k=Object.keys(v.days).sort().slice(-60);v.days=Object.fromEntries(k.map(x=>[x,v.days[x]]));wr("visits.json",v)}
const p=rd("products.json",[]),l=rd("leads.json",[]);s.json({videos:p.filter(x=>x.type==="video").length,media:p.length,orders:l.length,done:l.filter(x=>x.status==="done").length,visits:v.total,today:v.days[day]||0})});
app.get("/api/activity",nc,(q,s)=>{try{const p=rd("products.json",[]);s.json(fs.readFileSync(F("audit.log"),"utf8").trim().split("\n").slice(-400).map(x=>{try{return JSON.parse(x)}catch{return null}}).filter(Boolean).flatMap(e=>{
if(e.type==="product_add"){const x=p.find(i=>i.id===e.id);return x?[{t:e.t,k:"media",id:x.id,type:x.type,x:(x.type==="video"?"Video mới: ":"Ảnh mới: ")+x.title}]:[]}
if(e.type==="hero_media_add")return[{t:e.t,k:"media",x:"Đã cập nhật ảnh/video trình chiếu trang chủ"}];
if(e.type==="lead_new")return[{t:e.t,k:"order",x:"Có yêu cầu dịch vụ mới"}];
if(e.type==="lead_update"&&(e.ch||[]).some(z=>/→ done/.test(z)))return[{t:e.t,k:"done",x:"Một dự án vừa được bàn giao"}];return[]}).reverse().slice(0,8))}catch{s.json([])}});
require("./features")(app,{auth,rd,wr,log,hit,check,content,ST,getUsers:()=>users,permsOf,setUsers:v=>{users=v},revokeAll:()=>sessions.revoke()});
app.use(express.static(path.join(__dirname,"public")));
app.use((e,q,s,n)=>{log("error",{m:e.message,url:q.url});s.status(500).json({error:"Lỗi hệ thống"})});
const backup=()=>{try{const d=F("backup");fs.mkdirSync(d,{recursive:true});["leads.json","users.json","content.json","tickets.json","meta.json","products.json","branding.json"].forEach(n=>fs.existsSync(F(n))&&fs.copyFileSync(F(n),path.join(d,new Date().toISOString().slice(0,10)+"_"+n)))}catch(e){log("error",{m:"backup "+e.message})}};
backup();setInterval(backup,864e5).unref();
app.listen(PORT,HOST,()=>console.log("Website: "+SITE+"\nQuản lý: "+SITE+"/admin.html"));
