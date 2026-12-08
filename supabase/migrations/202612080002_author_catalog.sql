begin;
create function public.moa_author_catalog(p_actor uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg((b.data - 'revisions') || jsonb_build_object(
    'content', 'metadata', 'revisions', jsonb_build_array(public.moa_revision_metadata(b.data->'revisions'->-1))
  ) order by b.data->'revisions'->-1->>'createdAt' desc), '[]'::jsonb)
  from public.moa_books b where b.data->>'authorId' = p_actor::text and b.data->>'deleted' = 'false';
$$;
revoke all on function public.moa_author_catalog(uuid) from public, anon, authenticated;
grant execute on function public.moa_author_catalog(uuid) to service_role;
commit;
