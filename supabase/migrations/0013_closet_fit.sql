-- Closet: leg shape for trousers/jeans/shorts, and how widths were measured.
alter table public.closet_items
  add column if not exists cut text check (cut in ('straight', 'wide', 'bootcut', 'tapered', 'baggy', 'slim')),
  -- Widths (chest, waist, thigh...) measured lying flat from fold to fold, i.e. half the way round.
  add column if not exists fold_to_fold boolean not null default true;
