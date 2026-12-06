-- Only the service-role RPC may check account existence; direct auth table access stays restricted.
alter function public.moa_apply_changes(uuid, boolean, jsonb) security definer;
