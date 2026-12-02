import type { AppSettings, Coupon, IntegrationNode, MenuItem, PaymentConfig, UserGuideConfig } from '../types.ts';

export const MASTER_ADMIN_EMAIL = 'aungthethtay3sandar@gmail.com';

const IMG_MOHINGA = '/src/assets/images/dish_traditional_mohinga_1794755945408.jpg';
const IMG_MEESHAY = '/src/assets/images/mandalay_meeshay_claypot_1794975564354.jpg';
const IMG_OHN_NO = '/src/assets/images/coconut_chicken_noodles_1794975564085.jpg';
const IMG_PORK_CURRY = '/src/assets/images/braised_pork_curry_1794975565358.jpg';
const IMG_DANBAUK = '/src/assets/images/danbauk_chicken_biryani_1794975566447.jpg';

const IMG_MALA_SEABASS = '/src/assets/images/mala_grilled_seabass_1794975566062.jpg';
const IMG_GRILL = '/src/assets/images/dish_charcoal_grill_1794755955559.jpg';
const IMG_BEEF_SATAY = '/src/assets/images/spiced_beef_satay_1794975566060.jpg';
const IMG_HALF_CHICKEN = '/src/assets/images/lemongrass_half_chicken_1794975566959.jpg';
const IMG_RIVER_PRAWNS = '/src/assets/images/garlic_river_prawns_1794975568005.jpg';

const IMG_SALAD = '/src/assets/images/dish_tea_leaf_salad_1794755969419.jpg';
const IMG_GINGER_SALAD = '/src/assets/images/burmese_ginger_salad_1794975569101.jpg';
const IMG_SHAN_TOFU = '/src/assets/images/shan_tofu_fries_1794975568626.jpg';
const IMG_BALACHAUNG_RICE = '/src/assets/images/balachaung_fried_rice_1794975569668.jpg';
const IMG_PENNYWORT = '/src/assets/images/pennywort_peanut_salad_1794975570409.jpg';

const IMG_DRINK = '/src/assets/images/dish_burmese_milk_tea_1794755980508.jpg';
const IMG_FALOODA = '/src/assets/images/royal_rose_falooda_1794975570275.jpg';
const IMG_PALM_SAGO = '/src/assets/images/palm_sago_coconut_1794975571318.jpg';
const IMG_CANE_COOLER = '/src/assets/images/cane_calamansi_cooler_1794975571289.jpg';
const IMG_TAMARIND_SODA = '/src/assets/images/tamarind_ginger_soda_1794975572090.jpg';

