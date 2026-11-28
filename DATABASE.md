# Database

Postgres via Supabase. Multi-tenant, enforced with Row Level Security. Auth is handled by Supabase's built-in `auth.users`; we extend it with a `profiles` table.

## Entity Overview

```
auth.users (Supabase-managed)
  └── profiles (1:1)
categories (system defaults + user custom)
  └── item_types (1:many, required FK to categories)
        └── items (many, required FK to item_types)
wishlists (user-owned)
  └── wishlist_items (join table: wishlists <-> items)
notifications (user-owned; created by a trigger on items price checks)
notification_settings (1:1 with user) · push_subscriptions (per device)
item_claims (0..1 per item; a gift-giver's claim from a share page, KAM-77)
```

## SQL — Schema Setup

```sql
-- ============================================================
-- PROFILES
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create a profile row when a new user signs up
create function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ============================================================
-- CATEGORIES
-- ============================================================
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- null = system default
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.categories enable row level security;

create policy "View system categories and own categories"
  on public.categories for select
  using (is_system = true or user_id = auth.uid());

create policy "Insert own categories"
  on public.categories for insert
  with check (user_id = auth.uid() and is_system = false);

create policy "Update own non-system categories"
  on public.categories for update
  using (user_id = auth.uid() and is_system = false);

create policy "Delete own non-system categories"
  on public.categories for delete
  using (user_id = auth.uid() and is_system = false);


-- ============================================================
-- ITEM TYPES
-- ============================================================
create table public.item_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- null = system default
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.item_types enable row level security;

create policy "View system item types and own item types"
  on public.item_types for select
  using (is_system = true or user_id = auth.uid());

-- Writes may only reference a category the caller can see (system or
-- their own): see is_visible_category below (migration 20261108230000).
create policy "Insert own item types"
  on public.item_types for insert
  with check (
    user_id = auth.uid() and is_system = false
    and public.is_visible_category(category_id)
  );

create policy "Update own non-system item types"
  on public.item_types for update
  using (user_id = auth.uid() and is_system = false)
  with check (
    user_id = auth.uid() and is_system = false
    and public.is_visible_category(category_id)
  );

create policy "Delete own non-system item types"
  on public.item_types for delete
  using (user_id = auth.uid() and is_system = false);


-- ============================================================
-- ITEMS
-- ============================================================
create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  image_url text,
  link text,
  price numeric(10,2),
  sale_price numeric(10,2),
  discount_percent numeric(5,2) generated always as (
    case
      when price is not null and sale_price is not null and price > 0
        then round(((price - sale_price) / price) * 100, 2)
      else null
    end
  ) stored,
  interest_level smallint check (interest_level between 1 and 5),
  purchased boolean not null default false,
  purchased_date timestamptz,
  gifted boolean not null default false,
  notes text,
  store_brand text,
  item_type_id uuid not null references public.item_types(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.items enable row level security;

-- An item may only use an item type the caller can see (system or own).
create policy "Users manage their own items"
  on public.items for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and public.is_visible_item_type(item_type_id)
  );

-- Keep purchased_date in sync with the purchased checkbox
create function public.sync_purchased_date()
returns trigger as $$
begin
  if new.purchased = true and old.purchased = false then
    new.purchased_date := now();
  elsif new.purchased = false and old.purchased = true then
    new.purchased_date := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$ language plpgsql;

create trigger trg_sync_purchased_date
  before update on public.items
  for each row execute procedure public.sync_purchased_date();

create index idx_items_user_id on public.items(user_id);
create index idx_items_item_type_id on public.items(item_type_id);
create index idx_items_purchased on public.items(user_id, purchased);
create index idx_items_gifted on public.items(user_id, gifted);


-- ============================================================
-- WISHLISTS
-- ============================================================
create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  share_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.wishlists enable row level security;

create policy "Users manage their own wishlists"
  on public.wishlists for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());


-- ============================================================
-- WISHLIST_ITEMS (join table)
-- ============================================================
create table public.wishlist_items (
  wishlist_id uuid not null references public.wishlists(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (wishlist_id, item_id)
);

alter table public.wishlist_items enable row level security;

-- Both sides of the join must belong to the caller. Checking only the
-- wishlist would let a user attach someone else's item (by UUID) to their own
-- list, which get_shared_wishlist() (SECURITY DEFINER) would then expose
-- publicly. Fixed in migration 20261019200000_wishlist_items_item_ownership.
create policy "Users manage wishlist_items for their own wishlists and items"
  on public.wishlist_items for all
  using (
    exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = auth.uid())
    and exists (select 1 from public.items i where i.id = item_id and i.user_id = auth.uid())
  );


-- ============================================================
-- PUBLIC SHARING (no-login read access via token)
-- ============================================================
-- LEFT JOIN so an empty (or all-purchased) list still returns one row with
-- null item columns — distinguishable from an invalid token. Purchased/gifted
-- items are hidden: the page is for gift-givers. search_path pinned per
-- Supabase's SECURITY DEFINER guidance. (Migration 20261019210000.)
create function public.get_shared_wishlist(token uuid)
returns table (
  wishlist_name text,
  item_id uuid,
  title text,
  image_url text,
  link text,
  price numeric,
  sale_price numeric,
  notes text,
  store_brand text
) as $$
  select
    w.name,
    i.id,
    i.title,
    i.image_url,
    i.link,
    i.price,
    i.sale_price,
    i.notes,
    i.store_brand
  from public.wishlists w
  left join (
    public.wishlist_items wi
    join public.items i
      on i.id = wi.item_id and not i.purchased and not i.gifted
  ) on wi.wishlist_id = w.id
  where w.share_token = token
  order by wi.added_at desc nulls last;
$$ language sql security definer stable set search_path = '';

-- Exposed deliberately via a SECURITY DEFINER function rather than opening
-- table-level anon SELECT policies — keeps the "no login to view" feature
-- from becoming a broader data leak surface.
grant execute on function public.get_shared_wishlist(uuid) to anon;
```

