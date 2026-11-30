-- Drop and style @tags (e.g. "doomsday-special") for custom design gallery examples.
-- Run once in the Supabase SQL editor. Safe to re-run.

alter table public.custom_designs
  add column if not exists tags text[] not null default '{}';

create index if not exists custom_designs_tags_idx on public.custom_designs using gin (tags);
