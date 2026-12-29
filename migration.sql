create table if not exists users(id uuid primary key,email text unique,password text,disabled boolean default false,created timestamptz default now());
create table if not exists plans(name text primary key,builds int check(builds>0),price text);
insert into plans values('Free',30,null) on conflict do nothing;
create table if not exists orgs(id uuid primary key,plan text references plans default 'Free',subscription text unique);
create table if not exists members(org uuid references orgs,uid uuid references users,role text check(role in ('Owner','Administrator','Developer','Designer','Viewer')),primary key(org,uid));
create table if not exists sessions(hash text primary key,uid uuid references users,org uuid references orgs,expires timestamptz);
create table if not exists projects(id uuid primary key,org uuid references orgs,title text,target text,updated timestamptz default now());
create index if not exists org_projects on projects(org,updated);
create table if not exists jobs(id uuid primary key,project uuid references projects,uid uuid references users,prompt text,input text,status text default 'Queued',error text,created timestamptz default now(),started timestamptz,finished timestamptz);
create unique index if not exists busy on jobs(project) where status in ('Queued','Building');
create table if not exists versions(id uuid primary key references jobs,source text,summary text,report text);
create table if not exists usage(id bigserial primary key,job uuid references jobs,model text,tokens jsonb,created timestamptz default now());
create table if not exists tickets(id serial primary key,org uuid references orgs,body text,response text);
create table if not exists audit(id bigserial primary key,uid uuid references users,org uuid references orgs,event text,created timestamptz default now());
alter table jobs add column if not exists use_ai boolean not null default false;
create index if not exists jobs_history on jobs(project,created);
create index if not exists jobs_ready on jobs(created) where status='Queued';
create table if not exists ai_budget(job uuid references jobs,uid uuid references users,attempt integer not null,tokens integer not null check(tokens>=0),created timestamptz default now(),primary key(job,attempt));
create index if not exists ai_user_period on ai_budget(uid,created);
alter table jobs add column if not exists request_key uuid;
create unique index if not exists job_nonce on jobs(uid,request_key) where request_key is not null;
create table if not exists ai_settings(id integer primary key check(id=1),enabled boolean not null,standard text,advanced text,budget integer check(budget>0));
insert into ai_settings(id,enabled) values(1,true) on conflict do nothing;
alter table users add column if not exists recovery_hash text;
alter table projects add column if not exists deleted_at timestamptz;
create index if not exists workspace_members on members(uid,org);
create index if not exists usage_job on usage(job);
create index if not exists session_expiry on sessions(expires);
create table if not exists model_calls(
 job uuid references jobs not null, attempt integer not null, provider text not null,
 model text not null, task text not null, status text not null,
 input_tokens integer, output_tokens integer, total_tokens integer, usd numeric,
 created timestamptz not null default now(), primary key(job,attempt));
create table if not exists project_logs(
 id bigserial primary key,job uuid not null references jobs, stage text not null,
 message text not null, created timestamptz not null default now());
create index if not exists logs_job on project_logs(job,created);
alter table ai_settings add column if not exists repairs int not null default 2 check(repairs between 0 and 3);
alter table ai_settings add column if not exists sandbox_seconds int not null default 240 check(sandbox_seconds between 120 and 600);
alter table ai_settings add column if not exists sandbox_enabled boolean not null default true;
alter table jobs add column if not exists run_checks boolean not null default false;
alter table jobs add column if not exists preview jsonb;
create index if not exists logs_by_stage on project_logs(stage,created);
alter table members add column if not exists role_label text;
alter table members add column if not exists allow_ai boolean not null default true;
alter table members add column if not exists allow_manage boolean not null default true;
alter table orgs add column if not exists display_name text;
create table if not exists invitations(org uuid references orgs, email text not null, digest text unique not null, role text not null check(role in ('Viewer','Developer','Designer')), expires timestamptz not null, primary key(org,email));
create index if not exists audit_org_events on audit(org,created desc);
create index if not exists project_recent on projects(org,updated desc) where deleted_at is null;
