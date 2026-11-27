require('dotenv').config();
const express=require('express'),{Pool}=require('pg'),multer=require('multer'),bcrypt=require('bcryptjs'),
 jwt=require('jsonwebtoken'),nodemailer=require('nodemailer'),crypto=require('crypto'),fs=require('fs');
const pool=new Pool({connectionString:process.env.DATABASE_URL}),SECRET=process.env.JWT_SECRET||'change-me';
fs.mkdirSync('uploads',{recursive:true});
const upload=multer({dest:'uploads/',limits:{fileSize:5e6,files:3}});
const app=express();app.use(express.json());app.use(express.static('public'));
const q=(t,p)=>pool.query(t,p);
const wrap=f=>(req,res)=>f(req,res).catch(e=>{console.error(e);res.status(500).json({error:'Rakkoon sirnaa uumame'})});
const LEVELS=['kutaa_magaalaa','aanaa','magaalaa'],up=l=>LEVELS[Math.min(LEVELS.indexOf(l)+1,2)];
// Routing: yaadni eenyu irratti dhiyaate -> eenyu bira ga'a
const ROUTES={office:['office_head','monitoring'],staff:['team_leader','office_head'],team_leader:['office_head'],office_head:['higher_manager','admin_office']};
const SELF={team_leader:'team_leader',office_head:'office_head'}; // qaamni ofii isaa irratti yaada cufuu hin danda'u

// ---- Beeksisa SMS fi Email ----
const mailer=process.env.SMTP_HOST?nodemailer.createTransport({host:process.env.SMTP_HOST,port:+process.env.SMTP_PORT||587,
 secure:process.env.SMTP_SECURE==='true',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}}):null;