export const INITIAL_MENU_30: MenuItem[] = [
  {
    id: 'm-01',
    nameEn: 'Royal Mandalay Mohinga',
    nameMy: 'မန္တလေး မုန့်ဟင်းခါး ရှယ်',
    descriptionEn:
      'Slow-simmered catfish & lemongrass broth over rice vermicelli with split-pea fritters, boiled egg, and banana stem.',
    descriptionMy:
      'ငါးခူနှင့် စပါးလင်အနှစ်ချက် မုန့်ဟင်းရည်ပူပူတွင် ဘဲဥ၊ ပဲကြော်၊ ငှက်ပျောအူတို့ဖြင့် စုံလင်စွာ ပြင်ဆင်ထားသည်။',
    category: 'traditional',
    priceMmk: 5500,
    imageUrl: IMG_MOHINGA,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-02',
    nameEn: 'Mandalay Meeshay Claypot',
    nameMy: 'မန္တလေး မြီးရှည် အိုးကပ်',
    descriptionEn:
      'Silky rice noodles tossed in fermented soybean paste, minced pork, garlic oil, and pickled mustard greens.',
    descriptionMy:
      'နူးညံ့သော မြီးရှည်ခေါက်ဆွဲကို ပဲငပိအနှစ်၊ ဝက်သားစင်းကော၊ ကြက်သွန်ဖြူဆီချက်၊ မုန်ညင်းချဉ်တို့ဖြင့် နယ်ထားသည်။',
    category: 'traditional',
    priceMmk: 6500,
    imageUrl: IMG_MEESHAY,
    spiceLevel: 'medium',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-03',
    nameEn: 'Ohn No Khao Swe (Coconut Noodles)',
    nameMy: 'အုန်းနို့ခေါက်ဆွဲ',
    descriptionEn:
      'Velvety coconut chicken curry broth with egg noodles, crispy noodle strips, red shallots, and lime.',
    descriptionMy:
      'အုန်းနို့စစ်စစ်နှင့် ကြက်သားဆီသတ်ဟင်းရည်တွင် ကြက်သွန်နီ၊ ခေါက်ဆွဲကြော်၊ သံပရာသီးတို့ဖြင့် တွဲဖက်သုံးဆောင်နိုင်သည်။',
    category: 'traditional',
    priceMmk: 6000,
    imageUrl: IMG_OHN_NO,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-05',
    nameEn: 'Braised Pork Curry (Wet Tha Hin)',
    nameMy: 'မြန်မာ့ရိုးရာ ဝက်သားနီချက်',
    descriptionEn:
      'Caramelized dark soy and palm sugar pork belly slow-braised with pickled mango and fragrant garlic.',
    descriptionMy:
      'ဝက်သုံးထပ်သားကို ထန်းလျက်၊ ပဲငံပြာရည်အနောက်၊ သရက်သီးသနပ်တို့ဖြင့် အိစက်နေအောင် ဆီပြန်ချက်ထားသည်။',
    category: 'traditional',
    priceMmk: 11500,
    imageUrl: IMG_PORK_CURRY,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-06',
    nameEn: 'Royal Danbauk Chicken Biryani',
    nameMy: 'ရွှေမန္တလေး ကြက်သားဒံပေါက်',
    descriptionEn:
      'Saffron-infused basmati rice baked with spiced chicken thigh, cashews, raisins, and fresh mint raita.',
    descriptionMy:
      'မဆလာမွှေးမွှေး၊ သီဟိုဠ်စေ့၊ စပျစ်ခြောက်နှင့် ဆီသတ်ထားသော ကြက်ပေါင်သားတို့ကို အထူးနှပ်ထားသော ဒံပေါက်။',
    category: 'traditional',
    priceMmk: 12500,
    imageUrl: IMG_DANBAUK,
    spiceLevel: 'medium',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-10',
    nameEn: 'Charcoal Mala Whole Seabass',
    nameMy: 'မီးသွေးကင် မာလာ ကကတစ်ငါးကင်',
    descriptionEn:
      'Whole butterflied seabass roasted over glowing hardwood charcoal, basted in Sichuan-Myanmar chili herb oil.',
    descriptionMy:
      'ကကတစ်ငါးအကောင်လိုက်ကို မီးသွေးမီးဖြင့် အရသာစိမ့်ဝင်အောင်ကင်ပြီး မာလာဟင်းခတ်အမွှေးအကြိုင်ဆီ လောင်းထားသည်။',
    category: 'grill',
    priceMmk: 24500,
    imageUrl: IMG_MALA_SEABASS,
    spiceLevel: 'fiery',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-11',
    nameEn: 'Honey-Glazed Pork Belly Skewers',
    nameMy: 'ပျားရည်စိမ် ဝက်သုံးထပ်သားကင်',
    descriptionEn:
      'Thick-cut smoky pork belly skewers caramelized with wildflower honey, toasted sesame, and charred scallions.',
    descriptionMy:
      'ဝက်သုံးထပ်သားတုံးထူထူများကို တောပျားရည်၊ နှမ်းလှော်၊ ကြက်သွန်မြိတ်တို့ဖြင့် မီးသွေးကင်ထားသည်။',
    category: 'grill',
    priceMmk: 9500,
    imageUrl: IMG_GRILL,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-12',
    nameEn: 'Spiced Beef Satay & Tamarind Dip',
    nameMy: 'အမဲသားတုတ်ထိုးကင်နှင့် မန်ကျည်းချဉ်ဆော့စ်',
    descriptionEn:
      'Char-grilled marinated sirloin skewers brushed with lemongrass butter and roasted tamarind chili sauce.',
    descriptionMy:
      'စပါးလင်နှင့် နှပ်ထားသော အမဲသားကင်တုတ်ထိုးများကို မန်ကျည်းချဉ်ငရုတ်ဆော့စ်ဖြင့် တွဲဖက်ထားသည်။',
    category: 'grill',
    priceMmk: 11000,
    imageUrl: IMG_BEEF_SATAY,
    spiceLevel: 'medium',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-13',
    nameEn: 'Lemongrass Charcoal Half Chicken',
    nameMy: 'စပါးလင် ကြက်တစ်ခြမ်းကင်',
    descriptionEn:
      '24-hour turmeric and lemongrass brined half chicken roasted crisp over hardwood embers.',
    descriptionMy:
      'နနွင်းနှင့် စပါးလင် ၂၄ နာရီနှပ်ထားသော ကြက်တစ်ခြမ်းကို အပေါ်ယံကြွပ်ရွပြီး အတွင်းသားနူးအိအောင် ကင်ထားသည်။',
    category: 'grill',
    priceMmk: 14500,
    imageUrl: IMG_HALF_CHICKEN,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-14',
    nameEn: 'Charred River Prawns with Garlic Butter',
    nameMy: 'ထောပတ်ကြက်သွန်ဖြူ ရေချိုပုစွန်ကင်',
    descriptionEn:
      'Jumbo butterflied river prawns grilled over embers with roasted garlic herb butter and lime.',
    descriptionMy:
      'ရေချိုပုစွန်ထုပ်ကြီးများကို ထောပတ်၊ ကြက်သွန်ဖြူ၊ သံပရာရည်တို့ဖြင့် မီးသွေးကင်ထားသည်။',
    category: 'grill',
    priceMmk: 22000,
    imageUrl: IMG_RIVER_PRAWNS,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-20',
    nameEn: 'Signature Lahpet Thoke (Tea Leaf Salad)',
    nameMy: 'လက်ဖက်သုပ် ရှယ်',
    descriptionEn:
      'Aged fermented green tea leaves tossed with crunchy broad beans, peanuts, toasted sesame, tomato, and garlic.',
    descriptionMy:
      'နှစ်ချို့လက်ဖက်ညွန့်ကို ပဲကြော်စုံ၊ မြေပဲ၊ နှမ်းလှော်၊ ခရမ်းချဉ်သီး၊ ကြက်သွန်ဖြူကြော်တို့ဖြင့် သုပ်ထားသည်။',
    category: 'sides',
    priceMmk: 5500,
    imageUrl: IMG_SALAD,
    spiceLevel: 'medium',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-21',
    nameEn: 'Ginger & Roasted Bean Salad (Gyin Thoke)',
    nameMy: 'ချင်းသုပ် စစ်စစ်',
    descriptionEn:
      'Shredded pickled young ginger with crunchy roasted chickpeas, peanuts, sesame oil, and fresh lime.',
    descriptionMy:
      'ချင်းနုနုကို ပဲပုပ်စေ့ကြော်၊ မြေပဲ၊ နှမ်းဆီစစ်စစ်၊ သံပရာရည်တို့ဖြင့် ခံတွင်းတွေ့ဖွယ် သုပ်ထားသည်။',
    category: 'sides',
    priceMmk: 5000,
    imageUrl: IMG_GINGER_SALAD,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-22',
    nameEn: 'Crispy Shan Chickpea Tofu Fries',
    nameMy: 'ရှမ်းတို့ဟူးကြော် ကြွပ်ကြွပ်',
    descriptionEn: 'Golden fried Shan tofu batons with tangy tamarind coriander dipping sauce.',
    descriptionMy:
      'အပေါ်ယံကြွပ်ရွပြီး အတွင်းသားနူးညံ့သော ရှမ်းတို့ဟူးကြော်ကို မန်ကျည်းချဉ်ဆော့စ်ဖြင့် တည်ခင်းသည်။',
    category: 'sides',
    priceMmk: 4800,
    imageUrl: IMG_SHAN_TOFU,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-23',
    nameEn: 'Balachaung & Garlic Fried Rice',
    nameMy: 'ဘာလချောင်ကြော် ထမင်းကြော်',
    descriptionEn:
      'Fragrant jasmine rice wok-tossed with crispy shrimp balachaung, shallots, egg, and spring onion.',
    descriptionMy:
      'ပုစွန်ခြောက်ဘာလချောင်ကြော် မွှေးမွှေးနှင့် ကြက်ဥ၊ ကြက်သွန်မြိတ်တို့ဖြင့် ကြော်ထားသော ထမင်းကြော်။',
    category: 'sides',
    priceMmk: 6500,
    imageUrl: IMG_BALACHAUNG_RICE,
    spiceLevel: 'medium',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-24',
    nameEn: 'Pennywort & Crushed Peanut Salad',
    nameMy: 'မြင်းခွာရွက်သုပ်',
    descriptionEn:
      'Fresh pennywort leaves dressed with pounded peanuts, crispy shallots, dried shrimp powder, and lime.',
    descriptionMy:
      'လတ်ဆတ်သော မြင်းခွာရွက်ကို မြေပဲထောင်း၊ ပုစွန်ခြောက်မှုန့်၊ ကြက်သွန်နီကြော်တို့ဖြင့် သုပ်ထားသည်။',
    category: 'sides',
    priceMmk: 4500,
    imageUrl: IMG_PENNYWORT,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-26',
    nameEn: 'Iced Burmese Royal Milk Tea',
    nameMy: 'မြန်မာ့ရိုးရာ လက်ဖက်ရည်အေး ရှယ်',
    descriptionEn:
      'Strong Assam-Shan black tea brewed rich and swirled with condensed and evaporated milk over ice.',
    descriptionMy:
      'ရှမ်းလက်ဖက်ခြောက်စစ်စစ်ကို နို့ဆီ၊ နို့စိမ်းအချိုးကျဖျော်စပ်ထားသော လက်ဖက်ရည်အေး။',
    category: 'drinks',
    priceMmk: 3500,
    imageUrl: IMG_DRINK,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-27',
    nameEn: 'Royal Rose Falooda Dessert',
    nameMy: 'နှင်းဆီ ဖာလူဒါ ရှယ်',
    descriptionEn:
      'Chilled rose milk layered with vermicelli jelly, basil seeds, vanilla custard, and coconut ice cream.',
    descriptionMy:
      'နှင်းဆီနံ့မွှေးမွှေး နို့အေးတွင် ကျောက်ကျော၊ ပင်ပွား၊ ပူတင်းနှင့် အုန်းသီးရေခဲမုန့်တို့ ထည့်ထားသည်။',
    category: 'drinks',
    priceMmk: 5500,
    imageUrl: IMG_FALOODA,
    spiceLevel: 'mild',
    isSignature: true,
    available: true,
  },
  {
    id: 'm-28',
    nameEn: 'Palm Sugar Sago & Coconut Cream',
    nameMy: 'ထန်းလျက် သာကူနှင့် အုန်းနို့',
    descriptionEn:
      'Translucent sago pearls simmered in caramelized Myanmar palm jaggery topped with salted coconut cream.',
    descriptionMy:
      'ထန်းလျက်အနှစ်ရည်မွှေးမွှေးနှင့် ချက်ထားသော သာကူပူတင်းပေါ်တွင် အုန်းနို့ဆမ်းထားသော အချိုပွဲ။',
    category: 'drinks',
    priceMmk: 4200,
    imageUrl: IMG_PALM_SAGO,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-29',
    nameEn: 'Fresh Cane Sugar & Calamansi Cooler',
    nameMy: 'ကြံရည်နှင့် သံပုရာအေး',
    descriptionEn:
      'Cold-pressed golden sugarcane juice brightened with crushed calamansi lime and garden mint.',
    descriptionMy:
      'လတ်ဆတ်သော ကြံရည်ချိုအေးအေးကို သံပရာသီးစိမ်းနှင့် ပူဒီနာရွက်ထည့်၍ ဖျော်စပ်ထားသည်။',
    category: 'drinks',
    priceMmk: 3200,
    imageUrl: IMG_CANE_COOLER,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
  {
    id: 'm-30',
    nameEn: 'Roasted Tamarind & Ginger Soda',
    nameMy: 'မန်ကျည်းချဉ် ချင်းဖျော်ရည်ဆိုဒါ',
    descriptionEn:
      'Sparkling smoky tamarind reduction balanced with fresh ginger syrup and a salted plum rim.',
    descriptionMy:
      'မန်ကျည်းမှည့်အနှစ်နှင့် ချင်းရည်ကို ဆိုဒါဖြင့် ရောစပ်ထားသော လန်းဆန်းဖွယ် ဖျော်ရည်။',
    category: 'drinks',
    priceMmk: 3800,
    imageUrl: IMG_TAMARIND_SODA,
    spiceLevel: 'mild',
    isSignature: false,
    available: true,
  },
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'CPN-01',
    code: 'SHWEVIP20',
    titleEn: 'VIP Grill Member 20% Off',
    titleMy: 'VIP အဖွဲ့ဝင် ၂၀% လျှော့ဈေး',
    discountType: 'percent',
    discountValue: 20,
    minSpend: 15000,
    vipOnly: true,
    active: true,
    usageCount: 0,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'CPN-02',
    code: 'GRILL3000',
    titleEn: '3,000 MMK Off Charcoal Feast',
    titleMy: 'အကင်ပွဲ ၃,၀၀၀ ကျပ် လျှော့ဈေး',
    discountType: 'fixed',
    discountValue: 3000,
    minSpend: 20000,
    vipOnly: false,
    active: true,
    usageCount: 0,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'CPN-03',
    code: 'WELCOME10',
    titleEn: '10% Welcome Dining Coupon',
    titleMy: 'ကြိုဆိုမှု ၁၀% လျှော့ဈေးကူပွန်',
    discountType: 'percent',
    discountValue: 10,
    minSpend: 8000,
    vipOnly: false,
    active: true,
    usageCount: 0,
    createdAt: new Date().toISOString(),
  },
];