## SQL — Custom Taxonomy Hardening (migration `20261108230000`)

```sql
-- "Visible" = a system row, or one owned by the caller. Used by the item_types
-- and items write policies above so nobody can reference another user's
-- custom category/type (which would leak its name and, via ON DELETE
-- RESTRICT, block its owner from deleting it).
create function public.is_visible_category(category uuid) returns boolean ...
create function public.is_visible_item_type(item_type uuid) returns boolean ...

-- Case-insensitive duplicate names: a category/item type can't share a name
-- (ignoring case) with any system row or the same user's own rows. Raises
-- unique_violation (23505), which the app turns into "You already have a …".
create function public.reject_duplicate_taxonomy_name() returns trigger ...
create trigger categories_reject_duplicate_name
  before insert or update of name, user_id on public.categories ...
create trigger item_types_reject_duplicate_name
  before insert or update of name, user_id on public.item_types ...
```

See the migration file for full bodies.

## SQL — Price Checks (migration `20261109000000`, KAM-43)

```sql
alter table public.items add column price_checked_at timestamptz;

-- One row per price check (manual "Check price" or the hourly job). status
-- 'unreadable' rows have null prices. Base for V4 price-drop alerts.
create table public.item_price_checks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  checked_at timestamptz not null default now(),
  status text not null check (status in ('ok', 'unreadable')),
  price numeric(10,2),
  sale_price numeric(10,2)
);
-- RLS: select own rows; insert only for your own items (via the function).

-- The single write path for any price check (SECURITY INVOKER): logs history,
-- stamps price_checked_at, updates price/sale_price only if a price was read
-- (never wipes a known price); a sale price that isn't lower ends the sale.
create function public.record_price_check(p_item_id uuid, p_price numeric, p_sale_price numeric) ...

-- Hourly pg_cron job → pg_net POST to the daily-price-check Edge Function,
-- reading the URL and shared secret from Vault ('project_url',
-- 'price_check_cron_secret'). A no-op until those Vault secrets exist.
select cron.schedule('daily-price-checks', '23 * * * *', $$ ... $$);
```

## SQL — Merge Item Types (migration `20261109010000`, KAM-44)

```sql
-- Merge one of your own item types into another (system or own): moves your
-- items to the target, then deletes the source, in one transaction.
-- SECURITY INVOKER; returns the number of items moved. Errors:
--   22023 merging a type into itself; 42501 source isn't your own custom
--   type, or target isn't visible to you.
create function public.merge_item_type(p_source uuid, p_target uuid) returns integer ...
```

Bulk "change type" needs no SQL: it's a plain `update items set item_type_id`
under the existing items RLS (own items only, visible types only).

## SQL — Index (migration `20261109020000`, KAM-45)

```sql
-- wishlist_items' PK (wishlist_id, item_id) can't serve item_id-only lookups:
-- the cascade on item delete and "which lists is this item on".
create index if not exists idx_wishlist_items_item_id on public.wishlist_items(item_id);
```

