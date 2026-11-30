-- Multiple uploaded photos per custom design gallery item, each with its own
-- product label (e.g. "Drop-shoulder tee", "Hoodie", "Raw print") and @tags.
-- Run once in the Supabase SQL editor. Safe to re-run.

create table if not exists public.custom_design_images (
  id uuid primary key default gen_random_uuid(),
  custom_design_id uuid not null references public.custom_designs (id) on delete cascade,
  path text not null,
  widths integer[] not null default '{}',
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  alt text not null default '',
  product_label text not null default '',
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists custom_design_images_design_sort_idx
  on public.custom_design_images (custom_design_id, sort_order);

create index if not exists custom_design_images_tags_idx
  on public.custom_design_images using gin (tags);

grant select on public.custom_design_images to anon, authenticated;
grant all on public.custom_design_images to service_role;

alter table public.custom_design_images enable row level security;

drop policy if exists "Public can read images of published custom designs" on public.custom_design_images;
create policy "Public can read images of published custom designs" on public.custom_design_images
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.custom_designs cd
      where cd.id = custom_design_images.custom_design_id
        and cd.status = 'published'
    )
  );
