-- Backlink submission workflow: metadata only in Postgres; uploads remain in private Storage.
create table if not exists public.backlink_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  submission_type text not null check (submission_type in (
    'profile','article','blog-post','business-listing','directory','social-bookmarking',
    'classified','guest-post','pdf','image','ppt','html','comment','faq','web2'
  )),
  title text not null check (char_length(title) between 3 and 120),
  destination_url text not null,
  source_page_url text,
  anchor_text text,
  description text,
  content_html text,
  content_text text,
  content_css text,
  submission_data jsonb not null default '{}'::jsonb,
  category text,
  tags text[] not null default '{}',
  storage_path text,
  storage_mime text,
  storage_size_bytes integer check (storage_size_bytes is null or storage_size_bytes between 1 and 204800),
  status text not null default 'pending' check (status in ('pending','approved','rejected','published')),
  consent_version text not null,
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  admin_note text
);

create index if not exists backlink_submissions_user_created_idx
  on public.backlink_submissions(user_id, created_at desc);
create index if not exists backlink_submissions_status_created_idx
  on public.backlink_submissions(status, created_at desc);

alter table public.backlink_submissions enable row level security;

drop policy if exists "Users read own backlink submissions" on public.backlink_submissions;
create policy "Users read own backlink submissions"
  on public.backlink_submissions for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users create own pending backlink submissions" on public.backlink_submissions;
create policy "Users create own pending backlink submissions"
  on public.backlink_submissions for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Users update own pending backlink submissions" on public.backlink_submissions;
create policy "Users update own pending backlink submissions"
  on public.backlink_submissions for update to authenticated
  using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'pending');

-- Storage bucket is private. The client may only upload into its own UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('backlink-submissions', 'backlink-submissions', false, 204800,
  array['application/pdf','image/jpeg','image/png','image/webp',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-powerpoint'])
on conflict (id) do update set
  public = false,
  file_size_limit = 204800,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload own backlink files" on storage.objects;
create policy "Users upload own backlink files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'backlink-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users read own backlink files" on storage.objects;
create policy "Users read own backlink files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'backlink-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own backlink files" on storage.objects;
create policy "Users delete own backlink files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'backlink-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- No client-side admin update policy is granted. Admin moderation must use a
-- separately authenticated server route with the existing admin allow-list.