## SQL — Closet (migration `20261109030000`, KAM-47)

```sql
-- Pieces you already own, added straight to the closet, live in `items` too
-- (so outfits can reference any closet piece) but with source = 'closet'.
-- lib/db listItems() returns only source = 'wishlist', so closet-only pieces
-- never reach the wishlist tabs or any total.
alter table public.items
  add column source text not null default 'wishlist'
  check (source in ('wishlist', 'closet'));
create index idx_items_user_source on public.items(user_id, source);
```

## SQL — Outfits (migration `20261109040000`, KAM-48)

````sql
create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  photo_url text,              -- optional outfit photo, in item-images/<user>/
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- RLS: own rows only.

create table public.outfit_items (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (outfit_id, item_id)
);
create index idx_outfit_items_item on public.outfit_items(item_id);
-- RLS: the outfit must be yours; writes also require the item to be yours.
-- The app additionally only accepts closet pieces (lib/closet.ts).

## SQL — Favorite Stores (migration `20261109050000`, KAM-49)

```sql
-- Stores aren't a table: they're items.store_brand, matched case-insensitively
-- (lib/stores.ts storeKey). This only records the ones you starred.
create table public.favorite_stores (
  user_id uuid not null references auth.users(id) on delete cascade,
  store_key text not null check (store_key = lower(btrim(store_key)) and store_key <> ''),
  display_name text not null,
  sale_url text check (sale_url is null or sale_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  primary key (user_id, store_key)
);
-- RLS: own rows only.
```

## SQL — Notifications (migration `20261109060000`, KAM-54)

```sql
-- Per-user alert preferences; no row = defaults (both on, 10%).
create table public.notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  price_drops boolean not null default true,
  store_sales boolean not null default true,
  min_drop_percent integer not null default 10 check (min_drop_percent between 1 and 90),
  updated_at timestamptz not null default now()
);

-- One row per device with push turned on. endpoint is unique: a device
-- belongs to whoever enabled push on it last (save_push_subscription).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- The alerts. Created only by the notify_price_change() trigger.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('price_drop', 'store_sale')),
  item_id uuid references public.items(id) on delete cascade,
  store_key text,
  price numeric(10,2),          -- new effective price, for de-duplication
  title text not null,
  body text not null,
  url text not null check (url like '/%'),  -- app-relative only
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz         -- set by the daily digest
);
```

- **RLS:** settings — own rows, all operations. Subscriptions — select/delete own; saved only via `save_push_subscription()` (SECURITY DEFINER: it removes the same endpoint from a previous account on a shared device). Notifications — select/delete own; **no insert policy**, and update is column-granted to `read_at` only.
- **`notify_price_change()`** (SECURITY DEFINER trigger, `after update ... on items`, only when `price_checked_at` changed — i.e. a price check, never a manual edit). Active wishlist items only. Rules:
  - `price_drop`: effective price (sale price, else price) fell by ≥ `min_drop_percent`. Not repeated for the same item within 7 days unless lower than the last alert.
  - `store_sale`: a sale started (`sale_price` null → set) on an item whose store is a favorite. At most one per store per 7 days.
- **Cron `daily-push-digest`** at 17:00 UTC calls the `send-push-digest` Edge Function (same Vault secrets as the price-check job).

## SQL — Onboarding (migration `20261109070000`, KAM-46)

```sql
alter table public.profiles add column onboarding_dismissed_at timestamptz;
-- profiles' update policy gains an explicit WITH CHECK (auth.uid() = id).
```

## SQL — Share Page Hides Notes (migration `20261109080000`, KAM-38)

`get_shared_wishlist()` keeps its signature but always returns `notes` as null: the owner's notes are private (decided Nov 9, 2026). **Superseded by `20261128080000` (KAM-101):** `wishlists.show_notes boolean not null default true`, and `get_shared_wishlist()` returns notes when the list's `show_notes` is on.

## SQL — Gift Claims (migration `20261127000000`, KAM-77)

Givers on a public share page can claim an item ("I'm getting this") so nobody doubles up. Givers have no account: a random `claimer_key` kept in an httpOnly `cubby_giver` cookie (path `/share`) identifies "this browser", so it can undo its own claims.

```sql
create table public.item_claims (
  item_id uuid primary key references public.items(id) on delete cascade, -- one claim per item
  user_id uuid not null references auth.users(id) on delete cascade,     -- the item's owner (RLS)
  wishlist_id uuid references public.wishlists(id) on delete set null,   -- list it was claimed from
  claimer_name text check (char_length(claimer_name) between 1 and 40),
  claimer_key uuid not null,
  created_at timestamptz not null default now()
);
alter table public.profiles add column show_claims boolean not null default false;
```

