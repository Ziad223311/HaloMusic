-- Run once in Supabase: SQL Editor. Also enable Authentication > Providers > Anonymous sign-ins.
create table profiles(id uuid primary key references auth.users on delete cascade, username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'));
create table friends(a uuid references profiles on delete cascade, b uuid references profiles on delete cascade, accepted boolean not null default false, primary key(a,b));
create table rooms(id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 1 and 40), owner uuid not null references profiles on delete cascade, started_at timestamptz);
create table members(room uuid references rooms on delete cascade, uid uuid references profiles on delete cascade, primary key(room,uid));
create table queue(id uuid primary key default gen_random_uuid(), room uuid not null references rooms on delete cascade, pos int not null, track jsonb not null, added_by uuid not null references profiles on delete cascade);
-- No direct table access for anyone: everything goes through the functions below.
alter table profiles enable row level security; alter table friends enable row level security; alter table rooms enable row level security; alter table members enable row level security; alter table queue enable row level security;
revoke all on all tables in schema public from anon, authenticated;

create function is_member(r uuid) returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from members where room=r and uid=auth.uid()) $$;
create function is_friend(x uuid) returns boolean language sql security definer set search_path=public as $$ select exists(select 1 from friends where accepted and ((a=auth.uid() and b=x) or (b=auth.uid() and a=x))) $$;

create function set_username(n text) returns void language sql security definer set search_path=public as $$
  insert into profiles(id,username) values(auth.uid(),lower(n)) on conflict(id) do update set username=excluded.username $$;

create function friend_request(n text) returns void language plpgsql security definer set search_path=public as $$
declare t uuid; begin
  select id into t from profiles where username=lower(n);
  if t is null or t=auth.uid() then raise exception 'No such user'; end if;
  if exists(select 1 from friends where a=t and b=auth.uid()) then update friends set accepted=true where a=t and b=auth.uid();
  else insert into friends(a,b) values(auth.uid(),t) on conflict do nothing; end if; end $$;

create function friend_accept(n text) returns void language sql security definer set search_path=public as $$
  update friends set accepted=true where b=auth.uid() and a=(select id from profiles where username=lower(n)) $$;

create function friends_list() returns table(username text, status text) language sql security definer set search_path=public as $$
  select p.username, case when f.accepted then 'friend' when f.a=auth.uid() then 'sent' else 'incoming' end
  from friends f join profiles p on p.id=case when f.a=auth.uid() then f.b else f.a end where auth.uid() in (f.a,f.b) $$;

create function room_create(n text) returns uuid language plpgsql security definer set search_path=public as $$
declare r uuid; begin
  insert into rooms(name,owner) values(n,auth.uid()) returning id into r;
  insert into members values(r,auth.uid()); return r; end $$;

create function rooms_list() returns table(id uuid, name text, host text, listeners bigint) language sql security definer set search_path=public as $$
  select r.id,r.name,p.username,(select count(*) from members m where m.room=r.id) from rooms r join profiles p on p.id=r.owner
  where r.owner=auth.uid() or is_friend(r.owner) or is_member(r.id) $$;

create function room_join(r uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from rooms where id=r and (owner=auth.uid() or is_friend(owner))) then raise exception 'Only friends of the host can join'; end if;
  insert into members values(r,auth.uid()) on conflict do nothing; end $$;

create function room_leave(r uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  delete from rooms where id=r and owner=auth.uid();   -- host leaving closes the room
  delete from members where room=r and uid=auth.uid(); end $$;

create function room_state(r uuid) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not is_member(r) then raise exception 'Not in this room'; end if;
  return (select jsonb_build_object('now',now(),'name',ro.name,'host',ro.owner=auth.uid(),'started_at',ro.started_at,
    'members',(select coalesce(jsonb_agg(p.username),'[]') from members m join profiles p on p.id=m.uid where m.room=r),
    'queue',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'track',q.track,'by',p.username,'mine',q.added_by=auth.uid()) order by q.pos),'[]') from queue q join profiles p on p.id=q.added_by where q.room=r))
    from rooms ro where ro.id=r); end $$;

create function queue_add(r uuid, t jsonb) returns void language plpgsql security definer set search_path=public as $$
declare base int; begin
  if not is_member(r) then raise exception 'Not in this room'; end if;
  if jsonb_typeof(t)<>'array' or jsonb_array_length(t)>50 then raise exception 'Bad list'; end if;
  if (select count(*) from queue where room=r)>300 then raise exception 'Queue is full'; end if;
  select coalesce(max(pos),0) into base from queue where room=r;
  insert into queue(room,pos,track,added_by) select r,base+o,x,auth.uid() from jsonb_array_elements(t) with ordinality as e(x,o);
  update rooms set started_at=coalesce(started_at,now()) where id=r; end $$;

create function queue_remove(r uuid, i uuid) returns void language plpgsql security definer set search_path=public as $$
declare h uuid; begin
  if not is_member(r) then raise exception 'Not in this room'; end if;
  select id into h from queue where room=r order by pos limit 1;
  delete from queue where id=i and room=r and (added_by=auth.uid() or (select owner from rooms where id=r)=auth.uid());
  if found and i=h then update rooms set started_at=case when exists(select 1 from queue where room=r) then now() end where id=r; end if; end $$;

create function queue_move(r uuid, i uuid, idx int) returns void language plpgsql security definer set search_path=public as $$
declare ids uuid[]; h uuid; begin
  if not is_member(r) then raise exception 'Not in this room'; end if;
  select id into h from queue where room=r order by pos limit 1;
  if i=h then raise exception 'The playing song cannot be moved'; end if;
  select array_agg(id order by pos) into ids from queue where room=r and id<>i;
  idx:=greatest(idx,1); ids:=ids[1:idx] || i || ids[idx+1:];
  update queue q set pos=u.o from unnest(ids) with ordinality as u(id,o) where q.id=u.id; end $$;

create function queue_next(r uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if (select owner from rooms where id=r)<>auth.uid() then raise exception 'Only the host can skip'; end if;
  delete from queue where id=(select id from queue where room=r order by pos limit 1);
  update rooms set started_at=case when exists(select 1 from queue where room=r) then now() end where id=r; end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
