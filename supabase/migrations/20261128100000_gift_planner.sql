-- Gift-giving planner (KAM-104): people Kamary buys for, with budgets, and
-- gift ideas that move from idea to given. Separate from her own wishlist:
-- nothing here counts toward wishlist totals or her spending.

create table public.giftees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- e.g. "My family", "Mav's family".
  group_name text check (char_length(group_name) <= 40),
  budget numeric(10,2) check (budget > 0),
  created_at timestamptz not null default now()
);

create table public.gift_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  giftee_id uuid not null references public.giftees(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  price numeric(10,2) check (price >= 0),
  link text check (link ~ '^https?://' and char_length(link) <= 2000),
  notes text check (char_length(notes) <= 500),
  status text not null default 'idea'
    check (status in ('idea', 'bought', 'wrapped', 'given')),
  created_at timestamptz not null default now()
);

create index idx_giftees_user on public.giftees(user_id);
create index idx_gift_ideas_giftee on public.gift_ideas(giftee_id);

alter table public.giftees enable row level security;
alter table public.gift_ideas enable row level security;

create policy "Users manage their own giftees"
  on public.giftees for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- An idea must belong to one of the caller's own people (write policies
-- check what a row points to, ARCHITECTURE.md).
create policy "Users manage their own gift ideas"
  on public.gift_ideas for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.giftees g
      where g.id = giftee_id and g.user_id = auth.uid()
    )
  );
