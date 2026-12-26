# Shisham Homes Seller Manager

## Repository assessment
This is a static HTML/CSS/JavaScript website with no package.json, server runtime, application framework, checked-in deployment workflow, or existing database/authentication integration. The current source catalogue contains 71 products and the products directory contains 72 individual HTML product pages.

## Supabase setup
1. Create a Supabase project.
2. Run supabase/migrations/202612260001_seller_manager.sql in Supabase SQL Editor.
3. Run supabase/seed.sql to import the existing 71 products. Re-running the seed updates existing published records by stable slug.
4. In Supabase Project Settings > API, add the Project URL and publishable anon key (or legacy anon key) to assets/js/supabase-config.js. These are public browser settings. NEVER add a service-role key or database password.
5. Create the first staff user in Supabase Authentication, copy its Auth UUID, then run: insert into public.admin_profiles(user_id,role) values ('AUTH-USER-UUID','admin'); Create later seller accounts and provision them with role 'seller'. Do not enable public sign-up.
6. Deploy the branch to your hosting provider and open /admin/.
7. Test authentication, CRUD, image upload, RLS policies, price edits, archive, checkout, and public pages before use.

## Security
- Anonymous users can read only published, public, non-archived products.
- Sellers/admins can insert and update; only admins can permanently delete products and manage staff profiles.
- Archive is the default removal and retains the record.
- Product images are public-read; authenticated staff can upload and manage images.
- Browser code contains only the public anon key and relies on Supabase RLS.
- Staff accounts must be provisioned by an administrator.

## Synchronization and SEO
- With Supabase configured, the homepage/category grids and existing static product pages refresh from published database records.
- Existing product file paths are retained in source_path; prices, names, images, descriptions, specs, checkout attributes and Product JSON-LD are refreshed.
- New products use /product-view.html?slug=... with dynamic metadata, related products and Product JSON-LD.
- This repository does not identify its production host/build pipeline. Automatic generation of SEO-first /products/<slug>.html pages and sitemap.xml updates therefore require a host-specific build/rewrite integration. Client-rendered metadata is not equivalent to pre-rendered SEO pages.
- Standalone editorial/price-guide pages containing hand-written prices are not synchronized in this first integration.

## Deployment verification still required
The GitHub connector cannot run browser tests, configure a Supabase project, create Auth users, run live SQL/RLS checks, or deploy the production host. Those setup and integration tests remain necessary. This branch is not production-ready until they pass.
