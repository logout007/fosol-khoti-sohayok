create table public.claims (
  id uuid primary key default gen_random_uuid(),
  claim_no text not null unique,
  farmer_name text not null,
  guardian_name text not null,
  mobile text not null,
  village text not null,
  gram_panchayat text not null,
  mouza text not null,
  dag_no text not null,
  policy_no text not null,
  crop text not null,
  insured_area_ha numeric not null check (insured_area_ha > 0),
  sum_insured numeric not null check (sum_insured > 0),
  peril text not null check (peril in ('hailstorm', 'inundation', 'cloudburst', 'landslide', 'lightning_fire')),
  event_at timestamptz not null,
  reported_at timestamptz not null,
  channel text not null check (channel in ('app', 'helpline', 'office')),
  form_path text,
  forwarded_at timestamptz,
  assessor_name text,
  assessor_appointed_on date,
  step int not null default 1 check (step between 1 and 4),
  status text not null default 'open' check (status in ('open', 'returned', 'approved', 'rejected')),
  intake jsonb,
  survey jsonb,
  assessment jsonb,
  decision jsonb,
  version int not null default 1,
  created_at timestamptz not null default now()
);

-- Append-only: no update or delete path exists for officers.
create table public.events (
  id bigint generated always as identity primary key,
  claim_id uuid not null references public.claims on delete cascade,
  actor uuid,
  actor_name text not null,
  action text not null,
  step int not null,
  note text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.events (claim_id, id);

-- Being signed in is not enough: the officer role is set by an administrator in app_metadata,
-- so an open sign-up on the auth server cannot grant access.
create function public.is_officer() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'officer'
$$;

alter table public.claims enable row level security;
alter table public.events enable row level security;
-- shortcut: every officer sees every claim, add a block column and filter here when a second block joins.
create policy "officers read claims" on public.claims for select to authenticated using (public.is_officer());
create policy "officers read events" on public.events for select to authenticated using (public.is_officer());

revoke all on public.claims, public.events from anon, authenticated;
grant select on public.claims, public.events to authenticated;
grant all on public.claims, public.events to service_role;

create function public.actor_name() returns text
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) -> 'user_metadata' ->> 'name', (select auth.jwt()) ->> 'email', '?')
$$;

