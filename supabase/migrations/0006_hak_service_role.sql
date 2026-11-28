-- Hak service_role (Edge Function) di skema public.
--
-- Project baru Supabase nggak lagi otomatis ngasih hak tabel/fungsi ke role
-- API. Ditambah `revoke ... from public` di 0003/0005, service_role kehilangan
-- EXECUTE di pakai_ai — Edge Function `llm` jadi selalu balik 500.
-- service_role memang kunci admin yang cuma ada di server, jadi dikasih penuh.

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on function public.pakai_ai(uuid, int, int) to service_role;
grant execute on function public.sapu_ai() to service_role;

-- Fungsi kuota chatbot dari 0001, kalau ada.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('pakai_kuota', 'sapu_kuota')
  loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Tabel/fungsi yang dibikin nanti ikut kebagian.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
