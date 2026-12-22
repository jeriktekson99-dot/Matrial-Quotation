-- Material Quotation Generator — Non-Destructive Supabase Schema & RLS Setup
-- Safe to run on both fresh databases and existing production databases.
-- Never uses DROP TABLE, DROP SCHEMA, TRUNCATE, or DELETE.
--
-- IMPORTANT: Export / back up your existing Supabase tables before running SQL migrations
-- in the Supabase Dashboard -> SQL Editor (run using the default postgres role).

-- 1. Company & PDF Header Settings (isolated per authenticated user)
create table if not exists public.company_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null default 'Company Name',
  logo_url text not null default '',
  address text not null default '',
  phone text not null default '',
  email text not null default '',
  website text not null default '',
  tax_id text not null default '',
  prepared_by_name text not null default 'Admin Staff',
  prepared_by_title text not null default 'Sales Engineer',
  updated_at timestamptz not null default now()
);

alter table public.company_settings
  add column if not exists logo_url text not null default '',
  add column if not exists address text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists email text not null default '',
  add column if not exists website text not null default '',
  add column if not exists tax_id text not null default '',
  add column if not exists prepared_by_name text not null default 'Admin Staff',
  add column if not exists prepared_by_title text not null default 'Sales Engineer',
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- 2. Saved Customers Directory (strictly owned by user_id)
create table if not exists public.customers (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  company text not null default '',
  delivery_address text not null default '',
  is_pinned boolean not null default false,
  pinned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists is_pinned boolean not null default false,
  add column if not exists pinned_at timestamptz;

alter table public.customers
  alter column name set default '';

-- 3. Material Catalog (strictly owned by user_id)
create table if not exists public.materials (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  specs text not null default '',
  unit text not null default 'pcs',
  unit_price numeric(12, 2) not null default 0 check (unit_price >= 0),
  updated_at timestamptz not null default now()
);

alter table public.materials
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- 4. Quotations (strictly owned by user_id)
create table if not exists public.quotations (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  quote_number text not null,
  document_title text not null default '',
  issue_date text not null,
  customer_id text references public.customers(id) on delete set null,
  customer_name text not null default '',
  customer_email text not null default '',
  customer_phone text not null default '',
  customer_company text not null default '',
  delivery_address text not null default '',
  groups jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  labor jsonb,
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  tax_rate numeric(6, 2) not null default 0 check (tax_rate >= 0),
  notes text not null default '',
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Ongoing', 'Approved')),
  subtotal numeric(12, 2) not null default 0,
  tax_amount numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  project_start_date date,
  project_status text not null default 'in_progress' check (project_status in ('in_progress', 'completed', 'pending')),
  completed_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.quotations
  add column if not exists document_title text not null default '',
  add column if not exists created_by uuid default auth.uid(),
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists project_start_date date,
  add column if not exists project_status text not null default 'in_progress',
  add column if not exists completed_at timestamptz;

alter table public.quotations
  alter column customer_name set default '';

-- Non-destructively expand quotations.status check constraint to allow 'Ongoing'
do $$
declare
  con_rec record;
begin
  for con_rec in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.conrelid = 'public.quotations'::regclass
      and c.contype = 'c'
      and array_length(c.conkey, 1) = 1
      and a.attname = 'status'
  loop
    execute format('alter table public.quotations drop constraint if exists %I', con_rec.conname);
  end loop;

  alter table public.quotations
    add constraint quotations_status_check
    check (status in ('Draft', 'Sent', 'Ongoing', 'Approved'));
end $$;

-- 5. Quotation Line Items (owned by user_id and parent quotation_id)
create table if not exists public.quotation_items (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  quotation_id text not null references public.quotations(id) on delete cascade,
  group_id text not null default '',
  category_name text not null default 'General',
  catalog_id text,
  name text not null,
  specs text not null default '',
  unit text not null default 'pcs',
  quantity numeric(12, 2),
  unit_price numeric(12, 2),
  amount numeric(12, 2),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.quotation_items
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- 5b. Manual Calendar Entries (strictly owned by user_id; decoupled from quotation creation dates)
create table if not exists public.calendar_entries (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  entry_date date not null,
  quotation_id text references public.quotations(id) on delete set null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  notes text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Safe Non-Destructive Backfill for Existing Rows
-- Optional: set target_admin_id below to a specific admin UUID if multiple auth users exist.
do $$
declare
  target_admin_id uuid := null;
  fallback_user_id uuid;
begin
  if target_admin_id is not null then
    fallback_user_id := target_admin_id;
  else
    select id into fallback_user_id
    from auth.users
    order by created_at asc
    limit 1;
  end if;

  -- Preserve original quotation creator when created_by is already recorded
  update public.quotations
  set user_id = created_by
  where user_id is null
    and created_by is not null;

  -- Backfill any remaining unowned rows without deleting any existing records
  if fallback_user_id is not null then
    update public.company_settings set user_id = fallback_user_id where user_id is null;
    update public.customers set user_id = fallback_user_id where user_id is null;
    update public.materials set user_id = fallback_user_id where user_id is null;
    update public.quotations set user_id = fallback_user_id where user_id is null;
  end if;

  -- Backfill quotation_items.user_id from parent quotation (or fallback admin)
  update public.quotation_items qi
  set user_id = q.user_id
  from public.quotations q
  where qi.quotation_id = q.id
    and qi.user_id is null
    and q.user_id is not null;

  if fallback_user_id is not null then
    update public.quotation_items set user_id = fallback_user_id where user_id is null;
  end if;

  -- Migrate legacy singleton company_settings constraints safely to user_id without deleting data
  if exists (
    select 1
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.company_settings'::regclass
      and c.contype in ('p', 'c')
      and a.attname = 'id'
  ) then
    declare
      con_rec record;
    begin
      for con_rec in
        select c.conname
        from pg_constraint c
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
        where c.conrelid = 'public.company_settings'::regclass
          and c.contype in ('p', 'c')
          and a.attname = 'id'
      loop
        execute format('alter table public.company_settings drop constraint if exists %I', con_rec.conname);
      end loop;
    end;

    alter table public.company_settings alter column id drop not null;
  end if;

  if not exists (select 1 from public.company_settings where user_id is null)
     and not exists (
       select 1 from pg_constraint
       where conrelid = 'public.company_settings'::regclass and contype = 'p'
     ) then
    alter table public.company_settings alter column user_id set not null;
    alter table public.company_settings add primary key (user_id);
  end if;

  -- Enforce NOT NULL and default auth.uid() once all existing rows are populated
  if not exists (select 1 from public.company_settings where user_id is null) then
    alter table public.company_settings alter column user_id set not null;
  end if;
  alter table public.company_settings alter column user_id set default auth.uid();

  if not exists (select 1 from public.customers where user_id is null) then
    alter table public.customers alter column user_id set not null;
  end if;
  alter table public.customers alter column user_id set default auth.uid();

  if not exists (select 1 from public.materials where user_id is null) then
    alter table public.materials alter column user_id set not null;
  end if;
  alter table public.materials alter column user_id set default auth.uid();

  if not exists (select 1 from public.quotations where user_id is null) then
    alter table public.quotations alter column user_id set not null;
  end if;
  alter table public.quotations alter column user_id set default auth.uid();

  if not exists (select 1 from public.quotation_items where user_id is null) then
    alter table public.quotation_items alter column user_id set not null;
  end if;
  alter table public.quotation_items alter column user_id set default auth.uid();
end $$;

-- 7. Indexes for per-account sorting, upsert conflict target, and lookups
create unique index if not exists idx_company_settings_user_id on public.company_settings (user_id);
create index if not exists idx_customers_user_updated on public.customers (user_id, updated_at desc);
create index if not exists idx_customers_user_pinned_updated on public.customers (user_id, is_pinned desc, pinned_at desc nulls last, updated_at desc);
create index if not exists idx_materials_user_updated on public.materials (user_id, updated_at desc);
create index if not exists idx_quotations_user_updated on public.quotations (user_id, updated_at desc);
create index if not exists idx_quotations_user_project_start on public.quotations (user_id, project_start_date);
create index if not exists idx_quotations_customer_id on public.quotations (customer_id);
create index if not exists idx_quotation_items_quotation_id on public.quotation_items (quotation_id);
create index if not exists idx_quotation_items_user_id on public.quotation_items (user_id);
create index if not exists idx_calendar_entries_user_date on public.calendar_entries (user_id, entry_date);

-- 8. Enable Row Level Security (RLS) on every table
alter table public.company_settings enable row level security;
alter table public.customers enable row level security;
alter table public.materials enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.calendar_entries enable row level security;

-- Drop legacy permissive policies safely if present
drop policy if exists "Authenticated staff access company_settings" on public.company_settings;
drop policy if exists "Authenticated staff access customers" on public.customers;
drop policy if exists "Authenticated staff access materials" on public.materials;
drop policy if exists "Authenticated staff access quotations" on public.quotations;

-- company_settings RLS policies (auth.uid() = user_id)
drop policy if exists "company_settings_select_own" on public.company_settings;
create policy "company_settings_select_own"
  on public.company_settings for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "company_settings_insert_own" on public.company_settings;
create policy "company_settings_insert_own"
  on public.company_settings for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "company_settings_update_own" on public.company_settings;
create policy "company_settings_update_own"
  on public.company_settings for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "company_settings_delete_own" on public.company_settings;
create policy "company_settings_delete_own"
  on public.company_settings for delete
  to authenticated
  using (auth.uid() = user_id);

-- customers RLS policies (auth.uid() = user_id)
drop policy if exists "customers_select_own" on public.customers;
create policy "customers_select_own"
  on public.customers for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "customers_insert_own" on public.customers;
create policy "customers_insert_own"
  on public.customers for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "customers_update_own" on public.customers;
create policy "customers_update_own"
  on public.customers for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "customers_delete_own" on public.customers;
create policy "customers_delete_own"
  on public.customers for delete
  to authenticated
  using (auth.uid() = user_id);

-- materials RLS policies (auth.uid() = user_id)
drop policy if exists "materials_select_own" on public.materials;
create policy "materials_select_own"
  on public.materials for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "materials_insert_own" on public.materials;
create policy "materials_insert_own"
  on public.materials for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "materials_update_own" on public.materials;
create policy "materials_update_own"
  on public.materials for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "materials_delete_own" on public.materials;
create policy "materials_delete_own"
  on public.materials for delete
  to authenticated
  using (auth.uid() = user_id);

-- quotations RLS policies (auth.uid() = user_id + customer ownership check when assigned)
drop policy if exists "quotations_select_own" on public.quotations;
create policy "quotations_select_own"
  on public.quotations for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "quotations_insert_own" on public.quotations;
create policy "quotations_insert_own"
  on public.quotations for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.user_id = auth.uid()
      )
    )
  );

drop policy if exists "quotations_update_own" on public.quotations;
create policy "quotations_update_own"
  on public.quotations for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      customer_id is null
      or exists (
        select 1 from public.customers c
        where c.id = customer_id and c.user_id = auth.uid()
      )
    )
  );

