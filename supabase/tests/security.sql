do $$
declare
  actor uuid := gen_random_uuid(); other_actor uuid := gen_random_uuid();
  book_id text := '__moa_test_' || gen_random_uuid()::text;
  attempt_id uuid := gen_random_uuid(); image_id uuid := gen_random_uuid(); document_id uuid := gen_random_uuid();
  fixture jsonb; altered jsonb; attempt jsonb; failed boolean; presentation jsonb;
  import_id uuid := gen_random_uuid(); import_request uuid := gen_random_uuid(); imported jsonb; replay jsonb;
begin
  insert into public.moa_mcp_config(id, resource) values(true, 'https://moa-test.invalid/api/mcp')
    on conflict (id) do update set resource = excluded.resource;
  if public.moa_mcp_access_token_hook('{"claims":{"aud":"authenticated"}}'::jsonb)->'claims'->>'aud' <> 'authenticated'
    or public.moa_mcp_access_token_hook(jsonb_build_object('client_id', gen_random_uuid(), 'claims', '{"aud":"authenticated"}'::jsonb))->'claims'->>'aud' <> 'https://moa-test.invalid/api/mcp'
    then raise exception 'OAuth audience hook changed website sessions or omitted MCP audience'; end if;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'moa_%' and c.relkind = 'r' and not c.relrowsecurity) then raise exception 'RLS disabled'; end if;
  if has_table_privilege('anon', 'public.moa_attempts', 'SELECT') or has_table_privilege('authenticated', 'public.moa_books', 'UPDATE')
    or has_function_privilege('anon', 'public.moa_apply_changes(uuid,boolean,jsonb)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.moa_apply_changes(uuid,boolean,jsonb)', 'EXECUTE') then raise exception 'Direct access exposed'; end if;
  insert into auth.users(id, email) values(actor, actor::text || '@moa-test.invalid'), (other_actor, other_actor::text || '@moa-test.invalid');
  execute 'set local role service_role';
  insert into public.moa_files(id, uploader_id, kind, name, size, mime) values(image_id, actor, 'image', 'avatar.png', 100, 'image/png'), (document_id, actor, 'document', 'note.md', 100, 'application/octet-stream');
  if not public.moa_can_read_image(image_id, actor) or public.moa_can_read_image(image_id, other_actor) or public.moa_can_read_image(image_id, null) then raise exception 'Staged image access exposed'; end if;
  perform public.moa_apply_changes(actor, false, jsonb_build_object('profile', jsonb_build_object('nickname', 'test', 'avatar', '/api/files/' || image_id::text || '?inline=1')));
  if not public.moa_can_read_image(image_id, null) then raise exception 'Published avatar unavailable'; end if;
  if has_function_privilege('anon', 'public.moa_workbook_author_avatars()', 'EXECUTE')
    or exists(select 1 from public.moa_workbook_author_avatars() where author_id = actor)
    then raise exception 'Non-author profile exposed'; end if;
  fixture := (select data from public.moa_books where id = 'bigdata') || jsonb_build_object('id', book_id, 'authorId', actor::text, 'certified', false, 'deleted', false);
  if fixture is null then raise exception 'Run db:seed before db:check'; end if;
  if public.moa_revision_metadata(fixture->'revisions'->-1) ? 'questions'
    or (public.moa_revision_metadata(fixture->'revisions'->-1)->>'questionCount')::integer <> jsonb_array_length(fixture->'revisions'->-1->'questions')
    then raise exception 'Revision metadata contains questions or has incorrect counts'; end if;
  if has_function_privilege('anon', 'public.moa_book_catalog(text,text,integer,integer)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.moa_attempt_index(uuid)', 'EXECUTE')
    then raise exception 'Internal lazy loading functions exposed'; end if;
  perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', null, 'data', fixture))));
  if has_function_privilege('anon', 'public.moa_public_book_catalog(text,text,integer,integer)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.moa_book_presentation(text[])', 'EXECUTE')
    then raise exception 'Public catalog RPC bypasses server access control'; end if;
  presentation := public.moa_book_presentation(array[book_id]);
  if (presentation->'authorNames'->>actor::text) is distinct from 'test'
    or presentation->'authorNames' ? other_actor::text
    or (presentation->'voteCounts'->book_id->>'likes')::integer is distinct from 0
    or (presentation->'authorAvatars'->>actor::text) is distinct from ('/api/files/' || image_id::text || '?inline=1')
    then raise exception 'Public presentation is incorrectly scoped'; end if;
  presentation := public.moa_public_book_catalog('', 'recommended', 0, 12);
  if exists(select 1 from jsonb_array_elements(presentation->'books') b
    where b->'revisions'->0 ? 'questions')
    or presentation ? 'votes'
    then raise exception 'Public catalog contains solutions or individual votes'; end if;
  if not exists(select 1 from public.moa_workbook_author_avatars()
    where author_id = actor and avatar = '/api/files/' || image_id::text || '?inline=1')
    then raise exception 'Public author avatar unavailable'; end if;

  altered := jsonb_set(fixture, array['revisions', (jsonb_array_length(fixture->'revisions')-1)::text, 'references'], jsonb_build_array(jsonb_build_object('id', document_id, 'kind', 'file', 'title', 'note', 'name', 'note.md', 'size', 1, 'url', '')));
  failed := false;
  begin
    perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', fixture, 'data', altered))));
  exception when others then if sqlerrm = 'INVALID_ATTACHMENT' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Forged attachment size accepted'; end if;

  failed := false;
  begin
    perform public.moa_apply_changes(other_actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', fixture, 'data', fixture || '{"deleted":true}'::jsonb))));
  exception when others then if sqlerrm = 'FORBIDDEN' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Non-owner deletion allowed'; end if;
  failed := false;
  begin
    perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', fixture, 'data', fixture || '{"certified":true}'::jsonb))));
  exception when others then if sqlerrm = 'FORBIDDEN' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Non-admin certification allowed'; end if;
  failed := false;
  begin
    perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', '{}'::jsonb, 'data', fixture))));
  exception when others then if sqlerrm = 'VERSION_CONFLICT' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Stale book update allowed'; end if;

  perform public.moa_apply_changes(actor, false, jsonb_build_object('votes', jsonb_build_array(jsonb_build_object('bookId', book_id, 'value', 1))));
  presentation := public.moa_book_presentation(array[book_id]);
  if presentation->'voteCounts'->book_id is distinct from '{"likes":1,"dislikes":0,"score":1}'::jsonb
    or presentation ? 'votes'
    then raise exception 'Public vote aggregate exposes voters or has incorrect counts'; end if;
  altered := jsonb_set(fixture, '{author}', '"transaction test"'::jsonb);
  failed := false;
  begin
    perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', fixture, 'data', altered)), 'votes', jsonb_build_array(jsonb_build_object('bookId', book_id, 'value', -1))));
  exception when others then if sqlerrm = 'VOTE_CONFLICT' then failed := true; else raise; end if; end;
  if not failed or (select data from public.moa_books where id = book_id) is distinct from fixture then raise exception 'Atomic vote/book rollback failed'; end if;
  perform public.moa_apply_changes(actor, false, jsonb_build_object('votes', jsonb_build_array(jsonb_build_object('bookId', book_id, 'value', null))));
  perform public.moa_apply_changes(actor, false, jsonb_build_object('votes', jsonb_build_array(jsonb_build_object('bookId', book_id, 'value', -1))));

  attempt := jsonb_build_object('id', attempt_id, 'ownerId', actor, 'workbookId', book_id, 'revision', fixture->'revisions'->-1, 'questionIds', jsonb_build_array(fixture->'revisions'->-1->'questions'->0->>'id'), 'answers', '{}'::jsonb, 'checked', '[]'::jsonb, 'mode', 'batch', 'current', 0, 'completed', false, 'startedAt', '2026-12-05T00:00:00.000Z', 'updatedAt', '2026-12-05T00:00:00.000Z');
  perform public.moa_apply_changes(actor, false, jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', attempt_id, 'expectedUpdatedAt', null, 'data', attempt))));
  failed := false;
  begin
    perform public.moa_apply_changes(other_actor, false, jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', attempt_id, 'expectedUpdatedAt', null, 'data', attempt || jsonb_build_object('ownerId', other_actor)))));
  exception when others then if sqlerrm = 'FORBIDDEN' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Other user attempt overwrite allowed'; end if;
  failed := false;
  begin
    perform public.moa_apply_changes(actor, false, jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', attempt_id, 'expectedUpdatedAt', 'stale', 'data', attempt || '{"current":1}'::jsonb))));
  exception when others then if sqlerrm = 'ATTEMPT_CONFLICT' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Stale attempt overwrite allowed'; end if;
  perform public.moa_apply_changes(actor, false, jsonb_build_object('books', jsonb_build_array(jsonb_build_object('id', book_id, 'expected', fixture, 'data', fixture || '{"deleted":true}'::jsonb))));
  if (select data from public.moa_attempts where id = attempt_id) is distinct from attempt then raise exception 'Deletion lost personal record'; end if;
  if has_function_privilege('authenticated', 'public.moa_create_imported_book(uuid,uuid,text,jsonb)', 'EXECUTE')
    or has_function_privilege('anon', 'public.moa_mcp_access_token_hook(jsonb)', 'EXECUTE')
    or has_table_privilege('authenticated', 'public.moa_import_requests', 'SELECT') then raise exception 'Import access exposed'; end if;
  imported := fixture || jsonb_build_object('id', import_id, 'revisions', jsonb_build_array(fixture->'revisions'->0));
  replay := public.moa_create_imported_book(actor, import_request, 'hash-one', imported);
  if replay is distinct from imported then raise exception 'Imported book mismatch'; end if;
  replay := public.moa_create_imported_book(actor, import_request, 'hash-one', imported || jsonb_build_object('id', gen_random_uuid()));
  if replay is distinct from imported or (select count(*) from public.moa_import_requests where request_id = import_request) <> 1 then raise exception 'Import duplicated'; end if;
  failed := false;
  begin
    perform public.moa_create_imported_book(actor, import_request, 'hash-two', imported);
  exception when others then if sqlerrm = 'REQUEST_CONFLICT' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Import request conflict ignored'; end if;
  failed := false;
  begin
    perform public.moa_create_imported_book(other_actor, gen_random_uuid(), 'hash-other', imported || jsonb_build_object('id', gen_random_uuid()));
  exception when others then if sqlerrm = 'FORBIDDEN' then failed := true; else raise; end if; end;
  if not failed then raise exception 'Imported author spoof accepted'; end if;
  if public.moa_mcp_grant_active(actor, gen_random_uuid(), extract(epoch from now())::bigint) then raise exception 'Missing OAuth grant accepted'; end if;
  raise exception 'MOA_SECURITY_TEST_OK_ROLLED_BACK';
end;
$$;
