-- Criminology Reviewer: run this whole file once in Supabase > SQL Editor.
-- It creates your tables, locks them so only YOU can read your rows,
-- and creates a private storage bucket for the scanned page images.

-- ---------- tables ----------
create table if not exists public.books (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  subject     text not null default 'Other',
  color       text not null default '#2448C9',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.pages (
  id             uuid primary key default gen_random_uuid(),
  book_id        uuid not null references public.books(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  page_no        int  not null,
  text           text not null default '',
  flags          jsonb not null default '[]'::jsonb,   -- words the text reader was unsure about
  status         text not null default 'uploading',    -- uploading | uploaded | reading | ready | error
  image_path     text,                                  -- enhanced scan in storage
  original_path  text,                                  -- untouched photo in storage
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists pages_book_idx on public.pages (book_id, page_no);

create table if not exists public.questions (
  id            uuid primary key default gen_random_uuid(),
  book_id       uuid not null references public.books(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject       text not null default 'Other',
  question      text not null,
  choices       jsonb not null,            -- array of 4 strings
  answer_index  int  not null check (answer_index between 0 and 3),
  explanation   text not null default '',
  page_no       int,
  source        text not null default 'ai',
  created_at    timestamptz not null default now()
);
create index if not exists questions_book_idx on public.questions (book_id);

-- XP, rank, streak and badges. One row per user, so progress follows you to a new phone.
create table if not exists public.game_state (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists books_touch on public.books;
create trigger books_touch before update on public.books
  for each row execute function public.touch_updated_at();

drop trigger if exists pages_touch on public.pages;
create trigger pages_touch before update on public.pages
  for each row execute function public.touch_updated_at();

-- ---------- row level security: you only see your own rows ----------
alter table public.books     enable row level security;
alter table public.pages     enable row level security;
alter table public.questions enable row level security;
alter table public.game_state enable row level security;

drop policy if exists "own books" on public.books;
create policy "own books" on public.books
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own pages" on public.pages;
create policy "own pages" on public.pages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own questions" on public.questions;
create policy "own questions" on public.questions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own game" on public.game_state;
create policy "own game" on public.game_state
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- permission to use the tables ----------
-- New Supabase projects do not give signed-in users access to new tables by default.
-- Without these lines the app shows "permission denied for table books".
-- Row level security above still limits every user to their own rows.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.books, public.pages, public.questions, public.game_state to authenticated;

-- ---------- private storage bucket for scans ----------
insert into storage.buckets (id, name, public)
values ('scans', 'scans', false)
on conflict (id) do nothing;

-- files are stored as  <your user id>/<book id>/<page id>.jpg
drop policy if exists "scans read own"   on storage.objects;
drop policy if exists "scans insert own" on storage.objects;
drop policy if exists "scans update own" on storage.objects;
drop policy if exists "scans delete own" on storage.objects;

create policy "scans read own" on storage.objects for select
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "scans insert own" on storage.objects for insert
  with check (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "scans update own" on storage.objects for update
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "scans delete own" on storage.objects for delete
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