- **RLS:** owners may `select` claims on their own items, but only `item_id, user_id, wishlist_id, claimer_name, created_at` (column grant; `claimer_key` is never readable). No insert/update/delete policies, and `anon` has no table access.
- **Writes only through SECURITY DEFINER functions** that require the list's `share_token` (same sanctioned bypass as `get_shared_wishlist`):
  - `claim_shared_item(token, item_id, claimer_key, name)` → `claimed | mine | taken | limit | owner | not_found`. The item must be visible on that list (not purchased or gifted). The primary key settles races (`on conflict do nothing` → `taken`). A browser can hold at most 25 claims. The signed-in owner gets `owner` and can't claim.
  - `unclaim_shared_item(token, item_id, claimer_key)`: only the claiming browser can undo.
  - `get_shared_claims(token, claimer_key)` → `{owner, claims: [{item_id, mine}]}`, never names or keys. For the signed-in owner with `show_claims` off it returns no claims, so previewing your own list can't spoil a surprise.
- A claim goes away with its item (cascade). Purchased or gifted items drop off the share page, and their claim stays for the owner's record.

## SQL — Share Page Sizes and Most Wanted (migration `20261128000000`, KAM-78, KAM-80)

```sql
alter table public.profiles add column sizes jsonb not null default '{}'
  check (jsonb_typeof(sizes) = 'object' and pg_column_size(sizes) < 2000);
alter table public.wishlists add column show_sizes boolean not null default true;
```

- `sizes` keys: `tops, bottoms, dresses, shoes, rings, bras, other`, validated in `src/lib/sizes.ts` (20 chars each, 80 for `other`). Own row only, via profiles' existing RLS.
- `get_shared_list_extras(token)` (SECURITY DEFINER, token-gated like `get_shared_wishlist`) → `{sizes | null, items: [{item_id, item_type, category, most_wanted}]}` for the list's visible items. `sizes` is null when the list has `show_sizes` off. Only `most_wanted` (interest = 5) is shared; other interest levels stay private.

## SQL — Target Price Alerts (migration `20261128010000`, KAM-81)

```sql
alter table public.items add column target_price numeric(10,2) check (target_price > 0);
-- notifications.kind now allows 'target_price' too.
```

`notify_price_change()` gains one rule, checked first: when the effective price **crosses** `target_price` (above it or unknown before the check, at or below it after), it creates a `target_price` alert ("Sneakers hit your target price", "Now $65.00 (your target: $70.00)."). It fires once per crossing, and again only after the price goes back above and drops again. When it fires, the `price_drop` rule is skipped for that check, so one change never makes two alerts. It isn't tied to the price-drop setting, since setting a target is the opt-in. Store-sale alerts are unchanged.

## SQL — Occasion Dates (migration `20261128020000`, KAM-79)

```sql
alter table public.wishlists add column occasion_date date, add column reminded_for date;
alter table public.notifications add column wishlist_id uuid references public.wishlists(id) on delete cascade;
-- notifications.kind now also allows 'occasion'.
```

- `create_occasion_reminders(p_today date default current_date)` (SECURITY DEFINER, not executable by app roles) creates one `occasion` alert ("Birthday is in 21 days", linking to the list) for each list whose `occasion_date` is between today and 21 days out and whose `reminded_for` differs, then sets `reminded_for`. A changed date gets a new reminder. pg_cron runs it daily at **16:00 UTC**, an hour before the 17:00 push digest.
- `get_shared_list_extras()` also returns `occasion_date` for the share page's countdown.

## SQL — Return Windows (migration `20261128030000`, KAM-83)

```sql
alter table public.items add column return_by date, add column return_reminded_for date;
-- notifications.kind now also allows 'return_by'.
```

- `sync_purchased_date()` now also clears `return_by` and `return_reminded_for` when an item is un-purchased. **Mark returned** is just `purchased = false`: the item goes back to the wishlist, `purchased_date` clears, and it leaves spending totals.
- `create_return_reminders(p_today)` (SECURITY DEFINER, not executable by app roles) creates one `return_by` alert ("Last chance to return Sneakers", "The return window closes in 3 days.") per return date, once it's 3 days away or closer. It runs daily via pg_cron at 16:00 UTC, before the 17:00 digest.

## SQL — Monthly Budget (migration `20261128040000`, KAM-84)

