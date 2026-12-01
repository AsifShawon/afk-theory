-- Update live Supabase delivery ETAs to reflect print-to-order timelines:
-- 3-4 days inside Dhaka, 4-6 days Dhaka suburbs, and 5-7 days outside Dhaka.
-- Also updates delivery-returns and terms HTML pages if they still show earlier ETAs.
-- Run once in the Supabase SQL editor. Safe to re-run.

update public.site_settings
set delivery_zones = (
  select jsonb_agg(
    case
      when zone->>'name' ~* 'inside\s*dhaka|dhaka\s*(city|metro)' then jsonb_set(zone, '{eta}', '"3-4 days"'::jsonb)
      when zone->>'name' ~* 'suburb|sub-urban|outskirt' then jsonb_set(zone, '{eta}', '"4-6 days"'::jsonb)
      when zone->>'name' ~* 'outside\s*dhaka|all\s*(other|bangladesh)|nationwide' then jsonb_set(zone, '{eta}', '"5-7 days"'::jsonb)
      else zone
    end
  )
  from jsonb_array_elements(delivery_zones) as zone
)
where id = 1
  and jsonb_typeof(delivery_zones) = 'array'
  and jsonb_array_length(delivery_zones) > 0;

update public.site_pages
set html = regexp_replace(
  regexp_replace(
    regexp_replace(
      html,
      '24[–-]48\s*hours?', '3–4 days', 'gi'
    ),
    '2[–-]3\s*days?', '4–6 days', 'gi'
  ),
  '3[–-]5\s*days?', '5–7 days', 'gi'
)
where slug in ('delivery-returns', 'terms');
