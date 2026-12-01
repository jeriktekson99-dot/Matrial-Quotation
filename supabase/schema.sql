-- Material Quotation Generator — External Supabase Schema & RLS Setup
-- Run this script once in your Supabase Dashboard -> SQL Editor.

-- 1. Company & PDF Header Settings (singleton row id = 1)
create table if not exists public.company_settings (
  id integer primary key default 1 check (id = 1),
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
  add column if not exists logo_url text not null default '';

-- 2. Saved Customers Directory
create table if not exists public.customers (
  id text primary key,
  name text not null,
  email text not null default '',
  phone text not null default '',
  company text not null default '',
  delivery_address text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Material Catalog
create table if not exists public.materials (
  id text primary key,
  name text not null,
  specs text not null default '',
  unit text not null default 'pcs',
  unit_price numeric(12, 2) not null default 0 check (unit_price >= 0),
  updated_at timestamptz not null default now()
);

-- 4. Quotations (full snapshot of customer details, grouped categories/items, labor, notes & totals)
create table if not exists public.quotations (
  id text primary key,
  quote_number text not null,
  document_title text not null default '',
  issue_date text not null,
  customer_id text references public.customers(id) on delete set null,
  customer_name text not null,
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
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Approved')),
  subtotal numeric(12, 2) not null default 0,
  tax_amount numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes for common sorting and lookups
create index if not exists idx_quotations_updated_at on public.quotations (updated_at desc);
create index if not exists idx_quotations_customer_id on public.quotations (customer_id);
create index if not exists idx_customers_updated_at on public.customers (updated_at desc);
create index if not exists idx_materials_updated_at on public.materials (updated_at desc);

-- Enable Row Level Security (RLS) on all tables
alter table public.company_settings enable row level security;
alter table public.customers enable row level security;
alter table public.materials enable row level security;
alter table public.quotations enable row level security;

-- Authenticated admin staff policies (rejects anonymous/public access)
drop policy if exists "Authenticated staff access company_settings" on public.company_settings;
create policy "Authenticated staff access company_settings"
  on public.company_settings
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated staff access customers" on public.customers;
create policy "Authenticated staff access customers"
  on public.customers
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated staff access materials" on public.materials;
create policy "Authenticated staff access materials"
  on public.materials
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated staff access quotations" on public.quotations;
create policy "Authenticated staff access quotations"
  on public.quotations
  for all
  to authenticated
  using (true)
  with check (true);

-- Explicit privileges for authenticated role
grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.company_settings,
  public.customers,
  public.materials,
  public.quotations
to authenticated;

-- Seed default company profile settings
insert into public.company_settings (
  id,
  name,
  address,
  phone,
  email,
  website,
  tax_id,
  prepared_by_name,
  prepared_by_title
)
values (
  1,
  'Company Name',
  '',
  '',
  'sales@company.ph',
  '',
  'TIN 009-482-119-000',
  'Admin Staff',
  'Sales Engineer'
)
on conflict (id) do nothing;

-- Refresh Supabase API schema cache immediately
notify pgrst, 'reload schema';