drop policy if exists "quotations_delete_own" on public.quotations;
create policy "quotations_delete_own"
  on public.quotations for delete
  to authenticated
  using (auth.uid() = user_id);

-- quotation_items RLS policies (owned by auth.uid() AND parent quotation_id owned by auth.uid())
drop policy if exists "quotation_items_select_own" on public.quotation_items;
create policy "quotation_items_select_own"
  on public.quotation_items for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.quotations q
      where q.id = quotation_id and q.user_id = auth.uid()
    )
  );

drop policy if exists "quotation_items_insert_own" on public.quotation_items;
create policy "quotation_items_insert_own"
  on public.quotation_items for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.quotations q
      where q.id = quotation_id and q.user_id = auth.uid()
    )
  );

drop policy if exists "quotation_items_update_own" on public.quotation_items;
create policy "quotation_items_update_own"
  on public.quotation_items for update
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.quotations q
      where q.id = quotation_id and q.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.quotations q
      where q.id = quotation_id and q.user_id = auth.uid()
    )
  );

drop policy if exists "quotation_items_delete_own" on public.quotation_items;
create policy "quotation_items_delete_own"
  on public.quotation_items for delete
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.quotations q
      where q.id = quotation_id and q.user_id = auth.uid()
    )
  );

-- calendar_entries RLS policies (strictly scoped to auth.uid() = user_id)
drop policy if exists "calendar_entries_select_own" on public.calendar_entries;
create policy "calendar_entries_select_own"
  on public.calendar_entries for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "calendar_entries_insert_own" on public.calendar_entries;
create policy "calendar_entries_insert_own"
  on public.calendar_entries for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      quotation_id is null
      or exists (
        select 1 from public.quotations q
        where q.id = quotation_id and q.user_id = auth.uid()
      )
    )
  );

drop policy if exists "calendar_entries_update_own" on public.calendar_entries;
create policy "calendar_entries_update_own"
  on public.calendar_entries for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      quotation_id is null
      or exists (
        select 1 from public.quotations q
        where q.id = quotation_id and q.user_id = auth.uid()
      )
    )
  );

drop policy if exists "calendar_entries_delete_own" on public.calendar_entries;
create policy "calendar_entries_delete_own"
  on public.calendar_entries for delete
  to authenticated
  using (auth.uid() = user_id);

-- 9. Explicit privileges for authenticated role (revoke anonymous access)
revoke all on table
  public.company_settings,
  public.customers,
  public.materials,
  public.quotations,
  public.quotation_items,
  public.calendar_entries
from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.company_settings,
  public.customers,
  public.materials,
  public.quotations,
  public.quotation_items,
  public.calendar_entries
to authenticated;

-- Refresh Supabase API schema cache immediately
notify pgrst, 'reload schema';
