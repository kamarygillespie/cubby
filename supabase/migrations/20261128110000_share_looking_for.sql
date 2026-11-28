-- "Looking for" ideas on share pages (KAM-105): a list can show its owner's
-- open Looking for entries to givers ("a small table lamp, up to $60"), for
-- people who'd rather pick something themselves. Off by default.

alter table public.wishlists
  add column show_looking_for boolean not null default false;

-- Same function as 20261128070000, plus the entries when the list shows them.
create or replace function public.get_shared_list_extras(token uuid)
returns jsonb as $$
  select jsonb_build_object(
    'sizes', case when w.show_sizes then p.sizes end,
    'occasion_date', w.occasion_date,
    -- The owner's open Looking for entries, when the list shares them.
    'looking_for', case when w.show_looking_for then coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', lf.title, 'budget', lf.budget, 'notes', lf.notes
      ) order by lf.created_at)
      from public.looking_for lf
      where lf.user_id = w.user_id and lf.found_at is null
    ), '[]'::jsonb) end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item_id', i.id,
        'item_type', t.name,
        'category', c.name,
        'most_wanted', coalesce(i.interest_level, 0) = 5,
        'in_stock', i.in_stock,
        'stock_size', i.stock_size
      ))
      from public.wishlist_items wi
      join public.items i
        on i.id = wi.item_id and not i.purchased and not i.gifted
      join public.item_types t on t.id = i.item_type_id
      join public.categories c on c.id = t.category_id
      where wi.wishlist_id = w.id
    ), '[]'::jsonb)
  )
  from public.wishlists w
  left join public.profiles p on p.id = w.user_id
  where w.share_token = token;
$$ language sql security definer stable set search_path = '';