const phone=p=>{p=(p||'').replace(/[\s-]/g,'');return /^0[79]\d{8}$/.test(p)?'+251'+p.slice(1):/^\+\d{10,14}$/.test(p)?p:null};
async function sendSms(to,text){
 if(!process.env.SMS_API_KEY)throw new Error('SMS hin qindaa’in');
 const r=await fetch(process.env.SMS_URL||'https://api.africastalking.com/version1/messaging',{method:'POST',
  headers:{apiKey:process.env.SMS_API_KEY,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({username:process.env.SMS_USERNAME||'sandbox',to,message:text,...(process.env.SMS_SENDER?{from:process.env.SMS_SENDER}:{})})});
 if(!r.ok)throw new Error('SMS '+r.status);
}
async function notify(fid,text){
 const f=(await q('select anonymous,phone,email,tracking_no from feedbacks where id=$1',[fid])).rows[0];
 if(!f||f.anonymous)return; // maqaa dhoksee ergeef beeksisni hin ergamu
 const jobs=[];
 const to=phone(f.phone);if(to)jobs.push(['sms',()=>sendSms(to,text)]);
 if(f.email)jobs.push(['email',()=>{if(!mailer)throw new Error('Email hin qindaa’in');
  return mailer.sendMail({from:process.env.MAIL_FROM||process.env.SMTP_USER,to:f.email,subject:'Yaada Uummataa '+f.tracking_no,text})}]);
 for(const [ch,fn] of jobs){let st='sent',err=null;
  try{await fn()}catch(e){st='failed';err=e.message;console.error(ch,err)}
  await q('insert into feedback_notifications(feedback_id,channel,message,status,error) values($1,$2,$3,$4,$5)',[fid,ch,text,st,err]);}
}
const bg=(fid,t)=>notify(fid,t).catch(console.error); // deebii uummataa hin harkisu
const SITE=()=>process.env.SITE_URL||'';
const audit=(u,a,f)=>q('insert into audit_trail(user_id,action,feedback_id) values($1,$2,$3)',[u,a,f]);

app.get('/api/offices',wrap(async(_,res)=>res.json((await q('select * from offices order by id')).rows)));

app.post('/api/feedback',upload.array('files',3),wrap(async(req,res)=>{
 const b=req.body,anon=b.anonymous==='on'||b.anonymous==='true';
 if(!b.office_id||!b.kind||!b.title||!b.body||!ROUTES[b.target_type]||!LEVELS.includes(b.level))
  return res.status(400).json({error:'Bakka duwwaa hunda guuti'});
 const no='YU-'+crypto.randomBytes(4).toString('hex').toUpperCase();
 const id=(await q(`insert into feedbacks(tracking_no,level,office_id,kind,target_type,title,body,anonymous,contact_name,phone,email,due_at)
  values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now()+interval '7 days') returning id`,
  [no,b.level,b.office_id,b.kind,b.target_type,b.title,b.body,anon,anon?null:b.name,anon?null:b.phone,anon?null:b.email])).rows[0].id;
 for(const role of ROUTES[b.target_type]){
  const lvl=role==='monitoring'?null:role==='higher_manager'?up(b.level):b.level;
  const off=['team_leader','office_head'].includes(role)?b.office_id:null;
  await q('insert into feedback_recipients(feedback_id,role,office_id,level) values($1,$2,$3,$4)',[id,role,off,lvl]);
 }
 for(const f of req.files||[]) await q('insert into feedback_attachments(feedback_id,filename,path) values($1,$2,$3)',[id,f.originalname,f.path]);
 await q('insert into feedback_status_history(feedback_id,status) values($1,$2)',[id,'new']);
 bg(id,`Yaadni kee argameera. Lakkoofsa hordoffii: ${no}. ${SITE()}`);
 res.json({tracking_no:no});
}));

app.get('/api/track/:no',wrap(async(req,res)=>{
 const f=(await q(`select f.id,tracking_no,kind,title,status,due_at,created_at,o.name office from feedbacks f join offices o on o.id=f.office_id where tracking_no=$1`,[req.params.no.toUpperCase()])).rows[0];
 if(!f)return res.status(404).json({error:'Lakkoofsi hin argamne'});
 f.responses=(await q('select body,created_at from feedback_responses where feedback_id=$1 order by id',[f.id])).rows;
 f.rated=!!(await q('select 1 from feedback_ratings where feedback_id=$1',[f.id])).rowCount;
 delete f.id;res.json(f);
}));
app.post('/api/track/:no/rate',wrap(async(req,res)=>{
 const s=+req.body.stars;if(!(s>=1&&s<=5))return res.status(400).json({error:'Urjii 1-5 filadhu'});
 const f=(await q('select id from feedbacks where tracking_no=$1',[req.params.no.toUpperCase()])).rows[0];
 if(!f)return res.status(404).json({error:'Hin argamne'});
 await q('insert into feedback_ratings(feedback_id,stars) values($1,$2) on conflict do nothing',[f.id,s]);res.json({ok:true});
}));
app.get('/api/stats',wrap(async(_,res)=>{
 const kinds=(await q('select kind,count(*)::int n from feedbacks group by kind')).rows;
 const offices=(await q(`select o.name,count(f.id)::int n,round(avg(r.stars),1) rating from offices o left join feedbacks f on f.office_id=o.id
  left join feedback_ratings r on r.feedback_id=f.id group by o.id order by o.id`)).rows;
 res.json({kinds,offices});
}));

// ---- Staff ----
app.post('/api/staff/login',wrap(async(req,res)=>{
 const u=(await q('select * from users where username=$1',[req.body.username])).rows[0];
 if(!u||!bcrypt.compareSync(req.body.password||'',u.password_hash))return res.status(401).json({error:'Maqaa ykn jecha icciitii dogoggora'});
 res.json({token:jwt.sign({id:u.id,role:u.role,office_id:u.office_id,level:u.level,name:u.name},SECRET,{expiresIn:'8h'}),name:u.name,role:u.role});
}));
const auth=(req,res,next)=>{try{req.user=jwt.verify((req.headers.authorization||'').slice(7),SECRET);next()}catch{res.status(401).json({error:'Duraan seeni'})}};
const visible=`exists(select 1 from feedback_recipients r where r.feedback_id=f.id and ($1='sysadmin' or (r.role=$1
 and (r.office_id is null or r.office_id=$2) and (r.level is null or r.level=$3))))`;
const P=u=>[u.role,u.office_id,u.level];

app.get('/api/staff/feedback',auth,wrap(async(req,res)=>{
 res.json((await q(`select f.id,tracking_no,kind,target_type,title,status,due_at,created_at,o.name office from feedbacks f
  join offices o on o.id=f.office_id where ${visible} order by f.id desc limit 200`,P(req.user))).rows);
}));
app.get('/api/staff/feedback/:id',auth,wrap(async(req,res)=>{
 const f=(await q(`select f.*,o.name office from feedbacks f join offices o on o.id=f.office_id where f.id=$4 and ${visible}`,[...P(req.user),req.params.id])).rows[0];
 if(!f)return res.status(404).json({error:'Hin argamne'});
 if(f.anonymous){delete f.contact_name;delete f.phone;delete f.email}
 f.responses=(await q('select body,created_at from feedback_responses where feedback_id=$1 order by id',[f.id])).rows;
 f.files=(await q('select id,filename from feedback_attachments where feedback_id=$1',[f.id])).rows;
 await audit(req.user.id,'view',f.id);res.json(f);
}));
app.post('/api/staff/feedback/:id/respond',auth,wrap(async(req,res)=>{
 const f=(await q('select id,target_type from feedbacks where id=$1',[req.params.id])).rows[0];
 if(!f)return res.status(404).json({error:'Hin argamne'});
 if(SELF[f.target_type]===req.user.role)return res.status(403).json({error:'Yaada ofii kee irratti dhiyaate cufuu hin dandeessu'});
 const st=['in_review','responded','closed'].includes(req.body.status)?req.body.status:'responded';
 if(req.body.body)await q('insert into feedback_responses(feedback_id,user_id,body) values($1,$2,$3)',[f.id,req.user.id,req.body.body]);
 await q('update feedbacks set status=$1 where id=$2',[st,f.id]);
 await q('insert into feedback_status_history(feedback_id,status,user_id) values($1,$2,$3)',[f.id,st,req.user.id]);
 await audit(req.user.id,'respond:'+st,f.id);
 if(req.body.body||st==='closed')bg(f.id,`Yaada keetiif deebii argatteetta. Haala: ${st}. Lakkoofsa hordoffii fayyadamuun ilaali. ${SITE()}`);
 res.json({ok:true});
}));
app.get('/api/staff/file/:id',auth,wrap(async(req,res)=>{
 const a=(await q('select * from feedback_attachments where id=$1',[req.params.id])).rows[0];
 a?res.download(a.path,a.filename):res.sendStatus(404);
}));
app.post('/api/staff/users',auth,wrap(async(req,res)=>{
 if(req.user.role!=='sysadmin')return res.sendStatus(403);
 const b=req.body;
 await q('insert into users(name,username,password_hash,role,office_id,level) values($1,$2,$3,$4,$5,$6)',[b.name,b.username,bcrypt.hashSync(b.password,10),b.role,b.office_id||null,b.level||null]);
 res.json({ok:true});
}));

// Deebii yeroo isaa eeggate hin kennamne -> sadarkaa ol'aanaatti dabarsuu
async function escalate(){
 const r=await q(`select id,level from feedbacks where status in('new','in_review') and due_at<now()
  and not exists(select 1 from feedback_escalations e where e.feedback_id=feedbacks.id)`);
 for(const f of r.rows){
  await q('insert into feedback_recipients(feedback_id,role,office_id,level) values($1,$2,null,$3)',[f.id,'higher_manager',up(f.level)]);
  await q('insert into feedback_escalations(feedback_id,to_level) values($1,$2)',[f.id,up(f.level)]);
  await q("update feedbacks set status='escalated' where id=$1",[f.id]);
  bg(f.id,'Yaadni kee sadarkaa ol-aanaatti darbeera; yeroo keessatti deebii hin arganne.');
 }
}
setInterval(()=>escalate().catch(console.error),36e5);
(async()=>{
 if(!(await q('select 1 from users limit 1')).rowCount){
  await q("insert into users(name,username,password_hash,role) values('System Administrator','admin',$1,'sysadmin')",[bcrypt.hashSync('admin123',10)]);
  console.log('Fayyadamaa jalqabaa: admin / admin123 (battalumatti jijjiiri)');
 }
 app.listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
})();