```sql
alter table public.profiles add column monthly_budget numeric(10,2) check (monthly_budget > 0);
alter table public.notification_settings add column budget_alerts boolean not null default true;
-- notifications.kind now also allows 'budget'.
```

Trigger `items_notify_budget` (after `update of purchased`, when an item becomes purchased) runs `notify_budget()`: it sums this **UTC** month's spending (purchased wishlist items at the price paid, as Totals does). If this purchase crossed 100% or 80% of the budget, it creates one `budget` alert for the highest threshold crossed, at most once per threshold per month (`price` stores 80 or 100 for that check). It's skipped when there's no budget or `budget_alerts` is off.

## SQL — Item Wears (migration `20261128050000`, KAM-85)

```sql
create table public.item_wears (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null, -- logged from an outfit
  worn_at timestamptz not null default now()
);
```

- One row per wear, so undo is exact and per-year counts are a simple filter (Year in Cubby).
- RLS: select and delete own rows. Insert requires owning the item, and the outfit if one is given (write policies check what a row points to).
- `log_outfit_wear(outfit_id)` and `undo_outfit_wear(outfit_id)` are SECURITY INVOKER, so RLS still applies. They log one wear per piece in the outfit, and remove the outfit's most recent batch (same outfit, same `worn_at`).

## SQL — Cooling-off Check-in (migration `20261128060000`, KAM-82)

```sql
alter table public.items add column archived_at timestamptz, add column kept_at timestamptz;
alter table public.profiles add column checkin_dismissed_at timestamptz;
alter table public.notification_settings add column cooling_off boolean not null default true;
```

- **Archived** items (`archived_at` set) are left out of `listItems()` (wishlist, Totals, Stores, Year in Cubby) and the daily price check. Archiving also deletes the item's `wishlist_items` rows, so share pages never show it, and restoring doesn't put it back on lists. Only active items (not purchased or gifted) can be archived.
- `kept_at`: the last **Keep**. Kept items aren't asked about again for 90 days. Restoring also sets it.
- Existing RLS on items, wishlist_items and profiles covers all of it. No new policies.

## SQL — Stock Tracking (migration `20261128070000`, KAM-75)

```sql
alter table public.items add column in_stock boolean, add column stock_size text;
alter table public.item_price_checks add column in_stock boolean;
-- notifications.kind now also allows 'back_in_stock'.
```