export const INITIAL_INTEGRATIONS: IntegrationNode[] = [
  {
    id: 'INT-AI-01',
    type: 'ai_agent',
    name: 'Gemini Accounting Agent',
    subtitle: 'Live Margin, Coupon & Daily Ledger Analyst',
    connected: true,
    lastSyncAt: new Date().toISOString(),
    config: {
      agentRole: 'Restaurant Accounting & Operations Analyst',
      model: 'gemini-4-hydrogen',
    },
  },
  {
    id: 'INT-TG-01',
    type: 'telegram',
    name: 'Telegram Order Bot',
    subtitle: 'Configure Bot Token & Chat ID for live alerts',
    connected: false,
    lastSyncAt: null,
    config: {
      botToken: '',
      chatId: '',
    },
  },
  {
    id: 'INT-GS-01',
    type: 'google_sheet',
    name: 'Google Sheets Ledger',
    subtitle: 'OAuth Spreadsheet Sync or Apps Script Webhook',
    connected: false,
    lastSyncAt: null,
    config: {
      spreadsheetId: '',
      sheetTab: 'Orders',
      webhookUrl: '',
    },
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  restaurantNameEn: 'Shwe Mandalay Grill',
  restaurantNameMy: 'ရွှေမန္တလေး မြန်မာ့ရိုးရာနှင့် အကင်',
  theme: 'dark',
  backgroundPreset: 'midnight_neon',
  customBackgroundUrl: '',
  language: 'en',
};

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  cashOnDelivery: true,
  requireDeposit: false,
  depositAmount: 5000,
  methods: [],
};

