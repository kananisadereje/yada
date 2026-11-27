# Sirna Yaada Uummataa
1. `npm install`
2. Database uumi: `createdb yaada`; `.env.example` gara `.env` koppii godhi, DATABASE_URL sirreessi
3. `npm run db` (tablewwan uuma) → `npm start` → http://localhost:3000
4. Staff: http://localhost:3000/staff.html — jalqaba `admin / admin123` (jijjiiri!)
5. Hojjettoota dabaluuf (admin token waliin): `POST /api/staff/users` {name,username,password,role,office_id,level}
   role: team_leader | office_head | higher_manager | admin_office | monitoring | sysadmin
   level: kutaa_magaalaa | aanaa | magaalaa

## SMS fi Email
`.env` keessatti SMTP_* fi SMS_* guuti. Ergamuu fi dhabuun `feedback_notifications` (status: sent/failed) keessatti galmaa'a.
Yaadni maqaa dhoksee dhiyaate beeksisa hin argatu. Qindaa'inni hin guutamne yoo ta'e beeksisni "failed" jedhamee galmaa'a, sirnichi garuu hojjechuu itti fufa.
Production keessatti SMS gateway mootummaa/Ethio Telecom ykn Africa's Talking fayyadami.
