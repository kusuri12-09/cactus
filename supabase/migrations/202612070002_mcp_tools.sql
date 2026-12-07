begin;

create table public.moa_mcp_learning_permissions (
  actor uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references auth.oauth_clients(id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (actor, client_id)
);
alter table public.moa_mcp_learning_permissions enable row level security;
revoke all on public.moa_mcp_learning_permissions from public, anon, authenticated;
grant select, insert, update, delete on public.moa_mcp_learning_permissions to service_role;

create function public.moa_mcp_learning_allowed(p_actor uuid, p_client uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.moa_mcp_learning_permissions p
    join auth.oauth_consents c on c.user_id = p.actor and c.client_id = p.client_id
    where p.actor = p_actor and p.client_id = p_client
      and c.revoked_at is null and p.granted_at >= c.granted_at
  );
$$;
revoke all on function public.moa_mcp_learning_allowed(uuid, uuid) from public, anon, authenticated;
grant execute on function public.moa_mcp_learning_allowed(uuid, uuid) to service_role;

create function public.moa_mcp_list_books(p_query text, p_offset integer, p_limit integer)
returns setof jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'bookId', b.id, 'title', r.revision->'title', 'description', r.revision->'description',
    'tags', r.revision->'tags', 'version', r.revision->'number', 'certified', b.data->'certified',
    'questionCount', jsonb_array_length(r.revision->'questions')
  )
  from public.moa_books b
  cross join lateral (select b.data->'revisions'->-1 as revision) r
  where b.data->>'deleted' = 'false' and (
    strpos(lower(r.revision->>'title'), lower(p_query)) > 0
    or strpos(lower(r.revision->>'description'), lower(p_query)) > 0
    or exists (select 1 from jsonb_array_elements_text(r.revision->'tags') tag where strpos(lower(tag), lower(p_query)) > 0)
  )
  order by r.revision->>'createdAt' desc, b.id
  offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 51);
$$;
revoke all on function public.moa_mcp_list_books(text, integer, integer) from public, anon, authenticated;
grant execute on function public.moa_mcp_list_books(text, integer, integer) to service_role;

commit;