export const DEFAULT_USER_GUIDE_CONFIG: UserGuideConfig = {
  enabled: true,
  botNameEn: 'Shwe Mandalay Guide Bot',
  botNameMy: 'ရွှေမန္တလေး အသုံးပြုနည်း Bot',
  welcomeMessageEn:
    'Mingalaba! 👋 Welcome to Shwe Mandalay Grill.\nTap any question button below to get an instant step-by-step reply.',
  welcomeMessageMy:
    'မင်္ဂလာပါခင်ဗျာ 👋 ရွှေမန္တလေး စားသောက်ဆိုင်မှ ကြိုဆိုပါတယ်။\nသိလိုသည့်အကြောင်းအရာကို အောက်ပါခလုတ်များမှ နှိပ်၍ ချက်ချင်းမေးမြန်းနိုင်ပါတယ်။',
  fallbackMessageEn:
    'Please tap one of the quick-question buttons below for an instant guide, or sign in to place an order.',
  fallbackMessageMy:
    'အောက်ပါ မေးခွန်းခလုတ်များထဲမှ တစ်ခုခုကို နှိပ်၍ လမ်းညွှန်ချက်များကို အမြန်ကြည့်ရှုနိုင်ပါတယ်ခင်ဗျာ။',
  updatedAt: new Date().toISOString(),
  buttons: [
    {
      id: 'UGB-01',
      labelEn: 'How to Place an Order?',
      labelMy: '🍽️ ဘယ်လို မှာယူရမလဲ?',
      answerEn:
        '1. Browse dishes in Bistro Menu and tap "Add to Cart".\n2. Tap "Checkout" at the top right, enter your delivery address & optional coupon.\n3. Tap "Place Order" — Admin will approve shortly!',
      answerMy:
        '၁။ Bistro Menu ထဲမှ စားသောက်ဖွယ်ရာများကို ရွေးချယ်ပြီး "ခြင်းထဲထည့်မည်" ကို နှိပ်ပါ။\n၂။ ညာဘက်အပေါ်ရှိ "အော်ဒါတင်မည်" ကိုနှိပ်ပြီး ပို့ဆောင်မည့်လိပ်စာနှင့် ကူပွန် (ရှိပါက) ထည့်ပါ။\n၃။ "အော်ဒါ အတည်ပြုမည်" ကိုနှိပ်ပြီး ဆိုင်ရှင်လက်ခံမှုကို စောင့်ဆိုင်းနိုင်ပါသည်။',
      active: true,
    },
    {
      id: 'UGB-02',
      labelEn: 'Payment & Deposit Rules',
      labelMy: '💳 ငွေပေးချေမှု နည်းလမ်းများ',
      answerEn:
        'Once your order is approved by the shop, go to "My Orders" to pay via KBZPay, WavePay, Bank QR, or Cash on Delivery (if enabled). You can also upload your payment slip screenshot there.',
      answerMy:
        'ဆိုင်ရှင်မှ အော်ဒါလက်ခံ (Approve) ပြီးပါက "ကျွန်ုပ်၏ အော်ဒါများ" ထဲသို့ ဝင်၍ KBZPay / WavePay / Bank QR (သို့) ပစ္စည်းရောက်မှ ငွေရှင်းစနစ်ဖြင့် ပေးချေနိုင်ပြီး ပြေစာ Screenshot တင်ပေးနိုင်ပါသည်။',
      active: true,
    },
    {
      id: 'UGB-03',
      labelEn: 'Delivery Time & Areas',
      labelMy: '🚚 ပို့ဆောင်ချိန်နှင့် နေရာများ',
      answerEn:
        'After payment confirmation or order approval, our kitchen prepares fresh dishes and delivers within 15–30 minutes across Yangon & Mandalay delivery zones.',
      answerMy:
        'အော်ဒါအတည်ပြုပြီး (သို့) ငွေရှင်းပြီးပါက မိနစ် ၁၅ မှ မိနစ် ၃၀ အတွင်း လတ်လတ်ဆတ်ဆတ် ပို့ဆောင်ပေးပါသည်။ ပို့ဆောင်မည့်လိပ်စာကို Checkout တွင် ပြင်ဆင်နိုင်ပါသည်။',
      active: true,
    },
    {
      id: 'UGB-04',
      labelEn: 'Coupons & VIP Benefits',
      labelMy: '🎟️ ကူပွန်နှင့် VIP အကောင့်',
      answerEn:
        'Go to "My Coupons" and tap (+) to add any valid coupon code you received. VIP Coupon accounts unlock exclusive discounts automatically when verified.',
      answerMy:
        '"ကူပွန်များ" စာမျက်နှာတွင် (+) ကိုနှိပ်၍ သင့်ထံရှိ ကူပွန်ကုဒ်ကို ထည့်သွင်းနိုင်ပါသည်။ VIP အကောင့်များအတွက် အထူးလျှော့ဈေးကူပွန်များကိုလည်း အသုံးပြုနိုင်ပါသည်။',
      active: true,
    },
    {
      id: 'UGB-05',
      labelEn: 'How to Cancel an Order?',
      labelMy: '❌ အော်ဒါ ပယ်ဖျက်လိုပါက',
      answerEn:
        'Open "My Orders" and tap "Cancel Order" on any active order before delivery. Select or type your reason — it is sent straight to the shop owner.',
      answerMy:
        'ပို့ဆောင်မှု မပြီးသေးသော အော်ဒါများကို "ကျွန်ုပ်၏ အော်ဒါများ" ထဲတွင် "အော်ဒါပယ်ဖျက်မည်" ကိုနှိပ်၍ အကြောင်းပြချက်ရေးသားကာ ပယ်ဖျက်နိုင်ပါသည်။',
      active: true,
    },
  ],
};

