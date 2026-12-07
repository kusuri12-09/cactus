create table public.moa_document_edits (
  slug text primary key,
  content text not null check (char_length(content) between 1 and 100000),
  updated_at timestamptz not null
);
alter table public.moa_document_edits enable row level security;
revoke all on public.moa_document_edits from public, anon, authenticated;
grant select, insert, update on public.moa_document_edits to service_role;
