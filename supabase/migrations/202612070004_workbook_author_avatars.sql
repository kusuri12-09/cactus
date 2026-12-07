create function public.moa_workbook_author_avatars()
returns table (author_id uuid, avatar text)
language sql stable security definer set search_path = ''
as $$
  select u.id, photo.avatar
  from auth.users u
  left join public.moa_profiles p on p.id = u.id
  cross join lateral (
    select coalesce(
      p.data->>'avatar',
      u.raw_user_meta_data->>'avatar_url',
      u.raw_user_meta_data->>'picture'
    ) as avatar
  ) photo
  where exists (
    select 1 from public.moa_books b
    where b.data->>'authorId' = u.id::text and b.data->>'deleted' = 'false'
  )
  and (
    photo.avatar ~ '^/api/files/[0-9a-f-]{36}\?inline=1$'
    or photo.avatar ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'
  );
$$;

revoke all on function public.moa_workbook_author_avatars() from public, anon, authenticated;
grant execute on function public.moa_workbook_author_avatars() to service_role;
