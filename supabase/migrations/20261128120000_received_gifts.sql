-- After Christmas (KAM-106): who a gift came from, and when it was thanked
-- for. Set on items received as gifts (gifted, not purchased). Owner only,
-- through items' existing RLS; givers never see these.

alter table public.items
  add column gift_from text check (char_length(gift_from) <= 60),
  add column thanked_at timestamptz;
