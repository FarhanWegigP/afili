-- Rapikan temuan Security & Performance Advisor setelah 0001 + 0002 jalan.

-- Fungsi trigger nggak boleh bisa dipanggil lewat /rest/v1/rpc. Trigger-nya
-- tetap jalan normal; yang dicabut cuma pintu masuk dari API.
-- rls_auto_enable() dibikin Supabase sendiri dari opsi "Enable automatic RLS".
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- auth.uid() dibungkus (select ...) biar dihitung SEKALI per query, bukan
-- sekali per baris. Bedanya kerasa begitu satu user punya ratusan script.
-- Sekalian dibatesin ke `authenticated`: anon nggak punya urusan di sini.
alter policy "profil sendiri" on public.profil to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
alter policy "script sendiri" on public.script to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "simpanan sendiri" on public.simpanan to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "foto sendiri" on storage.objects to authenticated
  using      (bucket_id = 'foto' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'foto' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Hapus user = laporannya di-set null. Tanpa index, itu scan seluruh tabel.
create index if not exists laporan_user on public.laporan (user_id);
