create or replace function public.moa_can_read_image(p_id uuid, p_actor uuid)
returns boolean language sql stable security invoker set search_path = public, pg_temp as $$
  select exists(select 1 from public.moa_files where id = p_id and kind = 'image' and active and (
    uploader_id = p_actor
    or exists(select 1 from public.moa_profiles where data->>'avatar' = '/api/files/' || p_id::text || '?inline=1')
    or exists(select 1 from public.moa_books b cross join lateral jsonb_array_elements(b.data->'revisions') r
      where not (b.data->>'deleted')::boolean and (r->>'cover' = '/api/files/' || p_id::text || '?inline=1'
      or exists(select 1 from jsonb_array_elements(r->'questions') q where q->>'image' = '/api/files/' || p_id::text || '?inline=1')))
    or exists(select 1 from public.moa_attempts a where a.owner_id = p_actor and (
      a.data->'revision'->>'cover' = '/api/files/' || p_id::text || '?inline=1'
      or exists(select 1 from jsonb_array_elements(a.data->'revision'->'questions') q where q->>'image' = '/api/files/' || p_id::text || '?inline=1')))
  ));
$$;
revoke all on function public.moa_can_read_image(uuid, uuid) from public, anon, authenticated;
grant execute on function public.moa_can_read_image(uuid, uuid) to service_role;
