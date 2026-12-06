begin;

create table if not exists public.moa_profiles (
  id uuid primary key references auth.users(id), data jsonb not null
);
create table if not exists public.moa_books (
  id text primary key, data jsonb not null,
  check (data->>'id' = id)
);
create table if not exists public.moa_attempts (
  id uuid primary key, owner_id uuid not null references auth.users(id), data jsonb not null,
  check (data->>'id' = id::text), check (data->>'ownerId' = owner_id::text)
);
create index if not exists moa_attempts_owner on public.moa_attempts(owner_id);
create table if not exists public.moa_votes (
  book_id text references public.moa_books(id), user_id uuid references auth.users(id),
  value smallint not null check (value in (-1, 1)), primary key (book_id, user_id)
);
create table if not exists public.moa_files (
  id uuid primary key, uploader_id uuid not null references auth.users(id),
  book_id text references public.moa_books(id), kind text not null check (kind in ('image', 'document')),
  name text not null, size bigint not null check (size >= 0 and size <= 20000000),
  mime text not null, active boolean not null default true, created_at timestamptz not null default now()
);

alter table public.moa_profiles enable row level security;
alter table public.moa_books enable row level security;
alter table public.moa_attempts enable row level security;
alter table public.moa_votes enable row level security;
alter table public.moa_files enable row level security;
revoke all on public.moa_profiles, public.moa_books, public.moa_attempts, public.moa_votes, public.moa_files from anon, authenticated;
grant all on public.moa_profiles, public.moa_books, public.moa_attempts, public.moa_votes, public.moa_files to service_role;

insert into storage.buckets(id, name, public, file_size_limit)
values ('moa-files', 'moa-files', false, 20000000) on conflict (id) do nothing;

create or replace function public.moa_apply_changes(p_actor uuid, p_admin boolean, p_changes jsonb)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  item jsonb; previous jsonb; proposed jsonb; book jsonb; file_row public.moa_files;
  vote_value smallint; file_id uuid; reference jsonb;
begin
  if not exists(select 1 from auth.users where id = p_actor) then raise exception 'LOGIN_REQUIRED'; end if;
  for item in select value from jsonb_array_elements(coalesce(p_changes->'books', '[]'::jsonb)) order by value->>'id' loop
    previous := null;
    select data into previous from public.moa_books where id = item->>'id' for update;
    if previous is distinct from nullif(item->'expected', 'null'::jsonb) then raise exception 'VERSION_CONFLICT'; end if;
    proposed := item->'data';
    if previous is null then
      if proposed->>'authorId' <> p_actor::text or (proposed->>'certified')::boolean or (proposed->>'deleted')::boolean then raise exception 'FORBIDDEN'; end if;
    else
      if (previous->>'deleted')::boolean then raise exception 'BOOK_DELETED'; end if;
      if proposed->>'authorId' <> previous->>'authorId' then raise exception 'FORBIDDEN'; end if;
      if (proposed->>'deleted')::boolean and previous->>'authorId' <> p_actor::text then raise exception 'FORBIDDEN'; end if;
      if (previous->>'certified')::boolean and not (proposed->>'certified')::boolean then raise exception 'FORBIDDEN'; end if;
      if (proposed->>'certified')::boolean and not (previous->>'certified')::boolean and not p_admin then raise exception 'FORBIDDEN'; end if;
    end if;
    for reference in select value from jsonb_array_elements(proposed->'revisions'->-1->'references') where value->>'kind' = 'file' loop
      file_id := (reference->>'id')::uuid;
      select * into file_row from public.moa_files where id = file_id for update;
      if not found or not file_row.active or file_row.kind <> 'document'
        or (file_row.book_id is null and file_row.uploader_id <> p_actor)
        or (file_row.book_id is not null and file_row.book_id <> item->>'id')
        or file_row.size <> (reference->>'size')::bigint or file_row.name <> reference->>'name'
      then raise exception 'INVALID_ATTACHMENT'; end if;
    end loop;
    insert into public.moa_books(id, data) values(item->>'id', proposed) on conflict (id) do update set data = excluded.data;
    if previous is not null then
      update public.moa_files set active = false where book_id = item->>'id' and kind = 'document' and active
        and id::text not in (select value->>'id' from jsonb_array_elements(proposed->'revisions'->-1->'references') where value->>'kind' = 'file');
    end if;
    update public.moa_files set book_id = item->>'id' where id::text in
      (select value->>'id' from jsonb_array_elements(proposed->'revisions'->-1->'references') where value->>'kind' = 'file');
  end loop;

  for item in select value from jsonb_array_elements(coalesce(p_changes->'attempts', '[]'::jsonb)) order by value->>'id' loop
    previous := null;
    select data into previous from public.moa_attempts where id = (item->>'id')::uuid and owner_id = p_actor for update;
    if exists(select 1 from public.moa_attempts where id = (item->>'id')::uuid and owner_id <> p_actor) then raise exception 'FORBIDDEN'; end if;
    if previous is not null and previous = item->'data' then continue; end if;
    if previous is not null and previous->>'updatedAt' is distinct from item->>'expectedUpdatedAt' then raise exception 'ATTEMPT_CONFLICT'; end if;
    if previous is not null and (previous->>'completed')::boolean then raise exception 'ATTEMPT_COMPLETED'; end if;
    select data into book from public.moa_books where id = item->'data'->>'workbookId' for share;
    if book is null or (book->>'deleted')::boolean then
      if previous is distinct from item->'data' then raise exception 'BOOK_DELETED'; end if;
    end if;
    if item->'data'->>'ownerId' <> p_actor::text then raise exception 'FORBIDDEN'; end if;
    insert into public.moa_attempts(id, owner_id, data) values((item->>'id')::uuid, p_actor, item->'data')
      on conflict (id) do update set data = excluded.data;
  end loop;

  for item in select value from jsonb_array_elements(coalesce(p_changes->'votes', '[]'::jsonb)) order by value->>'bookId' loop
    select data into book from public.moa_books where id = item->>'bookId' for update;
    if book is null or (book->>'deleted')::boolean then raise exception 'BOOK_DELETED'; end if;
    select value into vote_value from public.moa_votes where book_id = item->>'bookId' and user_id = p_actor;
    if item->>'value' is null then
      delete from public.moa_votes where book_id = item->>'bookId' and user_id = p_actor;
    else
      if vote_value is not null and vote_value <> (item->>'value')::smallint then raise exception 'VOTE_CONFLICT'; end if;
      insert into public.moa_votes(book_id, user_id, value) values(item->>'bookId', p_actor, (item->>'value')::smallint)
        on conflict (book_id, user_id) do nothing;
    end if;
  end loop;
  if p_changes ? 'profile' then
    insert into public.moa_profiles(id, data) values(p_actor, p_changes->'profile') on conflict(id) do update set data = excluded.data;
  end if;
end;
$$;
revoke all on function public.moa_apply_changes(uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.moa_apply_changes(uuid, boolean, jsonb) to service_role;
commit;
