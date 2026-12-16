-- =========================================================================
-- 152: the gym's name is now "Belle's n' Barz" (was "Bells n Barz" /
-- "Bell(e)s n' Barz"). The website and app code were changed in the same
-- commit; this updates the copies of the name that live in the database.
-- Safe to run more than once. Contracts already made from the template
-- are left alone: what a retailer was sent stays as it was sent.
-- =========================================================================

-- Functions whose messages carry the name (door codes, photo wall, ...).
-- Each one is re-created from its own current definition with only the
-- name swapped, so nothing else in them changes.
do $$
declare
  f record;
  def text;
begin
  for f in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (p.prosrc like '%Bells n Barz%' or p.prosrc like '%Bell(e)s n'''' Barz%')
  loop
    def := pg_get_functiondef(f.oid);
    -- inside a function body the name sits in a quoted string, so its
    -- apostrophes are doubled
    def := replace(def, 'Bells n Barz', 'Belle''''s n'''' Barz');
    def := replace(def, 'Bell(e)s n'''' Barz', 'Belle''''s n'''' Barz');
    execute def;
  end loop;
end;
$$;

-- The placeholder wallpaper with the wordmark on it.
update public.app_backdrops
set name = 'Belle''s n'' Barz'
where name in ('Bells n Barz', 'Bell(e)s n'' Barz');

-- Library texts.
update public.library_books
set why = replace(replace(why, 'Bells n Barz', 'Belle''s n'' Barz'), 'Bell(e)s n'' Barz', 'Belle''s n'' Barz'),
    quote = replace(replace(quote, 'Bells n Barz', 'Belle''s n'' Barz'), 'Bell(e)s n'' Barz', 'Belle''s n'' Barz'),
    takeaways = (select coalesce(array_agg(replace(replace(t, 'Bells n Barz', 'Belle''s n'' Barz'), 'Bell(e)s n'' Barz', 'Belle''s n'' Barz') order by i), '{}')
                 from unnest(takeaways) with ordinality as u(t, i)),
    updated_at = now()
where why like '%Bells n Barz%' or why like '%Bell(e)s n'' Barz%'
   or quote like '%Bells n Barz%' or quote like '%Bell(e)s n'' Barz%'
   or array_to_string(takeaways, '|') like '%Bells n Barz%'
   or array_to_string(takeaways, '|') like '%Bell(e)s n'' Barz%';

-- The retailer agreement template (new contracts only).
update public.contract_templates
set body = replace(replace(body, 'Bell(e)s n'' Barz', 'Belle''s n'' Barz'), 'Bells n Barz', 'Belle''s n'' Barz')
where body like '%Bell(e)s n'' Barz%' or body like '%Bells n Barz%';
