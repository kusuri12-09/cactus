begin;

-- Page-scoped public presentation only: no voter IDs, email addresses or solutions.
create function public.moa_book_presentation(p_book_ids text[])
returns jsonb language sql stable security definer set search_path = '' as $$
  with books as materialized (
    select id, data->>'authorId' as author_id from public.moa_books
    where id = any(p_book_ids) and data->>'deleted' = 'false'
  ), authors as materialized (
    select u.id::text as id, p.data->>'nickname' as nickname,
      coalesce(p.data->>'avatar', u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') as avatar
    from auth.users u left join public.moa_profiles p on p.id = u.id
    where u.id::text in (select author_id from books)
  ), counts as (
    select b.id, count(v.book_id) filter (where v.value = 1) as likes,
      count(v.book_id) filter (where v.value = -1) as dislikes,
      coalesce(sum(v.value), 0) as score
    from books b left join public.moa_votes v on v.book_id = b.id group by b.id
  )
  select jsonb_build_object(
    'authorNames', coalesce((select jsonb_object_agg(id, nickname) from authors where btrim(nickname) <> ''), '{}'::jsonb),
    'authorAvatars', coalesce((select jsonb_object_agg(id, avatar) from authors
      where avatar ~ '^/api/files/[0-9a-f-]{36}\?inline=1$'
        or avatar ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'), '{}'::jsonb),
    'voteCounts', coalesce((select jsonb_object_agg(id, jsonb_build_object('likes', likes, 'dislikes', dislikes, 'score', score)) from counts), '{}'::jsonb)
  );
$$;

create function public.moa_public_book_catalog(p_query text, p_sort text, p_offset integer, p_limit integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  with catalog as materialized (
    select public.moa_book_catalog(p_query, p_sort, p_offset, p_limit) as result
  )
  select result || public.moa_book_presentation(array(select book->>'id' from jsonb_array_elements(result->'books') book))
  from catalog;
$$;

revoke all on function public.moa_book_presentation(text[]) from public, anon, authenticated;
revoke all on function public.moa_public_book_catalog(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.moa_book_presentation(text[]) to service_role;
grant execute on function public.moa_public_book_catalog(text,text,integer,integer) to service_role;

commit;
