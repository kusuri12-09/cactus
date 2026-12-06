begin;

create table public.moa_import_requests (
  actor uuid not null references auth.users(id), request_id uuid not null,
  input_hash text not null, book_id text not null references public.moa_books(id),
  primary key (actor, request_id)
);
create table public.moa_mcp_config (
  id boolean primary key default true check (id), resource text not null
);
alter table public.moa_import_requests enable row level security;
alter table public.moa_mcp_config enable row level security;
revoke all on public.moa_import_requests, public.moa_mcp_config from anon, authenticated;
grant all on public.moa_import_requests, public.moa_mcp_config to service_role;

create function public.moa_create_imported_book(p_actor uuid, p_request uuid, p_hash text, p_book jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare previous public.moa_import_requests; result jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || p_request::text, 0));
  select * into previous from public.moa_import_requests where actor = p_actor and request_id = p_request;
  if found then
    if previous.input_hash <> p_hash then raise exception 'REQUEST_CONFLICT'; end if;
    select data into result from public.moa_books where id = previous.book_id;
    return result;
  end if;
  if jsonb_array_length(p_book->'revisions') <> 1 then raise exception 'INVALID_BOOK'; end if;
  perform public.moa_apply_changes(p_actor, false, jsonb_build_object(
    'books', jsonb_build_array(jsonb_build_object('id', p_book->>'id', 'expected', null, 'data', p_book)),
    'attempts', '[]'::jsonb, 'votes', '[]'::jsonb
  ));
  insert into public.moa_import_requests values (p_actor, p_request, p_hash, p_book->>'id');
  return p_book;
end;
$$;
revoke all on function public.moa_create_imported_book(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.moa_create_imported_book(uuid, uuid, text, jsonb) to service_role;

create function public.moa_mcp_access_token_hook(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare resource text; claims jsonb := event->'claims';
begin
  if coalesce(event->>'client_id', claims->>'client_id', '') <> '' then
    select config.resource into resource from public.moa_mcp_config config where id;
    if resource is null then raise exception 'MCP_RESOURCE_NOT_CONFIGURED'; end if;
    claims := jsonb_set(claims, '{aud}', to_jsonb(resource));
    return jsonb_build_object('claims', claims);
  end if;
  return jsonb_build_object('claims', claims);
end;
$$;
revoke all on function public.moa_mcp_access_token_hook(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.moa_mcp_access_token_hook(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

create function public.moa_mcp_grant_active(p_actor uuid, p_client uuid, p_issued_at bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.oauth_consents
    where user_id = p_actor and client_id = p_client and revoked_at is null
    and granted_at <= to_timestamp(p_issued_at + 1));
$$;
revoke all on function public.moa_mcp_grant_active(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.moa_mcp_grant_active(uuid, uuid, bigint) to service_role;

commit;
