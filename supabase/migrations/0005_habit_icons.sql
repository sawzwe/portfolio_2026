-- Habits show an icon (a Lucide icon name, see app/utils/icons.ts) instead of an emoji.
alter table public.habits rename column emoji to icon;

update public.habits set icon = case lower(name)
  when 'brush teeth' then 'smile'
  when 'cleanser' then 'droplets'
  when 'moisturizer' then 'droplet'
  when 'sunscreen' then 'sun'
  when 'gua sha' then 'sparkles'
  when 'workout' then 'dumbbell'
  else 'check' end;
