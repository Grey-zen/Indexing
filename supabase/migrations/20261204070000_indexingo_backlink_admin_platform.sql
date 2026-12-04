-- Indexingo backlink directory, admin access and platform operations.
-- This migration is additive: existing users, SEO audits, monitors and settings are preserved.

create table if not exists public.admin_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('owner','admin','moderator','support')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table if not exists public.backlink_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_url text not null check (char_length(source_url) between 8 and 2048),
  target_url text not null check (char_length(target_url) between 8 and 2048),
  anchor_text text not null default '' check (char_length(anchor_text) <= 300),
  category text not null default 'general' check (char_length(category) between 1 and 80),
  description text not null default '' check (char_length(description) <= 1500),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
  publication_status text not null default 'unpublished' check (publication_status in ('published','unpublished')),
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint backlink_source_http_url check (source_url ~* '^https?://'),
  constraint backlink_target_http_url check (target_url ~* '^https?://')
);

create table if not exists public.platform_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  entity_type text not null check (char_length(entity_type) between 1 and 80),
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  message text not null check (char_length(message) between 1 and 1000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null default 'unconfigured',
  provider_customer_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_subscription_id text unique,
  plan_code text not null default 'free',
  status text not null default 'inactive' check (status in ('trialing','active','past_due','canceled','incomplete','inactive')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists backlink_submissions_user_created_idx on public.backlink_submissions(user_id,submitted_at desc);
create index if not exists backlink_submissions_public_idx on public.backlink_submissions(submitted_at desc) where moderation_status='approved' and publication_status='published' and deleted_at is null;
create index if not exists backlink_submissions_queue_idx on public.backlink_submissions(moderation_status,submitted_at desc) where deleted_at is null;
create index if not exists platform_audit_logs_created_idx on public.platform_audit_logs(created_at desc);
create index if not exists platform_audit_logs_entity_idx on public.platform_audit_logs(entity_type,entity_id,created_at desc);
create index if not exists user_notifications_user_created_idx on public.user_notifications(user_id,created_at desc);
create index if not exists billing_subscriptions_user_idx on public.billing_subscriptions(user_id,created_at desc);

create or replace function public.is_indexingo_admin()
returns boolean language sql stable security definer set search_path=pg_catalog,public
as $$ select exists(select 1 from public.admin_memberships m where m.user_id=(select auth.uid()) and m.is_active=true); $$;
revoke all on function public.is_indexingo_admin() from public,anon;
grant execute on function public.is_indexingo_admin() to authenticated;

alter table public.admin_memberships enable row level security;
alter table public.backlink_submissions enable row level security;
alter table public.platform_audit_logs enable row level security;
alter table public.user_notifications enable row level security;
alter table public.billing_customers enable row level security;
alter table public.billing_subscriptions enable row level security;

drop policy if exists "Admins can view admin memberships" on public.admin_memberships;
create policy "Admins can view admin memberships" on public.admin_memberships for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Users can view their backlink submissions" on public.backlink_submissions;
create policy "Users can view their backlink submissions" on public.backlink_submissions for select to authenticated using(auth.uid()=user_id);
drop policy if exists "Users can submit backlink listings" on public.backlink_submissions;
create policy "Users can submit backlink listings" on public.backlink_submissions for insert to authenticated with check(auth.uid()=user_id and moderation_status='pending' and publication_status='unpublished' and deleted_at is null and reviewed_by is null);
drop policy if exists "Admins can manage backlink submissions" on public.backlink_submissions;
create policy "Admins can manage backlink submissions" on public.backlink_submissions for all to authenticated using(public.is_indexingo_admin()) with check(public.is_indexingo_admin());
drop policy if exists "Public can view published backlink listings" on public.backlink_submissions;
create policy "Public can view published backlink listings" on public.backlink_submissions for select to anon,authenticated using(moderation_status='approved' and publication_status='published' and deleted_at is null);
drop policy if exists "Admins can view platform audit logs" on public.platform_audit_logs;
create policy "Admins can view platform audit logs" on public.platform_audit_logs for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Admins can insert platform audit logs" on public.platform_audit_logs;
create policy "Admins can insert platform audit logs" on public.platform_audit_logs for insert to authenticated with check(public.is_indexingo_admin() and actor_id=auth.uid());
drop policy if exists "Users can view own notifications" on public.user_notifications;
create policy "Users can view own notifications" on public.user_notifications for select to authenticated using(auth.uid()=user_id);
drop policy if exists "Users can mark own notifications read" on public.user_notifications;
create policy "Users can mark own notifications read" on public.user_notifications for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "Admins can view notifications" on public.user_notifications;
create policy "Admins can view notifications" on public.user_notifications for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Admins can manage billing customers" on public.billing_customers;
create policy "Admins can manage billing customers" on public.billing_customers for all to authenticated using(public.is_indexingo_admin()) with check(public.is_indexingo_admin());
drop policy if exists "Admins can manage billing subscriptions" on public.billing_subscriptions;
create policy "Admins can manage billing subscriptions" on public.billing_subscriptions for all to authenticated using(public.is_indexingo_admin()) with check(public.is_indexingo_admin());

revoke all on public.admin_memberships,public.platform_audit_logs,public.billing_customers,public.billing_subscriptions from anon,authenticated;
grant select on public.admin_memberships,public.platform_audit_logs to authenticated;
grant insert on public.platform_audit_logs to authenticated;
grant usage,select on sequence public.platform_audit_logs_id_seq to authenticated;
grant select,insert,update,delete on public.backlink_submissions to authenticated;
grant select on public.backlink_submissions to anon;
grant select,update on public.user_notifications to authenticated;
revoke all on public.user_notifications from anon;
grant select on public.billing_customers,public.billing_subscriptions to authenticated;

drop policy if exists "Admins can view all audit runs" on public.audit_runs;
create policy "Admins can view all audit runs" on public.audit_runs for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Admins can view all audit results" on public.audit_results;
create policy "Admins can view all audit results" on public.audit_results for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles" on public.profiles for select to authenticated using(public.is_indexingo_admin());
drop policy if exists "Admins can manage platform settings" on public.site_settings;
create policy "Admins can manage platform settings" on public.site_settings for all to authenticated using(public.is_indexingo_admin()) with check(public.is_indexingo_admin());
grant select,insert,update,delete on public.site_settings to authenticated;

create or replace function public.admin_moderate_backlink_submission(p_submission_id uuid,p_action text,p_note text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_actor uuid:=auth.uid(); v_row public.backlink_submissions%rowtype; v_action text:=lower(trim(coalesce(p_action,''))); v_role text;
begin
 if v_actor is null or not public.is_indexingo_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 select role into v_role from public.admin_memberships where user_id=v_actor and is_active=true;
 if v_action='permanent_delete' and v_role not in ('owner','admin') then raise exception 'Owner or administrator role required for permanent deletion' using errcode='42501'; end if;
 select * into v_row from public.backlink_submissions where id=p_submission_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if v_action='approve' then update public.backlink_submissions set moderation_status='approved',rejection_reason=null,reviewed_at=now(),reviewed_by=v_actor,updated_at=now() where id=p_submission_id;
 elsif v_action='reject' then update public.backlink_submissions set moderation_status='rejected',publication_status='unpublished',rejection_reason=left(coalesce(p_note,'Rejected by moderator'),500),reviewed_at=now(),reviewed_by=v_actor,updated_at=now() where id=p_submission_id;
 elsif v_action='publish' then
  if v_row.moderation_status<>'approved' or v_row.deleted_at is not null then raise exception 'Only approved, active submissions can be published'; end if;
  update public.backlink_submissions set publication_status='published',updated_at=now() where id=p_submission_id;
 elsif v_action='unpublish' then update public.backlink_submissions set publication_status='unpublished',updated_at=now() where id=p_submission_id;
 elsif v_action='move_to_bin' then update public.backlink_submissions set publication_status='unpublished',deleted_at=now(),deleted_by=v_actor,updated_at=now() where id=p_submission_id;
 elsif v_action='restore' then update public.backlink_submissions set deleted_at=null,deleted_by=null,publication_status='unpublished',updated_at=now() where id=p_submission_id;
 elsif v_action='permanent_delete' then delete from public.backlink_submissions where id=p_submission_id;
 else raise exception 'Unsupported moderation action'; end if;
 insert into public.platform_audit_logs(actor_id,action,entity_type,entity_id,details) values(v_actor,'backlink.'||v_action,'backlink_submission',p_submission_id::text,jsonb_build_object('note',left(coalesce(p_note,''),500),'previous_moderation_status',v_row.moderation_status,'previous_publication_status',v_row.publication_status));
 if v_action in ('approve','reject','publish','unpublish','restore') then
  insert into public.user_notifications(user_id,title,message) values(v_row.user_id,
   case v_action when 'approve' then 'Backlink submission approved' when 'reject' then 'Backlink submission needs attention' when 'publish' then 'Backlink listing published' when 'unpublish' then 'Backlink listing unpublished' else 'Backlink submission restored' end,
   case v_action when 'approve' then 'Your backlink submission has been approved.' when 'reject' then coalesce(nullif(p_note,''),'Your backlink submission was not approved.') when 'publish' then 'Your approved backlink listing is now public.' when 'unpublish' then 'Your backlink listing is no longer public.' else 'Your backlink submission has been restored.' end);
 end if;
 return jsonb_build_object('success',true,'action',v_action,'submission_id',p_submission_id);
end; $$;
revoke all on function public.admin_moderate_backlink_submission(uuid,text,text) from public,anon;
grant execute on function public.admin_moderate_backlink_submission(uuid,text,text) to authenticated;

create or replace function public.admin_edit_backlink_submission(p_submission_id uuid,p_source_url text,p_target_url text,p_anchor_text text,p_category text,p_description text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_actor uuid:=auth.uid(); v_role text;
begin
 if v_actor is null or not public.is_indexingo_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 select role into v_role from public.admin_memberships where user_id=v_actor and is_active=true;
 if v_role not in ('owner','admin') then raise exception 'Owner or administrator role required for editing' using errcode='42501'; end if;
 if p_source_url !~* '^https?://' or p_target_url !~* '^https?://' then raise exception 'Source and destination must be HTTP or HTTPS URLs'; end if;
 if length(p_source_url)>2048 or length(p_target_url)>2048 or length(coalesce(p_anchor_text,''))>300 or length(coalesce(p_category,''))>80 or length(coalesce(p_description,''))>1500 then raise exception 'One or more fields exceed their allowed length'; end if;
 update public.backlink_submissions set source_url=p_source_url,target_url=p_target_url,anchor_text=coalesce(p_anchor_text,''),category=coalesce(nullif(p_category,''),'general'),description=coalesce(p_description,''),updated_at=now() where id=p_submission_id and deleted_at is null;
 if not found then raise exception 'Active backlink submission not found'; end if;
 insert into public.platform_audit_logs(actor_id,action,entity_type,entity_id,details) values(v_actor,'backlink.edited','backlink_submission',p_submission_id::text,jsonb_build_object('source_url',p_source_url,'target_url',p_target_url));
 return jsonb_build_object('success',true,'submission_id',p_submission_id);
end; $$;
revoke all on function public.admin_edit_backlink_submission(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.admin_edit_backlink_submission(uuid,text,text,text,text,text) to authenticated;

create or replace function public.admin_list_users(p_limit integer default 100)
returns table(user_id uuid,email text,created_at timestamptz,last_sign_in_at timestamptz,full_name text,role text,is_active boolean)
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
begin
 if auth.uid() is null or not public.is_indexingo_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 return query select u.id,u.email::text,u.created_at,u.last_sign_in_at,p.full_name,coalesce(m.role,'user'),coalesce(m.is_active,true)
 from auth.users u left join public.profiles p on p.id=u.id left join public.admin_memberships m on m.user_id=u.id
 order by u.created_at desc limit greatest(1,least(coalesce(p_limit,100),200));
end; $$;
revoke all on function public.admin_list_users(integer) from public,anon;
grant execute on function public.admin_list_users(integer) to authenticated;

create or replace function public.admin_set_user_role(p_user_id uuid,p_role text,p_active boolean default true)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_actor uuid:=auth.uid(); v_role text:=lower(trim(coalesce(p_role,'user')));
begin
 if v_actor is null or not public.is_indexingo_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 if v_role not in ('owner','admin','moderator','support','user') then raise exception 'Invalid role'; end if;
 if p_user_id=v_actor and (not p_active or v_role not in ('owner','admin')) then raise exception 'You cannot remove or demote your own administrator access'; end if;
 if v_role='user' then delete from public.admin_memberships where user_id=p_user_id;
 else insert into public.admin_memberships(user_id,role,is_active,created_by) values(p_user_id,v_role,p_active,v_actor)
 on conflict(user_id) do update set role=excluded.role,is_active=excluded.is_active; end if;
 insert into public.platform_audit_logs(actor_id,action,entity_type,entity_id,details) values(v_actor,'user.role_updated','user',p_user_id::text,jsonb_build_object('role',v_role,'is_active',p_active));
 return jsonb_build_object('success',true,'user_id',p_user_id,'role',v_role,'is_active',p_active);
end; $$;
revoke all on function public.admin_set_user_role(uuid,text,boolean) from public,anon;
grant execute on function public.admin_set_user_role(uuid,text,boolean) to authenticated;

create or replace function public.log_new_backlink_submission()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 insert into public.platform_audit_logs(actor_id,action,entity_type,entity_id,details)
 values(new.user_id,'backlink.submitted','backlink_submission',new.id::text,jsonb_build_object('category',new.category));
 return new;
end; $$;
drop trigger if exists backlink_submission_created_audit on public.backlink_submissions;
create trigger backlink_submission_created_audit after insert on public.backlink_submissions for each row execute function public.log_new_backlink_submission();

insert into public.admin_memberships(user_id,role,is_active)
select id,'owner',true from auth.users where lower(email)='rishabhgoko@gmail.com'
on conflict(user_id) do update set role='owner',is_active=true;
