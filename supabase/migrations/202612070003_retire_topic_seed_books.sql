update public.moa_books
set data = jsonb_set(data, '{deleted}', 'true'::jsonb)
where id in ('preprocessing', 'python', 'statistics', 'regression', 'machine-learning')
  and data->>'authorId' = 'system';