- `record_price_check(item, price, sale_price, p_in_stock default null, p_stock_size default null)` replaces the 3-argument version. Callers sending only prices still work. A readable page sets `in_stock`/`stock_size` to what it said (null = the page doesn't say). An unreadable page leaves them alone.
- `notify_price_change()` gains **back in stock**: `in_stock` went false → true on a check, for the same `stock_size`, so a changed size in the notes isn't a restock. It creates "<title> is back in stock" / "Available again in size M." `get_shared_list_extras()` also returns each item's `in_stock` and `stock_size`, so share pages can say "Sold out in M".

## SQL — Looking For (migration `20261128090000`, KAM-102)

```sql
create table public.looking_for (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  notes text check (char_length(notes) <= 500),
  budget numeric(10,2) check (budget > 0),
  item_type_id uuid references public.item_types(id) on delete set null,
  found_item_id uuid references public.items(id) on delete set null,  -- "Found it"
  found_at timestamptz,
  created_at timestamptz not null default now()
);
```

RLS: own rows only for select, insert, update and delete. Insert and update also require that `item_type_id` is a type the owner can see, and that `found_item_id` is the owner's own item. Separate from `items`, so entries never reach totals, price checks or spending.

## SQL — Gift Planner (migration `20261128100000`, KAM-104)

```sql
create table public.giftees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,            -- 1–60 chars
  group_name text,               -- e.g. "My family", ≤ 40
  budget numeric(10,2) check (budget > 0),
  created_at timestamptz not null default now()
);
create table public.gift_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  giftee_id uuid not null references public.giftees(id) on delete cascade,
  title text not null,           -- 1–120 chars
  price numeric(10,2) check (price >= 0),
  link text,                     -- http(s) only
  notes text,                    -- ≤ 500
  status text not null default 'idea' check (status in ('idea','bought','wrapped','given')),
  created_at timestamptz not null default now()
);
```

RLS: owners manage their own rows. A gift idea's `giftee_id` must be one of the owner's own people. Separate from `items`, so nothing here reaches the wishlist, totals or spending.

## SQL — Looking For on Share Pages (migration `20261128110000`, KAM-105)

`wishlists.show_looking_for boolean not null default false`. `get_shared_list_extras()` adds `looking_for`: the owner's **open** entries (title, budget, notes), only when the list has `show_looking_for` on. Found entries are never shared.

## SQL — Received Gifts (migration `20261128120000`, KAM-106)

```sql
alter table public.items
  add column gift_from text check (char_length(gift_from) <= 60),  -- who gave it
  add column thanked_at timestamptz;                                -- thank-you sent
```

Set on gifts received (gifted, not purchased) through the What I got page. Owner only, via items' RLS. "Got it" on a claim sets `gifted = true` and `gift_from` to the claimer's name, and leaves `purchased` alone. Claims are read through the owner's column-limited `item_claims` access (never `claimer_key`).

## SQL — Seed Data (Default Taxonomy)

```sql
-- Categories (system defaults)
insert into public.categories (name, is_system) values
  ('Clothing', true),
  ('Shoes', true),
  ('Technology', true),
  ('Beauty', true),
  ('Misc', true);

-- Item Types (system defaults), mapped to their category
insert into public.item_types (name, is_system, category_id)
select name, true, (select id from public.categories where name = category_name)
from (values
  ('Short Sleeve Blouses & Tops', 'Clothing'),
  ('Long Sleeve Blouses & Tops', 'Clothing'),
  ('Long Sleeve Sweaters', 'Clothing'),
  ('Short Sleeve Sweaters', 'Clothing'),
  ('Sports Bras', 'Clothing'),
  ('Short Sleeve Active Tops', 'Clothing'),
  ('Long Sleeve Active Tops', 'Clothing'),
  ('Pajama Tops & Bottoms', 'Clothing'),
  ('Lounge Tops & Bottoms', 'Clothing'),
  ('Lounge Underwear', 'Clothing'),
  ('Gym Pants', 'Clothing'),
  ('Gym Tops', 'Clothing'),
  ('Jackets & Coats', 'Clothing'),
  ('Active Jackets', 'Clothing'),
  ('Skincare', 'Beauty'),
  ('Makeup', 'Beauty'),
  ('Bodycare', 'Beauty'),
  ('Haircare', 'Beauty'),
  ('Technology', 'Technology'),
  ('Flats', 'Shoes'),
  ('Boots', 'Shoes'),
  ('Sneakers', 'Shoes'),
  ('Loafers/Clogs', 'Shoes'),
  ('Earrings', 'Misc'),
  ('Bracelets', 'Misc'),
  ('Necklaces', 'Misc'),
  ('Jewelry', 'Misc'),
  ('Misc', 'Misc')
) as t(name, category_name);
```

## Local Setup

- Schema lives in `supabase/migrations/`; seed data lives in `supabase/seed.sql`. Both are applied to the project referenced in `supabase/config.toml` (project ref `xwytdthyipotuutlgkzq`).
- `npm run db:migrate` — pushes pending migrations to the linked project (`supabase db push --linked`).
- `npm run db:seed` — (re-)runs the default taxonomy seed against the linked project.
- Both commands need a Supabase personal access token available as `SUPABASE_ACCESS_TOKEN` in the shell environment (from supabase.com/dashboard/account/tokens) — it's not stored in the repo or persisted to disk.
- App-level Supabase URL/keys live in `.env.local` (gitignored, never committed).

## Notes on Design Choices

- **`discount_percent` is a generated column**, not something the app has to remember to keep in sync — it's always mathematically correct from `price`/`sale_price`.
- **`purchased_date` sync happens in a trigger**, matching the original requirement exactly: toggling `purchased` on sets the date, toggling it off clears it — this logic lives in the database, not scattered across app code.
- **`item_type_id` is required and `category` is never stored on `items`** — category is always derived via `item_types.category_id`, so it's structurally impossible for an item's category to drift out of sync with its item type.
- **System rows use `user_id IS NULL`** rather than a separate "admin" table — every user is the admin of their own custom taxonomy, which matches the multi-tenant model in `ARCHITECTURE.md`.
- **Sharing uses a `SECURITY DEFINER` function**, not a public RLS policy on the base tables — anonymous access is scoped exactly to "give me the token, get back only that wishlist's items," nothing broader.

## Future Tables (not built in V1 — noted so the design isn't blocked later)

- `closets` (V2) — references `items.id` for purchased items plus new standalone photo rows
- `outfits` / `outfit_items` (V2)
- `favorite_stores` (V2) — built (KAM-49)
- `notifications` (V4) — built (KAM-54)
````
