-- The browser deployment signs only public objects. Admins retain their private access.
create function public.kadr_visible_object(bucket text, path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from kadr.videos where not hidden and
 ((bucket='kadr-video' and file=path) or (bucket='kadr-cover' and cover=path)))
$$;
revoke all on function public.kadr_visible_object(text,text) from public;
grant execute on function public.kadr_visible_object(text,text) to anon, authenticated;
create policy kadr_playback on storage.objects for select to anon,authenticated using (
 bucket_id in ('kadr-video','kadr-cover') and public.kadr_visible_object(bucket_id,name)
);

-- The project owner runs this in SQL Editor after creating a profile.
-- No API user can grant permissions, including the first visitor to register.
create function kadr.make_admin(profile_id uuid) returns text
language plpgsql security invoker set search_path='' as $$
begin
 update kadr.profiles p set admin=true where p.id=profile_id
 and exists(select 1 from auth.users u where u.id=profile_id);
 if not found then raise exception 'Пользователь не найден'; end if;
 return 'Права администратора выданы. Обновите страницу Кадра.';
end $$;
revoke all on function kadr.make_admin(uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
select 'Кадр готов' as result, count(*) as videos from kadr.videos;
