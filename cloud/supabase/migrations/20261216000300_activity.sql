-- Кадр. Обновление существующего проекта. Не сбрасывает данные.
begin;
alter table kadr.profiles add column if not exists last_seen timestamptz;
create table if not exists kadr.activity (
 id bigint generated always as identity primary key,
 member uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('view','rating','upload','comment')),
 video bigint not null,
 label text not null,
 happened timestamptz default now(),
 rating int check (rating in (-1,0,1)),
 previous int check (previous in (-1,1)),
 comment_id bigint
);
revoke all on kadr.activity from public,anon,authenticated;
alter table kadr.activity enable row level security;
create index if not exists activity_by_member on kadr.activity(member,happened desc nulls last,id desc);
create index if not exists activity_by_kind on kadr.activity(member,kind,happened desc nulls last,id desc);

-- Copy existing records only on the first installation. Old ratings had no timestamp.
lock table kadr.videos,kadr.votes,kadr.comments in share row exclusive mode;
do $$
begin
 if not exists(select 1 from pg_trigger where tgrelid='kadr.videos'::regclass and tgname='kadr_view_log') then
  insert into kadr.activity(member,kind,video,label,happened)
   select v.author,'upload',v.id,v.title,v.created from kadr.videos v join auth.users u on u.id=v.author;
  insert into kadr.activity(member,kind,video,label,happened,comment_id)
   select c.author,'comment',v.id,v.title,c.created,c.id from kadr.comments c
   join kadr.videos v on v.id=c.video join auth.users u on u.id=c.author;
  insert into kadr.activity(member,kind,video,label,happened,rating)
   select r.author,'rating',v.id,v.title,null,r.value from kadr.votes r
   join kadr.videos v on v.id=r.video join auth.users u on u.id=r.author;
 end if;
end $$;

create or replace function public.kadr_ping() returns void
language sql security definer set search_path='' as $$
 update kadr.profiles set last_seen=now() where id=auth.uid()
 and (last_seen is null or last_seen < now()-interval '45 seconds')
$$;

create or replace function kadr.record_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 person uuid := auth.uid();
 vid bigint;
 event_type text := tg_argv[0];
 caption text;
 rating_now int;
 rating_before int;
 cid bigint;
begin
 if person is null then return null; end if;
 if event_type='view' or event_type='upload' then
   vid:=new.id;
   caption:=new.title;
 elsif event_type='comment' then
   vid:=new.video;
   cid:=new.id;
 else
   if tg_op='DELETE' then
     if old.author<>person then return null; end if;
     vid:=old.video;
     rating_now:=0;
   else
     vid:=new.video;
     rating_now:=new.value;
   end if;
   if tg_op in ('UPDATE','DELETE') then
     rating_before:=old.value;
     if rating_before=rating_now then return null; end if;
   end if;
 end if;
 if caption is null then
   select title into caption from kadr.videos where id=vid;
   -- A vote removed by a cascading video deletion isn't an action by its author.
   if not found then return null; end if;
 end if;
 insert into kadr.activity(member,kind,video,label,rating,previous,comment_id)
 values(person,event_type,vid,caption,rating_now,rating_before,cid);
 perform public.kadr_ping();
 return null;
end $$;
revoke all on function kadr.record_activity() from public,anon,authenticated;
create or replace trigger kadr_view_log after update of views on kadr.videos
 for each row when (new.views>old.views) execute function kadr.record_activity('view');
create or replace trigger kadr_upload_log after insert on kadr.videos
 for each row execute function kadr.record_activity('upload');
create or replace trigger kadr_comment_log after insert on kadr.comments
 for each row execute function kadr.record_activity('comment');
create or replace trigger kadr_rating_log after insert or update or delete on kadr.votes
 for each row execute function kadr.record_activity('rating');

create or replace function public.kadr_members()
returns table(member uuid,name text,email text,admin boolean,registered timestamptz,last_seen timestamptz,online boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.kadr_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 return query
 select u.id,coalesce(p.name,'Пользователь'),u.email::text,coalesce(p.admin,false),u.created_at,
 greatest(p.last_seen,u.last_sign_in_at),
 coalesce(greatest(p.last_seen,u.last_sign_in_at)>now()-interval '2 minutes',false)
 from auth.users u left join kadr.profiles p on p.id=u.id
 order by greatest(p.last_seen,u.last_sign_in_at) desc nulls last,u.created_at desc,u.id;
end $$;

create or replace function public.kadr_history(person uuid,category text default 'all',skip_rows integer default 0)
returns table(event_id bigint,kind text,video bigint,label text,happened timestamptz,rating integer,
 previous integer,body text,removed boolean,hidden boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.kadr_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 return query
 select a.id,a.kind,a.video,a.label,a.happened,a.rating,a.previous,c.body,v.id is null,coalesce(v.hidden,false)
 from kadr.activity a left join kadr.videos v on v.id=a.video
 left join kadr.comments c on c.id=a.comment_id and c.author=a.member
 where a.member=person and (kadr_history.category='all' or a.kind=kadr_history.category)
 order by a.happened desc nulls last,a.id desc limit 31 offset greatest(skip_rows,0);
end $$;
revoke all on function public.kadr_members(),public.kadr_history(uuid,text,integer),public.kadr_ping()
 from public,anon,authenticated;
grant execute on function public.kadr_members(),public.kadr_history(uuid,text,integer),public.kadr_ping()
 to authenticated;
notify pgrst, 'reload schema';
commit;
select 'Админка обновлена' as result;
