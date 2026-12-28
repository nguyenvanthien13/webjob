// Phân công, tiến độ, deadline, trao đổi, thanh toán, đánh giá, hỗ trợ, sao lưu
module.exports=(app,{auth,rd,wr,log,getUsers,setUsers,check,content,revokeAll,hit,ST,permsOf})=>{
const A=auth("admin"),ANY=auth(),txt=(v,n=1000)=>String(v||"").trim().slice(0,n),tries=new Map();
const err=(s,m,c=400)=>s.status(c).json({error:m});
const role=q=>q.user.role,staff=q=>role(q)!=="user";
const view=(l,q)=>{const o={...l,msgs:l.msgs||[],payments:l.payments||[],history:l.history};
 if(role(q)==="user"){delete o.adminNote;delete o.owner;delete o.assignee;o.history=l.history.map(h=>({t:h.t,a:h.a}))}
 if(role(q)==="staff"){delete o.price;delete o.payments;delete o.budget}return o};
app.get("/api/hub",ANY,(q,s)=>{const me=q.user.u,mine=x=>staff(q)||x.owner===me;
 s.json({me,role:role(q),orders:rd("leads.json",[]).filter(mine).map(l=>view(l,q)),tickets:rd("tickets.json",[]).filter(mine),faq:content().faq,
 staff:role(q)==="admin"?getUsers().filter(u=>u.role!=="user").map(u=>u.u):[]})});
const order=(q,s,fn)=>{const a=rd("leads.json",[]),l=a.find(x=>x.id===q.params.id);
 if(!l||(!staff(q)&&l.owner!==q.user.u))return err(s,"Không tìm thấy đơn",404);
 const note=fn(l);if(!note)return;l.history.push({t:Date.now(),by:q.user.u,a:note});wr("leads.json",a);log("lead_update",{by:q.user.u,code:l.code,ch:[note]});s.json({ok:true})};
app.put("/api/hub/orders/:id",auth("admin","staff"),(q,s)=>order(q,s,l=>{const b=q.body||{},ad=role(q)==="admin",ch=[];
 if(!permsOf(q.user.u).includes("orders_edit"))return void err(s,"Tài khoản chưa được cấp quyền sửa đơn",403);
 if(!ad&&l.assignee!==q.user.u)return void err(s,"Đơn này không được giao cho bạn",403);
 if(ad&&"assignee"in b&&b.assignee!==(l.assignee||"")){if(b.assignee&&!getUsers().some(u=>u.u===b.assignee&&u.role!=="user"))return void err(s,"Nhân viên không tồn tại");l.assignee=b.assignee;ch.push("Phân công nhân viên")}
 if("due"in b&&b.due!==(l.due||"")){if(b.due&&!/^\d{4}-\d\d-\d\d$/.test(b.due))return void err(s,"Ngày không hợp lệ");l.due=b.due;ch.push("Deadline: "+(b.due||"bỏ"))}
 const p=Number(b.progress);if("progress"in b&&p>=0&&p<=100&&p!==(l.progress||0)){l.progress=p;ch.push("Tiến độ "+p+"%")}
 if(ST.includes(b.status)&&b.status!==l.status){ch.push("Trạng thái: "+l.status+" → "+b.status);l.status=b.status;l.doneAt=b.status==="done"?Date.now():0;if(b.status==="done")l.progress=100}
 if(ad&&"price"in b){const v=Number(b.price);if(!(v>=0&&v<1e10))return void err(s,"Giá không hợp lệ");if(v!==(l.price||0)){l.price=v;ch.push("Cập nhật giá")}}
 if(!ch.length)return void s.json({ok:true});return ch.join("; ")}));
app.post("/api/hub/orders/:id/msg",ANY,(q,s)=>order(q,s,l=>{const t=txt(q.body.text);if(!t)return void err(s,"Nội dung trống");
 if((l.msgs||=[]).length>=500)return void err(s,"Đã đạt giới hạn tin nhắn");l.msgs.push({t:Date.now(),by:q.user.u,staff:staff(q),text:t});return"Trao đổi mới"}));
app.post("/api/hub/orders/:id/pay",A,(q,s)=>order(q,s,l=>{const v=Number(q.body.amount);if(!v||Math.abs(v)>=1e10)return void err(s,"Số tiền không hợp lệ");
 (l.payments||=[]).push({t:Date.now(),amount:v,note:txt(q.body.note,200),by:q.user.u});return"Ghi nhận thanh toán "+v.toLocaleString("vi-VN")+"đ"}));
app.post("/api/hub/orders/:id/review",auth("user"),(q,s)=>order(q,s,l=>{const n=Number(q.body.stars);
 if(l.status!=="done"||l.review||![1,2,3,4,5].includes(n))return void err(s,"Chỉ đánh giá một lần cho đơn đã hoàn thành (1–5 sao)");
 l.review={stars:n,text:txt(q.body.text,500),t:Date.now()};return"Khách đánh giá "+n+" sao"}));
app.post("/api/hub/tickets",auth("user"),(q,s)=>{const subject=txt(q.body.subject,120),t=txt(q.body.text);if(!subject||!t)return err(s,"Nhập tiêu đề và nội dung");
 if(hit(tries,"tk"+q.user.u,5,36e5))return err(s,"Gửi quá nhiều, thử lại sau",429);
 const a=rd("tickets.json",[]);a.unshift({id:Date.now().toString(36),owner:q.user.u,subject,closed:false,msgs:[{t:Date.now(),by:q.user.u,text:t}]});wr("tickets.json",a);s.json({ok:true})});
app.post("/api/hub/tickets/:id",ANY,(q,s)=>{const a=rd("tickets.json",[]),k=a.find(x=>x.id===q.params.id);
 if(!k||(!staff(q)&&k.owner!==q.user.u))return err(s,"Không tìm thấy",404);const t=txt(q.body.text);
 if(t&&k.msgs.length<200){k.msgs.push({t:Date.now(),by:q.user.u,staff:staff(q),text:t});k.closed=false}if(q.body.closed)k.closed=true;wr("tickets.json",a);s.json({ok:true})});
const FILES=["leads","users","content","tickets","meta","products","hero-media","branding"];
const snapshot=()=>Object.fromEntries(FILES.map(n=>[n,rd(n+".json",null)]).filter(x=>x[1]!==null));
const confirm=(q,s)=>{if(hit(tries,q.user.u,10,6e5))return void err(s,"Thử quá nhiều lần",429);if(!check(q.user.u,String(q.body.pw||"")))return void err(s,"Sai mật khẩu",401);return true};
app.post("/api/hub/backup",A,(q,s)=>{if(!confirm(q,s))return;log("backup_download",{by:q.user.u});s.json({app:"md-video",at:new Date().toISOString(),data:snapshot()})});
app.post("/api/hub/restore",A,(q,s)=>{if(!confirm(q,s))return;const d=q.body.file?.data;
 if(q.body.file?.app!=="md-video"||!Array.isArray(d?.leads)||!d.leads.every(l=>l&&l.id&&Array.isArray(l.history)&&Array.isArray(l.images))||!Array.isArray(d.users)||!d.users.some(u=>u.role==="admin"&&u.u&&u.s&&/^[0-9a-f]{64}$/.test(u.h)))return err(s,"File sao lưu không hợp lệ");
 wr("pre-restore-"+Date.now()+".json",{app:"md-video",data:snapshot()});FILES.forEach(n=>n in d&&wr(n+".json",d[n]));setUsers(d.users);log("restore",{by:q.user.u});revokeAll();s.json({ok:true})});
};
