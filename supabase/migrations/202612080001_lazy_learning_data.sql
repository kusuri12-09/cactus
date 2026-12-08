begin;

create function public.moa_revision_metadata(revision jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (revision - 'questions') || jsonb_build_object(
    'questionCount', jsonb_array_length(revision->'questions'),
    'questionTypes', (select jsonb_object_agg(t.kind, t.count) from (
      select q->>'type' as kind, count(*) as count from jsonb_array_elements(revision->'questions') q group by q->>'type'
    ) t)
  );
$$;

create function public.moa_book_catalog(p_query text, p_sort text, p_offset integer, p_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with candidates as materialized (
    select b.id, b.data, b.data->'revisions'->-1 as r,
      coalesce((select sum(v.value) from public.moa_votes v where v.book_id = b.id), 0) as score
    from public.moa_books b where b.data->>'deleted' = 'false'
      and (p_query = '' or strpos(lower((b.data->'revisions'->-1)->>'title'), lower(p_query)) > 0
        or strpos(lower((b.data->'revisions'->-1)->>'description'), lower(p_query)) > 0
        or exists(select 1 from jsonb_array_elements_text((b.data->'revisions'->-1)->'tags') tag where strpos(lower(tag), lower(p_query)) > 0))
  ), page as (
    select * from candidates order by
      case when p_sort = 'recommended' then (data->>'certified')::boolean end desc,
      case when p_sort = 'recommended' then score end desc,
      r->>'createdAt' desc, id
    limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object('total', (select count(*) from candidates), 'books', coalesce((
    select jsonb_agg((data - 'revisions') || jsonb_build_object('content', 'metadata', 'revisions', jsonb_build_array(public.moa_revision_metadata(r)))) from page
  ), '[]'::jsonb));
$$;

create function public.moa_attempt_index(p_actor uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    (a.data - 'revision' - 'answers') || jsonb_build_object('summary', true,
      'answeredCount', (select count(*) from jsonb_each(a.data->'answers') answer where exists (
        select 1 from jsonb_each(answer.value) field, jsonb_array_elements_text(field.value) val where btrim(val) <> ''
      )),
      'revision', public.moa_revision_metadata(a.data->'revision'))
    order by a.data->>'updatedAt' desc
  ), '[]'::jsonb) from public.moa_attempts a where a.owner_id = p_actor;
$$;

revoke all on function public.moa_revision_metadata(jsonb) from public, anon, authenticated;
revoke all on function public.moa_book_catalog(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.moa_attempt_index(uuid) from public, anon, authenticated;
grant execute on function public.moa_revision_metadata(jsonb) to service_role;
grant execute on function public.moa_book_catalog(text, text, integer, integer) to service_role;
grant execute on function public.moa_attempt_index(uuid) to service_role;

commit;
