create table if not exists offices(id serial primary key,name text not null unique);
insert into offices(name) values
('Waajjira Karooraa fi Maallaqaa'),('Waajjira Bulchiinsaa'),('Waajjira Dhimmoota Gurmaa''insa Uummataa'),
('Waajjira Industirii fi Interpiraayizii'),('Waajjira Lafaa'),('Waajjira Koonistiraakshinii'),('Waajjira Galii'),
('Waajjira Barnootaa'),('Waajjira Fayyaa'),('Waajjira Daldalaa fi Invastimantii'),('Waajjira Daandii fi Geejjibaa'),
('Waajjira Mana Qopheessaa'),('Waajjira Nageenyaa'),('Waajjira Eegumsa Naannoo'),('Waajjira Qonnaa'),('Waajjira Buusaa Gonofaa')
on conflict do nothing;
create table if not exists users(id serial primary key,name text,username text unique not null,password_hash text not null,
 role text not null check(role in('team_leader','office_head','higher_manager','admin_office','monitoring','sysadmin')),
 office_id int references offices(id),level text);
create table if not exists feedback_categories(code text primary key,label text);
insert into feedback_categories values('encouragement','Yaada Jajjabinaa'),('appreciation','Galata'),('complaint','Komii'),('improvement','Yaada Fooyya''iinsaa') on conflict do nothing;
create table if not exists feedbacks(id serial primary key,tracking_no text unique not null,level text not null,
 office_id int not null references offices(id),kind text not null references feedback_categories(code),
 target_type text not null,title text not null,body text not null,anonymous boolean default false,
 contact_name text,phone text,email text,status text default 'new',due_at timestamptz,created_at timestamptz default now());
create table if not exists feedback_targets(feedback_id int references feedbacks(id),target_type text,target_name text);
create table if not exists feedback_recipients(id serial primary key,feedback_id int references feedbacks(id),role text,office_id int,level text);
create table if not exists feedback_responses(id serial primary key,feedback_id int references feedbacks(id),user_id int references users(id),body text,created_at timestamptz default now());
create table if not exists feedback_attachments(id serial primary key,feedback_id int references feedbacks(id),filename text,path text);
create table if not exists feedback_status_history(id serial primary key,feedback_id int references feedbacks(id),status text,user_id int,created_at timestamptz default now());
create table if not exists feedback_escalations(id serial primary key,feedback_id int references feedbacks(id),to_level text,created_at timestamptz default now());
create table if not exists feedback_ratings(feedback_id int primary key references feedbacks(id),stars int check(stars between 1 and 5),created_at timestamptz default now());
create table if not exists feedback_notifications(id serial primary key,feedback_id int references feedbacks(id),channel text,message text,created_at timestamptz default now());
create table if not exists audit_trail(id serial primary key,user_id int,action text,feedback_id int,created_at timestamptz default now());
alter table feedback_notifications add column if not exists status text;
alter table feedback_notifications add column if not exists error text;
