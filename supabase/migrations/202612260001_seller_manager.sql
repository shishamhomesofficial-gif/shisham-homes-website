-- Shisham Homes seller manager schema.
create extension if not exists pgcrypto;
create table if not exists public.admin_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'seller' check(role in ('admin','seller')),
 is_active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 category text not null, brand text, model text, sku text,
 price_npr numeric(12,2) not null check(price_npr>=0),
 compare_at_price_npr numeric(12,2) check(compare_at_price_npr is null or compare_at_price_npr>=0),
 sale_price_npr numeric(12,2) check(sale_price_npr is null or (sale_price_npr>=0 and sale_price_npr<=price_npr)),
 image_url text, gallery text[] not null default '{}', image_alt text,
 short_description text, description text, features text[] not null default '{}',
 specifications jsonb not null default '[]'::jsonb check(jsonb_typeof(specifications)='array'),
 warranty text, delivery text,
 availability text not null default 'unknown' check(availability in ('unknown','in_stock','out_of_stock','preorder')),
 stock_quantity integer check(stock_quantity is null or stock_quantity>=0),
 visibility text not null default 'public' check(visibility in ('public','hidden')),
 is_featured boolean not null default false, tags text[] not null default '{}',
 source_path text,
 status text not null default 'draft' check(status in ('draft','published','archived')),
 archived_at timestamptz, seo_title text, seo_description text,
 updated_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists products_status_visibility_idx on public.products(status,visibility);
create index if not exists products_category_idx on public.products(category);
create index if not exists products_tags_idx on public.products using gin(tags);
create index if not exists products_updated_at_idx on public.products(updated_at desc);
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end; $$;
drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products for each row execute function public.set_updated_at();
create or replace function public.current_admin_role() returns text language sql stable security definer set search_path=public as $$
 select role from public.admin_profiles where user_id=auth.uid() and is_active=true limit 1;
$$;
alter table public.admin_profiles enable row level security;
alter table public.products enable row level security;
drop policy if exists "profiles_read_self_or_admin" on public.admin_profiles;
create policy "profiles_read_self_or_admin" on public.admin_profiles for select to authenticated using(user_id=auth.uid() or public.current_admin_role()='admin');
drop policy if exists "admins_manage_profiles" on public.admin_profiles;
create policy "admins_manage_profiles" on public.admin_profiles for all to authenticated using(public.current_admin_role()='admin') with check(public.current_admin_role()='admin');
drop policy if exists "public_read_published_products" on public.products;
create policy "public_read_published_products" on public.products for select to anon,authenticated using(status='published' and visibility='public' and archived_at is null);
drop policy if exists "staff_read_all_products" on public.products;
create policy "staff_read_all_products" on public.products for select to authenticated using(public.current_admin_role() in ('admin','seller'));
drop policy if exists "staff_insert_products" on public.products;
create policy "staff_insert_products" on public.products for insert to authenticated with check(public.current_admin_role() in ('admin','seller'));
drop policy if exists "staff_update_products" on public.products;
create policy "staff_update_products" on public.products for update to authenticated using(public.current_admin_role() in ('admin','seller')) with check(public.current_admin_role() in ('admin','seller'));
drop policy if exists "admins_delete_products" on public.products;
create policy "admins_delete_products" on public.products for delete to authenticated using(public.current_admin_role()='admin');
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'];
drop policy if exists "public_read_product_images" on storage.objects;
create policy "public_read_product_images" on storage.objects for select to anon,authenticated using(bucket_id='product-images');
drop policy if exists "staff_upload_product_images" on storage.objects;
create policy "staff_upload_product_images" on storage.objects for insert to authenticated with check(bucket_id='product-images' and public.current_admin_role() in ('admin','seller'));
drop policy if exists "staff_update_own_product_images" on storage.objects;
create policy "staff_update_own_product_images" on storage.objects for update to authenticated using(bucket_id='product-images' and (public.current_admin_role()='admin' or owner_id=auth.uid()::text)) with check(bucket_id='product-images' and public.current_admin_role() in ('admin','seller'));
drop policy if exists "staff_delete_product_images" on storage.objects;
create policy "staff_delete_product_images" on storage.objects for delete to authenticated using(bucket_id='product-images' and (public.current_admin_role()='admin' or owner_id=auth.uid()::text));
-- Create staff in Supabase Auth, then provision explicitly:
-- insert into public.admin_profiles(user_id,role) values('AUTH-USER-UUID','admin');