-- The only way to change a claim. Checks the transition, then writes claim and history together.
create function public.record_action(
  p_claim uuid, p_version int, p_action text, p_note text default null, p_data jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.claims;
  v_note text := nullif(trim(p_note), '');
  v_area numeric;
  v_loss numeric;
  v_data jsonb := coalesce(p_data, '{}');
begin
  if not public.is_officer() then raise exception 'forbidden'; end if;
  select * into c from public.claims where id = p_claim for update;
  if not found then raise exception 'not_found'; end if;
  if c.version <> p_version then raise exception 'conflict'; end if;
  if p_action = 'resume' then
    if c.status <> 'returned' then raise exception 'bad_transition'; end if;
  elsif c.status <> 'open' then
    raise exception 'bad_transition';
  end if;
  if p_action in ('return', 'resume', 'back', 'reject') and v_note is null then
    raise exception 'note_required';
  end if;

  case p_action
    when 'forward' then
      if c.step <> 1 or c.channel <> 'office' or c.forwarded_at is not null then raise exception 'bad_transition'; end if;
      update public.claims set forwarded_at = now() where id = p_claim;
    when 'verify' then
      if c.step <> 1 then raise exception 'bad_transition'; end if;
      if c.channel = 'office' and c.forwarded_at is null then raise exception 'not_forwarded'; end if;
      update public.claims set intake = v_data, step = 2 where id = p_claim;
    when 'assessor' then
      if c.step <> 2 then raise exception 'bad_transition'; end if;
      if nullif(trim(v_data ->> 'name'), '') is null or (v_data ->> 'appointed_on')::date > current_date + 1
         or v_data ->> 'appointed_on' is null then
        raise exception 'bad_input';
      end if;
      update public.claims set assessor_name = v_data ->> 'name',
        assessor_appointed_on = (v_data ->> 'appointed_on')::date where id = p_claim;
    when 'survey' then
      if c.step <> 2 then raise exception 'bad_transition'; end if;
      if c.assessor_appointed_on is null then raise exception 'no_assessor'; end if;
      v_area := (v_data ->> 'affected_area_ha')::numeric;
      v_loss := (v_data ->> 'loss_pct')::numeric;
      -- Bigha converts to hectares with rounding: allow 1% over, then cap at the insured area.
      if v_area is null or v_loss is null or v_area <= 0 or v_area > c.insured_area_ha * 1.01 or v_loss < 0 or v_loss > 100 then
        raise exception 'bad_input';
      end if;
      v_data := v_data || jsonb_build_object('affected_area_ha', least(v_area, c.insured_area_ha));
      if v_data ->> 'visited_on' is null or (v_data ->> 'visited_on')::date < c.assessor_appointed_on
         or (v_data ->> 'visited_on')::date > current_date + 1 then
        raise exception 'bad_input';
      end if;
      -- Joint survey: the insurer's assessor and the farmer must both be present.
      if (v_data ->> 'assessor_present') is distinct from 'true' or (v_data ->> 'farmer_present') is distinct from 'true' then
        raise exception 'not_joint';
      end if;
      update public.claims set survey = v_data, step = 3 where id = p_claim;
    when 'assess' then
      if c.step <> 3 then raise exception 'bad_transition'; end if;
      v_area := (c.survey ->> 'affected_area_ha')::numeric;
      v_loss := (c.survey ->> 'loss_pct')::numeric;
      v_data := jsonb_build_object('affected_area_ha', v_area, 'loss_pct', v_loss,
        'estimate', round(c.sum_insured * v_area / c.insured_area_ha * v_loss / 100));
      update public.claims set assessment = v_data, step = 4 where id = p_claim;
    when 'back' then
      if c.step = 1 then raise exception 'bad_transition'; end if;
      update public.claims set step = c.step - 1 where id = p_claim;
    when 'return' then
      update public.claims set status = 'returned', decision = v_data || jsonb_build_object('note', v_note) where id = p_claim;
    when 'resume' then
      update public.claims set status = 'open', decision = null where id = p_claim;
    when 'approve', 'reject' then
      if p_action = 'approve' and c.step <> 4 then raise exception 'bad_transition'; end if;
      if nullif(trim(v_data ->> 'letter'), '') is null then raise exception 'letter_required'; end if;
      update public.claims set status = case p_action when 'approve' then 'approved' else 'rejected' end,
        decision = v_data || jsonb_build_object('note', v_note) where id = p_claim;
    else
      raise exception 'bad_transition';
  end case;

  update public.claims set version = version + 1 where id = p_claim;
  insert into public.events (claim_id, actor, actor_name, action, step, note, data)
  values (p_claim, auth.uid(), public.actor_name(), p_action, c.step, v_note, v_data);
end $$;

-- AI output is logged beside the officer's actions but can never change a claim.
create function public.log_ai(p_claim uuid, p_task text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_officer() then raise exception 'forbidden'; end if;
  if p_task not in ('read_form', 'missing_message', 'survey_brief', 'voice_note', 'contradictions', 'letter') then
    raise exception 'bad_input';
  end if;
  insert into public.events (claim_id, actor, actor_name, action, step, data)
  select id, auth.uid(), public.actor_name(), 'ai:' || p_task, step, p_data from public.claims where id = p_claim;
end $$;

revoke execute on function public.record_action, public.log_ai from public, anon;
grant execute on function public.record_action, public.log_ai to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('claims', 'claims', false, 5242880, array['image/jpeg', 'image/png']);
create policy "officers read files" on storage.objects for select to authenticated
  using (bucket_id = 'claims' and public.is_officer());
create policy "officers add files" on storage.objects for insert to authenticated
  with check (bucket_id = 'claims' and public.is_officer());
