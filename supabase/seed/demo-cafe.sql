-- Demo café shown on the home page ("Voir la démo"). Idempotent: run again to reset its menu,
-- tables and website. Not a migration — run it per environment (Supabase SQL editor / MCP) after
-- `node --env-file=.env.local scripts/seed-demo-cafe.mjs` has created the owner account.
--
-- Settings (edit here per environment): slug and the owner account's e-mail.
do $$
declare
  v_slug text := 'demo';
  v_owner_email text := 'demo-owner@example.test';
  u uuid;
  c uuid;
  cat uuid;
  a uuid;
  r record;
  item record;
  i int;
  tag_popular uuid; tag_new uuid; tag_veg uuid;
begin
  select id into u from auth.users where email = v_owner_email;
  if u is null then raise exception 'demo owner % not found: run scripts/seed-demo-cafe.mjs first', v_owner_email; end if;

  /* Café */
  select id into c from public.cafes where slug = v_slug;
  if c is null then
    insert into public.cafes (slug, name, status, country_code, city, address, currency, timezone, default_locale, locales,
                              theme, terms_version, dpa_version, agreed_at, created_by, accepting_orders, latitude, longitude,
                              menu_mode, menu_display, opening_hours, phone, contact_email)
    values (v_slug, 'Café Serbi', 'active', 'TN', 'Tunis', 'Avenue Habib Bourguiba', 'TND', 'Africa/Tunis', 'fr', array['fr','ar','en'],
            '{"seed":"#7a4a2a"}', 'demo', 'demo', now(), u, false, 36.8008, 10.1866, 'menu_only', 'book',
            (select jsonb_agg(jsonb_build_object('closed', false, 'open', case when g >= 5 then '08:00' else '07:00' end,
                                                 'close', case when g >= 5 then '23:30' else '22:00' end) order by g)
               from generate_series(0, 6) g),
            '+21670000000', null)
    returning id into c;
    insert into public.cafe_members (cafe_id, user_id, role) values (c, u, 'owner');
  else
    update public.cafes set status = 'active', menu_mode = 'menu_only', menu_display = 'book', accepting_orders = false
     where id = c;
  end if;

  select id into tag_popular from public.menu_tags where cafe_id = c and key = 'popular';
  select id into tag_new from public.menu_tags where cafe_id = c and key = 'new';
  select id into tag_veg from public.menu_tags where cafe_id = c and key = 'vegetarian';

  /* Menu (replaced on every run; orders keep their own copies of names and prices) */
  delete from public.menu_items where cafe_id = c;
  delete from public.menu_categories where cafe_id = c;
  for r in
    select * from (values
      (0, 'Cafés', 'coffee', '{"ar":{"name":"القهوة"},"en":{"name":"Coffee"}}'::jsonb),
      (1, 'Thés', 'emoji_food_beverage', '{"ar":{"name":"الشاي"},"en":{"name":"Tea"}}'::jsonb),
      (2, 'Boissons fraîches', 'local_drink', '{"ar":{"name":"مشروبات باردة"},"en":{"name":"Cold drinks"}}'::jsonb),
      (3, 'Douceurs', 'bakery_dining', '{"ar":{"name":"الحلويات"},"en":{"name":"Pastries"}}'::jsonb)
    ) v(pos, name, icon, i18n)
  loop
    insert into public.menu_categories (cafe_id, name, icon, i18n, sort_order, is_visible)
    values (c, r.name, r.icon, r.i18n, r.pos, true) returning id into cat;
    i := 0;
    for item in
      select * from (values
        (0, 'Espresso', 'Notre mélange maison, torréfié à Tunis.', 2.5, '{"ar":{"name":"إسبريسو","description":"خلطتنا الخاصة، محمّصة في تونس."},"en":{"name":"Espresso","description":"Our house blend, roasted in Tunis."}}', 'popular', true),
        (0, 'Café direct', 'Espresso allongé de lait chaud, à la tunisienne.', 3, '{"ar":{"name":"قهوة ديريكت","description":"إسبريسو مع حليب ساخن على الطريقة التونسية."},"en":{"name":"Café direct","description":"Espresso with hot milk, Tunisian style."}}', null, false),
        (0, 'Cappuccino', 'Espresso, lait mousseux et une pointe de cacao.', 4.5, '{"ar":{"name":"كابتشينو","description":"إسبريسو وحليب رغوي ورشة كاكاو."},"en":{"name":"Cappuccino","description":"Espresso, frothy milk and a hint of cocoa."}}', 'popular', true),
        (0, 'Café turc', 'Préparé à la zezwa, servi avec un verre d''eau.', 3.5, '{"ar":{"name":"قهوة تركية","description":"تُحضَّر في الززوة وتُقدَّم مع كأس ماء."},"en":{"name":"Turkish coffee","description":"Brewed in a zezwa, served with a glass of water."}}', null, false),
        (1, 'Thé à la menthe', 'Thé vert et menthe fraîche.', 2.5, '{"ar":{"name":"شاي بالنعناع","description":"شاي أخضر ونعناع طازج."},"en":{"name":"Mint tea","description":"Green tea and fresh mint."}}', 'popular', false),
        (1, 'Thé aux pignons', 'Le classique tunisien, servi avec des pignons.', 5, '{"ar":{"name":"شاي بالبوفريوة","description":"الكلاسيكية التونسية مع البوفريوة."},"en":{"name":"Pine nut tea","description":"The Tunisian classic, served with pine nuts."}}', 'new', true),
        (2, 'Citronnade', 'Citron pressé, eau de fleur d''oranger.', 4, '{"ar":{"name":"عصير ليمون","description":"ليمون معصور وماء الزهر."},"en":{"name":"Lemonade","description":"Fresh lemon and orange blossom water."}}', 'vegetarian', false),
        (2, 'Jus de fraise', 'Fraises fraîches, mixées minute.', 6, '{"ar":{"name":"عصير فراولة","description":"فراولة طازجة تُخفق عند الطلب."},"en":{"name":"Strawberry juice","description":"Fresh strawberries, blended to order."}}', null, false),
        (2, 'Jus d''orange', 'Oranges maltaises pressées.', 5, '{"ar":{"name":"عصير برتقال","description":"برتقال مالطي معصور."},"en":{"name":"Orange juice","description":"Freshly squeezed Maltese oranges."}}', null, false),
        (3, 'Croissant pur beurre', 'Cuit chaque matin.', 2, '{"ar":{"name":"كرواسون بالزبدة","description":"يُخبز كل صباح."},"en":{"name":"Butter croissant","description":"Baked every morning."}}', null, false),
        (3, 'Makroudh', 'Semoule, dattes et miel.', 1.5, '{"ar":{"name":"مقروض","description":"سميد وتمر وعسل."},"en":{"name":"Makroudh","description":"Semolina, dates and honey."}}', 'vegetarian', true),
        (3, 'Baklawa', 'Feuilles fines, amandes et sirop.', 3, '{"ar":{"name":"بقلاوة","description":"رقائق رقيقة ولوز وقطر."},"en":{"name":"Baklava","description":"Thin layers, almonds and syrup."}}', 'popular', false)
      ) v(cat_pos, name, description, price, i18n, tag, featured)
      where v.cat_pos = r.pos
    loop
      insert into public.menu_items (cafe_id, category_id, name, description, price, i18n, sort_order, is_available,
                                     is_visible, is_featured, tag_ids)
      values (c, cat, item.name, item.description, item.price, item.i18n::jsonb, i, true, true, item.featured,
              case item.tag when 'popular' then array[tag_popular] when 'new' then array[tag_new]
                            when 'vegetarian' then array[tag_veg] else '{}'::uuid[] end);
      i := i + 1;
    end loop;
  end loop;

  /* Floor: one room with 6 tables (QR codes are created by the tables trigger) */
  if not exists (select 1 from public.cafe_areas where cafe_id = c) then
    insert into public.cafe_areas (cafe_id, name, sort_order, width_m, depth_m) values (c, 'Salle', 0, 10, 7) returning id into a;
    insert into public.cafe_tables (cafe_id, area_id, label, seats, shape, x, y)
    select c, a, 'T' || g, case when g % 3 = 0 then 4 else 2 end, case when g % 2 = 0 then 'round' else 'square' end,
           1.5 + ((g - 1) % 3) * 3, 1.5 + ((g - 1) / 3) * 3
      from generate_series(1, 6) g;
  end if;

  /* Website (published) */
  insert into public.cafe_websites (cafe_id, draft, published, draft_updated_at, published_at, updated_by)
  select c, doc, doc, now(), now(), u from (select jsonb_build_object(
    'version', 1,
    'hero', jsonb_build_object(
      'badge', 'Café de démo',
      'title', 'Bienvenue au Café Serbi',
      'subtitle', 'Découvrez le menu en français, arabe ou anglais — scannez, choisissez, savourez.',
      'image', null,
      'highlights', jsonb_build_array(
        jsonb_build_object('icon', 'qr_code_scanner', 'label', 'Menu par QR code'),
        jsonb_build_object('icon', 'local_cafe', 'label', 'Torréfié à Tunis'),
        jsonb_build_object('icon', 'wifi', 'label', 'Wi-Fi gratuit'),
        jsonb_build_object('icon', 'deck', 'label', 'Terrasse'))),
    'sections', jsonb_build_array(
      jsonb_build_object('type', 'specialties', 'enabled', true, 'title', 'Nos spécialités', 'text', 'Les incontournables de la maison.'),
      jsonb_build_object('type', 'story', 'enabled', true, 'title', 'Notre histoire',
        'text', 'Le Café Serbi est un café de démonstration : il montre ce que vos clients verront avec Serbi — un menu clair, traduit, toujours à jour.',
        'image', null, 'quote', '', 'quoteAuthor', '',
        'points', jsonb_build_array(
          jsonb_build_object('title', 'Fait maison', 'text', 'Pâtisseries cuites chaque matin.'),
          jsonb_build_object('title', 'Local', 'text', 'Café torréfié à Tunis.')))),
    'i18n', jsonb_build_object(
      'ar', jsonb_build_object('hero.badge', 'مقهى العرض', 'hero.title', 'مرحبًا بكم في مقهى Serbi',
        'hero.subtitle', 'اكتشف القائمة بالعربية أو الفرنسية أو الإنجليزية — امسح، اختر، استمتع.',
        'sections.specialties.title', 'أطباقنا المميزة', 'sections.story.title', 'قصتنا'),
      'en', jsonb_build_object('hero.badge', 'Demo café', 'hero.title', 'Welcome to Café Serbi',
        'hero.subtitle', 'Browse the menu in French, Arabic or English — scan, choose, enjoy.',
        'sections.specialties.title', 'Our specialities', 'sections.story.title', 'Our story'))) doc) w
  on conflict (cafe_id) do update
    set draft = excluded.draft, published = excluded.published, draft_updated_at = now(), published_at = now();

  raise notice 'demo café % ready (%)', v_slug, c;
end $$;
