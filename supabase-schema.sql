-- ============================================================================
-- Shwe Mandalay Grill — Complete Supabase SQL Schema & Initial Seed
-- Run this entire script in your new Supabase Project -> SQL Editor
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. ADMIN ACCOUNTS TABLE (Separated from Customer Accounts)
create table if not exists public.admin_accounts (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  name text not null default 'Aung Thet Htay (Owner)',
  location text not null default 'Mandalay Flagship Branch',
  created_at timestamptz not null default now()
);

-- 2. CUSTOMER ACCOUNTS TABLE
create table if not exists public.app_users (
  id text primary key,
  uid text unique,
  email text not null unique,
  password_hash text not null default '',
  name text not null,
  location text not null default 'Yangon, Myanmar',
  role text not null check (role in ('admin', 'customer')) default 'customer',
  account_tier text not null check (account_tier in ('vip_coupon', 'standard')) default 'standard',
  verified boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. MENU ITEMS TABLE (5 Curated Dishes x 4 Categories = 20 Dishes)
create table if not exists public.menu_items (
  id text primary key,
  name_en text not null,
  name_my text not null,
  description_en text not null default '',
  description_my text not null default '',
  category text not null check (category in ('traditional', 'grill', 'sides', 'drinks')),
  price_mmk integer not null check (price_mmk >= 0),
  image_url text not null default '',
  spice_level text not null check (spice_level in ('mild', 'medium', 'fiery')) default 'mild',
  is_signature boolean not null default false,
  available boolean not null default true
);

-- 4. COUPONS TABLE (Standard & VIP Exclusive Coupons)
create table if not exists public.coupons (
  id text primary key,
  code text not null unique,
  title_en text not null,
  title_my text not null,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value integer not null check (discount_value >= 1),
  min_spend integer not null default 0,
  vip_only boolean not null default false,
  active boolean not null default true,
  usage_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 5. ORDERS TABLE (Customer Orders, Status Updates & Order History)
create table if not exists public.orders (
  id text primary key,
  user_id text not null,
  user_uid text,
  user_email text not null,
  user_name text not null,
  user_location text not null,
  user_tier text not null check (user_tier in ('vip_coupon', 'standard')),
  items jsonb not null default '[]'::jsonb,
  subtotal integer not null default 0,
  discount_amount integer not null default 0,
  total_price integer not null default 0,
  total_quantity integer not null default 1,
  pricing_type text not null check (pricing_type in ('coupon', 'regular')),
  coupon_code text,
  status text not null check (status in ('pending', 'approved', 'rejected', 'preparing', 'delivered')) default 'pending',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. INTEGRATIONS TABLE (AI Agent, Custom API Webhook, Telegram, Google Sheets)
create table if not exists public.integrations (
  id text primary key,
  type text not null check (type in ('telegram', 'google_sheet', 'ai_agent', 'api')),
  name text not null,
  subtitle text not null default '',
  connected boolean not null default false,
  last_sync_at timestamptz,
  config jsonb not null default '{}'::jsonb
);

-- 7. APP SETTINGS TABLE (Theme, Background Preset, Language)
create table if not exists public.app_settings (
  id text primary key,
  restaurant_name_en text not null,
  restaurant_name_my text not null,
  theme text not null check (theme in ('dark', 'light')) default 'dark',
  background_preset text not null default 'midnight_neon',
  custom_background_url text not null default '',
  language text not null check (language in ('en', 'my')) default 'en'
);

-- 8. PERFORMANCE INDEXES (Order History, Menu Category, Coupon Lookup)
create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_user_email on public.orders (lower(user_email));
create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_menu_items_category on public.menu_items (category);
create index if not exists idx_coupons_code on public.coupons (upper(code));

-- 9. ENABLE ROW LEVEL SECURITY (Server Secret Key bypasses RLS; public browser access blocked)
alter table public.admin_accounts enable row level security;
alter table public.app_users enable row level security;
alter table public.menu_items enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.integrations enable row level security;
alter table public.app_settings enable row level security;

-- 10. MASTER ADMIN ACCOUNT SEED
-- Replace 'YOUR_ADMIN_PASSWORD' below with your chosen Admin password before clicking Run
insert into public.admin_accounts (id, email, password_hash, name, location)
values (
  'USR-ADMIN-01',
  'aungthethtay3sandar@gmail.com',
  encode(digest('YOUR_ADMIN_PASSWORD', 'sha256'), 'hex'),
  'Aung Thet Htay (Owner)',
  'Mandalay Flagship Branch'
)
on conflict (email) do update
set password_hash = case
      when excluded.password_hash = encode(digest('YOUR_ADMIN_PASSWORD', 'sha256'), 'hex')
        then public.admin_accounts.password_hash
      else excluded.password_hash
    end,
    name = excluded.name,
    location = excluded.location;

delete from public.app_users where email = 'aungthethtay3sandar@gmail.com';

-- 11. GLOBAL APP SETTINGS SEED
insert into public.app_settings (
  id, restaurant_name_en, restaurant_name_my, theme, background_preset, custom_background_url, language
)
values (
  'global',
  'Shwe Mandalay Grill',
  'ရွှေမန္တလေး မြန်မာ့ရိုးရာနှင့် အကင်',
  'dark',
  'midnight_neon',
  '',
  'en'
)
on conflict (id) do nothing;

-- 12. INTEGRATIONS SEED
insert into public.integrations (id, type, name, subtitle, connected, last_sync_at, config)
values (
  'INT-AI-01',
  'ai_agent',
  'Gemini Accounting Agent',
  'Live Margin, Coupon & Daily Ledger Analyst',
  true,
  now(),
  '{"agentRole":"Restaurant Accounting & Operations Analyst","model":"gemini-4-hydrogen"}'::jsonb
)
on conflict (id) do nothing;

-- 13. DEFAULT COUPONS SEED
insert into public.coupons (id, code, title_en, title_my, discount_type, discount_value, min_spend, vip_only, active, usage_count)
values
  ('CPN-01', 'SHWEVIP20', 'VIP Grill Member 20% Off', 'VIP အဖွဲ့ဝင် ၂၀% လျှော့ဈေး', 'percent', 20, 15000, true, true, 0),
  ('CPN-02', 'GRILL3000', '3,000 MMK Off Charcoal Feast', 'အကင်ပွဲ ၃,၀၀၀ ကျပ် လျှော့ဈေး', 'fixed', 3000, 20000, false, true, 0),
  ('CPN-03', 'WELCOME10', '10% Welcome Dining Coupon', 'ကြိုဆိုမှု ၁၀% လျှော့ဈေးကူပွန်', 'percent', 10, 8000, false, true, 0)
on conflict (id) do nothing;

-- 14. CURATED 20-DISH MENU SEED (Unique Image Per Dish)
insert into public.menu_items (id, name_en, name_my, description_en, description_my, category, price_mmk, image_url, spice_level, is_signature, available)
values
  ('m-01', 'Royal Mandalay Mohinga', 'မန္တလေး မုန့်ဟင်းခါး ရှယ်', 'Slow-simmered catfish & lemongrass broth over rice vermicelli with split-pea fritters, boiled egg, and banana stem.', 'ငါးခူနှင့် စပါးလင်အနှစ်ချက် မုန့်ဟင်းရည်ပူပူတွင် ဘဲဥ၊ ပဲကြော်၊ ငှက်ပျောအူတို့ဖြင့် စုံလင်စွာ ပြင်ဆင်ထားသည်။', 'traditional', 5500, '/src/assets/images/dish_traditional_mohinga_1794755945408.jpg', 'mild', true, true),
  ('m-02', 'Mandalay Meeshay Claypot', 'မန္တလေး မြီးရှည် အိုးကပ်', 'Silky rice noodles tossed in fermented soybean paste, minced pork, garlic oil, and pickled mustard greens.', 'နူးညံ့သော မြီးရှည်ခေါက်ဆွဲကို ပဲငပိအနှစ်၊ ဝက်သားစင်းကော၊ ကြက်သွန်ဖြူဆီချက်၊ မုန်ညင်းချဉ်တို့ဖြင့် နယ်ထားသည်။', 'traditional', 6500, '/src/assets/images/mandalay_meeshay_claypot_1794975564354.jpg', 'medium', true, true),
  ('m-03', 'Ohn No Khao Swe (Coconut Noodles)', 'အုန်းနို့ခေါက်ဆွဲ', 'Velvety coconut chicken curry broth with egg noodles, crispy noodle strips, red shallots, and lime.', 'အုန်းနို့စစ်စစ်နှင့် ကြက်သားဆီသတ်ဟင်းရည်တွင် ကြက်သွန်နီ၊ ခေါက်ဆွဲကြော်၊ သံပရာသီးတို့ဖြင့် တွဲဖက်သုံးဆောင်နိုင်သည်။', 'traditional', 6000, '/src/assets/images/coconut_chicken_noodles_1794975564085.jpg', 'mild', false, true),
  ('m-05', 'Braised Pork Curry (Wet Tha Hin)', 'မြန်မာ့ရိုးရာ ဝက်သားနီချက်', 'Caramelized dark soy and palm sugar pork belly slow-braised with pickled mango and fragrant garlic.', 'ဝက်သုံးထပ်သားကို ထန်းလျက်၊ ပဲငံပြာရည်အနောက်၊ သရက်သီးသနပ်တို့ဖြင့် အိစက်နေအောင် ဆီပြန်ချက်ထားသည်။', 'traditional', 11500, '/src/assets/images/braised_pork_curry_1794975565358.jpg', 'mild', true, true),
  ('m-06', 'Royal Danbauk Chicken Biryani', 'ရွှေမန္တလေး ကြက်သားဒံပေါက်', 'Saffron-infused basmati rice baked with spiced chicken thigh, cashews, raisins, and fresh mint raita.', 'မဆလာမွှေးမွှေး၊ သီဟိုဠ်စေ့၊ စပျစ်ခြောက်နှင့် ဆီသတ်ထားသော ကြက်ပေါင်သားတို့ကို အထူးနှပ်ထားသော ဒံပေါက်။', 'traditional', 12500, '/src/assets/images/danbauk_chicken_biryani_1794975566447.jpg', 'medium', true, true),

  ('m-10', 'Charcoal Mala Whole Seabass', 'မီးသွေးကင် မာလာ ကကတစ်ငါးကင်', 'Whole butterflied seabass roasted over glowing hardwood charcoal, basted in Sichuan-Myanmar chili herb oil.', 'ကကတစ်ငါးအကောင်လိုက်ကို မီးသွေးမီးဖြင့် အရသာစိမ့်ဝင်အောင်ကင်ပြီး မာလာဟင်းခတ်အမွှေးအကြိုင်ဆီ လောင်းထားသည်။', 'grill', 24500, '/src/assets/images/mala_grilled_seabass_1794975566062.jpg', 'fiery', true, true),
  ('m-11', 'Honey-Glazed Pork Belly Skewers', 'ပျားရည်စိမ် ဝက်သုံးထပ်သားကင်', 'Thick-cut smoky pork belly skewers caramelized with wildflower honey, toasted sesame, and charred scallions.', 'ဝက်သုံးထပ်သားတုံးထူထူများကို တောပျားရည်၊ နှမ်းလှော်၊ ကြက်သွန်မြိတ်တို့ဖြင့် မီးသွေးကင်ထားသည်။', 'grill', 9500, '/src/assets/images/dish_charcoal_grill_1794755955559.jpg', 'mild', true, true),
  ('m-12', 'Spiced Beef Satay & Tamarind Dip', 'အမဲသားတုတ်ထိုးကင်နှင့် မန်ကျည်းချဉ်ဆော့စ်', 'Char-grilled marinated sirloin skewers brushed with lemongrass butter and roasted tamarind chili sauce.', 'စပါးလင်နှင့် နှပ်ထားသော အမဲသားကင်တုတ်ထိုးများကို မန်ကျည်းချဉ်ငရုတ်ဆော့စ်ဖြင့် တွဲဖက်ထားသည်။', 'grill', 11000, '/src/assets/images/spiced_beef_satay_1794975566060.jpg', 'medium', true, true),
  ('m-13', 'Lemongrass Charcoal Half Chicken', 'စပါးလင် ကြက်တစ်ခြမ်းကင်', '24-hour turmeric and lemongrass brined half chicken roasted crisp over hardwood embers.', 'နနွင်းနှင့် စပါးလင် ၂၄ နာရီနှပ်ထားသော ကြက်တစ်ခြမ်းကို အပေါ်ယံကြွပ်ရွပြီး အတွင်းသားနူးအိအောင် ကင်ထားသည်။', 'grill', 14500, '/src/assets/images/lemongrass_half_chicken_1794975566959.jpg', 'mild', false, true),
  ('m-14', 'Charred River Prawns with Garlic Butter', 'ထောပတ်ကြက်သွန်ဖြူ ရေချိုပုစွန်ကင်', 'Jumbo butterflied river prawns grilled over embers with roasted garlic herb butter and lime.', 'ရေချိုပုစွန်ထုပ်ကြီးများကို ထောပတ်၊ ကြက်သွန်ဖြူ၊ သံပရာရည်တို့ဖြင့် မီးသွေးကင်ထားသည်။', 'grill', 22000, '/src/assets/images/garlic_river_prawns_1794975568005.jpg', 'mild', true, true),

  ('m-20', 'Signature Lahpet Thoke (Tea Leaf Salad)', 'လက်ဖက်သုပ် ရှယ်', 'Aged fermented green tea leaves tossed with crunchy broad beans, peanuts, toasted sesame, tomato, and garlic.', 'နှစ်ချို့လက်ဖက်ညွန့်ကို ပဲကြော်စုံ၊ မြေပဲ၊ နှမ်းလှော်၊ ခရမ်းချဉ်သီး၊ ကြက်သွန်ဖြူကြော်တို့ဖြင့် သုပ်ထားသည်။', 'sides', 5500, '/src/assets/images/dish_tea_leaf_salad_1794755969419.jpg', 'medium', true, true),
  ('m-21', 'Ginger & Roasted Bean Salad (Gyin Thoke)', 'ချင်းသုပ် စစ်စစ်', 'Shredded pickled young ginger with crunchy roasted chickpeas, peanuts, sesame oil, and fresh lime.', 'ချင်းနုနုကို ပဲပုပ်စေ့ကြော်၊ မြေပဲ၊ နှမ်းဆီစစ်စစ်၊ သံပရာရည်တို့ဖြင့် ခံတွင်းတွေ့ဖွယ် သုပ်ထားသည်။', 'sides', 5000, '/src/assets/images/burmese_ginger_salad_1794975569101.jpg', 'mild', false, true),
  ('m-22', 'Crispy Shan Chickpea Tofu Fries', 'ရှမ်းတို့ဟူးကြော် ကြွပ်ကြွပ်', 'Golden fried Shan tofu batons with tangy tamarind coriander dipping sauce.', 'အပေါ်ယံကြွပ်ရွပြီး အတွင်းသားနူးညံ့သော ရှမ်းတို့ဟူးကြော်ကို မန်ကျည်းချဉ်ဆော့စ်ဖြင့် တည်ခင်းသည်။', 'sides', 4800, '/src/assets/images/shan_tofu_fries_1794975568626.jpg', 'mild', false, true),
  ('m-23', 'Balachaung & Garlic Fried Rice', 'ဘာလချောင်ကြော် ထမင်းကြော်', 'Fragrant jasmine rice wok-tossed with crispy shrimp balachaung, shallots, egg, and spring onion.', 'ပုစွန်ခြောက်ဘာလချောင်ကြော် မွှေးမွှေးနှင့် ကြက်ဥ၊ ကြက်သွန်မြိတ်တို့ဖြင့် ကြော်ထားသော ထမင်းကြော်။', 'sides', 6500, '/src/assets/images/balachaung_fried_rice_1794975569668.jpg', 'medium', false, true),
  ('m-24', 'Pennywort & Crushed Peanut Salad', 'မြင်းခွာရွက်သုပ်', 'Fresh pennywort leaves dressed with pounded peanuts, crispy shallots, dried shrimp powder, and lime.', 'လတ်ဆတ်သော မြင်းခွာရွက်ကို မြေပဲထောင်း၊ ပုစွန်ခြောက်မှုန့်၊ ကြက်သွန်နီကြော်တို့ဖြင့် သုပ်ထားသည်။', 'sides', 4500, '/src/assets/images/pennywort_peanut_salad_1794975570409.jpg', 'mild', false, true),

  ('m-26', 'Iced Burmese Royal Milk Tea', 'မြန်မာ့ရိုးရာ လက်ဖက်ရည်အေး ရှယ်', 'Strong Assam-Shan black tea brewed rich and swirled with condensed and evaporated milk over ice.', 'ရှမ်းလက်ဖက်ခြောက်စစ်စစ်ကို နို့ဆီ၊ နို့စိမ်းအချိုးကျဖျော်စပ်ထားသော လက်ဖက်ရည်အေး။', 'drinks', 3500, '/src/assets/images/dish_burmese_milk_tea_1794755980508.jpg', 'mild', true, true),
  ('m-27', 'Royal Rose Falooda Dessert', 'နှင်းဆီ ဖာလူဒါ ရှယ်', 'Chilled rose milk layered with vermicelli jelly, basil seeds, vanilla custard, and coconut ice cream.', 'နှင်းဆီနံ့မွှေးမွှေး နို့အေးတွင် ကျောက်ကျော၊ ပင်ပွား၊ ပူတင်းနှင့် အုန်းသီးရေခဲမုန့်တို့ ထည့်ထားသည်။', 'drinks', 5500, '/src/assets/images/royal_rose_falooda_1794975570275.jpg', 'mild', true, true),
  ('m-28', 'Palm Sugar Sago & Coconut Cream', 'ထန်းလျက် သာကူနှင့် အုန်းနို့', 'Translucent sago pearls simmered in caramelized Myanmar palm jaggery topped with salted coconut cream.', 'ထန်းလျက်အနှစ်ရည်မွှေးမွှေးနှင့် ချက်ထားသော သာကူပူတင်းပေါ်တွင် အုန်းနို့ဆမ်းထားသော အချိုပွဲ။', 'drinks', 4200, '/src/assets/images/palm_sago_coconut_1794975571318.jpg', 'mild', false, true),
  ('m-29', 'Fresh Cane Sugar & Calamansi Cooler', 'ကြံရည်နှင့် သံပုရာအေး', 'Cold-pressed golden sugarcane juice brightened with crushed calamansi lime and garden mint.', 'လတ်ဆတ်သော ကြံရည်ချိုအေးအေးကို သံပရာသီးစိမ်းနှင့် ပူဒီနာရွက်ထည့်၍ ဖျော်စပ်ထားသည်။', 'drinks', 3200, '/src/assets/images/cane_calamansi_cooler_1794975571289.jpg', 'mild', false, true),
  ('m-30', 'Roasted Tamarind & Ginger Soda', 'မန်ကျည်းချဉ် ချင်းဖျော်ရည်ဆိုဒါ', 'Sparkling smoky tamarind reduction balanced with fresh ginger syrup and a salted plum rim.', 'မန်ကျည်းမှည့်အနှစ်နှင့် ချင်းရည်ကို ဆိုဒါဖြင့် ရောစပ်ထားသော လန်းဆန်းဖွယ် ဖျော်ရည်။', 'drinks', 3800, '/src/assets/images/tamarind_ginger_soda_1794975572090.jpg', 'mild', false, true)
on conflict (id) do nothing;
