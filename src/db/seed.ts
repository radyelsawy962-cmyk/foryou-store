import { asc, count, eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  appFrames,
  apps,
  banners,
  depositMethods,
  packages,
  storeSettings,
} from './schema.ts';

interface SeedAppSpec {
  slug: string;
  name: string;
  nameAr: string;
  category: 'voice' | 'live';
  currencyUnit: string;
  palette: 'gold' | 'platinum' | 'amethyst' | 'emerald' | 'sapphire' | 'crimson';
  icon:
    | 'cat'
    | 'lion'
    | 'mic'
    | 'eagle'
    | 'gem'
    | 'heart'
    | 'crown'
    | 'music'
    | 'headphones'
    | 'chat'
    | 'star'
    | 'flame'
    | 'bird'
    | 'video'
    | 'rocket'
    | 'gift';
  sampleCoins?: number;
  samplePriceCents?: number;
}

const APP_SPECS: SeedAppSpec[] = [
  { slug: 'karak-chat', name: 'KARAK CHAT', nameAr: 'كرك شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'cat', sampleCoins: 1400, samplePriceCents: 105 },
  { slug: 'zaffa', name: 'Zaffa', nameAr: 'زفة لايف', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'lion', sampleCoins: 2000, samplePriceCents: 110 },
  { slug: 'potalive', name: 'PotaLive', nameAr: 'بوتا', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'mic', sampleCoins: 5000, samplePriceCents: 120 },
  { slug: 'salam-chat', name: 'Salam chat', nameAr: 'سلام شات', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'eagle', sampleCoins: 2500, samplePriceCents: 115 },
  { slug: 'junko', name: 'JUNKO', nameAr: 'جانكو', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'lion', sampleCoins: 50000, samplePriceCents: 103 },
  { slug: 'hoob', name: 'Hoob', nameAr: 'حب / نبض', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'heart', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'shabab', name: 'Shabab', nameAr: 'شباب', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'bird', sampleCoins: 2000, samplePriceCents: 105 },
  { slug: 'tami', name: 'Tami', nameAr: 'تامي', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'chat', sampleCoins: 3500, samplePriceCents: 110 },
  { slug: 'our-talk', name: 'Our Talk', nameAr: 'أور توك', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'music', sampleCoins: 4000, samplePriceCents: 115 },
  { slug: 'xena-live', name: 'Xena Live', nameAr: 'زينه لايف', category: 'live', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'video', sampleCoins: 5000, samplePriceCents: 125 },
  { slug: 'hapi-arabic', name: 'Hapi Arabic', nameAr: 'هابي عربي', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'crown', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'bulala', name: 'BULALA', nameAr: 'بولالا', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'headphones', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'lovmi', name: 'Lovmi', nameAr: 'لوفمي', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'bird', sampleCoins: 2000, samplePriceCents: 105 },
  { slug: 'yoho-waka', name: 'YOHO WAKA', nameAr: 'يوهو واكا', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'chat', sampleCoins: 4000, samplePriceCents: 112 },
  { slug: 'majlis', name: 'Majlis', nameAr: 'مجلس', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'crown', sampleCoins: 2500, samplePriceCents: 110 },
  { slug: 'mikoo', name: 'Mikoo', nameAr: 'ميكو', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'headphones', sampleCoins: 3000, samplePriceCents: 105 },
  { slug: 'hiya-chat', name: 'hiya chat', nameAr: 'هيا شات', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'heart', sampleCoins: 5000, samplePriceCents: 115 },
  { slug: 'yabi', name: 'Yabi', nameAr: 'يابي', category: 'voice', currencyUnit: 'كوينز', palette: 'crimson', icon: 'flame', sampleCoins: 2500, samplePriceCents: 108 },
  { slug: 'lama-chat', name: 'Lama Chat', nameAr: 'لما شات', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'star', sampleCoins: 3000, samplePriceCents: 105 },
  { slug: 'hamiparty', name: 'HamiParty', nameAr: 'هامي بارتي', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'gift', sampleCoins: 4500, samplePriceCents: 120 },
  { slug: 'sohha', name: 'Sohha', nameAr: 'سوها', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'star', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'cocco', name: 'Cocco', nameAr: 'كوكو', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'heart', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'taka-live', name: 'Taka Live', nameAr: 'تاكا لايف', category: 'live', currencyUnit: 'ماسة', palette: 'emerald', icon: 'bird', sampleCoins: 1500, samplePriceCents: 115 },
  { slug: 'likee', name: 'Likee', nameAr: 'لايكي', category: 'live', currencyUnit: 'ماسة', palette: 'crimson', icon: 'heart', sampleCoins: 1000, samplePriceCents: 149 },
  { slug: 'party-star', name: 'party star', nameAr: 'بارتي ستار', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'star', sampleCoins: 4000, samplePriceCents: 110 },
  { slug: 'poppo-live', name: 'Poppo Live', nameAr: 'بوبو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'gold', icon: 'video', sampleCoins: 10000, samplePriceCents: 115 },
  { slug: 'yaahlan', name: 'Yaahlan', nameAr: 'يا أهلاً', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'chat', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'talk-talk', name: 'TALK TALK', nameAr: 'توك توك', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'mic', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'toptop', name: 'toptop', nameAr: 'توب توب', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'rocket', sampleCoins: 3500, samplePriceCents: 112 },
  { slug: 'waaw-chat', name: 'waaw chat', nameAr: 'واو شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'cat', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'tada-chat', name: 'Tada Chat', nameAr: 'تادا شات', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'chat', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'ahlan-chat', name: 'Ahlan Chat', nameAr: 'أهلاً شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'cat', sampleCoins: 4000, samplePriceCents: 115 },
  { slug: 'olamet', name: 'Olamet', nameAr: 'أولاميت', category: 'live', currencyUnit: 'ماسة', palette: 'amethyst', icon: 'video', sampleCoins: 2000, samplePriceCents: 125 },
  { slug: 'yooy-chat', name: 'Yooy Chat', nameAr: 'يووي شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'mic', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'beela', name: 'Beela', nameAr: 'بيلا', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'gem', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'ayome', name: 'Ayome', nameAr: 'أيومي', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'music', sampleCoins: 3500, samplePriceCents: 115 },
  { slug: 'sugo', name: 'Sugo', nameAr: 'سوجو', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'chat', sampleCoins: 2400, samplePriceCents: 110 },
  { slug: 'migo', name: 'Migo', nameAr: 'ميجو', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'star', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'ohla', name: 'Ohla', nameAr: 'أوهلا', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'mic', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'waho', name: 'WAHO', nameAr: 'واهو', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'headphones', sampleCoins: 3500, samplePriceCents: 110 },
  { slug: 'soulchill', name: 'SoulChill', nameAr: 'سول شيل', category: 'voice', currencyUnit: 'كرستال', palette: 'amethyst', icon: 'gem', sampleCoins: 1000, samplePriceCents: 115 },
  { slug: 'honey-jar', name: 'Honey Jar', nameAr: 'هاني جار', category: 'voice', currencyUnit: 'كوينز', palette: 'crimson', icon: 'heart', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'dika-party', name: 'Dika Party', nameAr: 'ديكا بارتي', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'crown', sampleCoins: 4000, samplePriceCents: 115 },
  { slug: 'star-maker', name: 'Star Maker', nameAr: 'ستار ميكر', category: 'voice', currencyUnit: 'عملة', palette: 'crimson', icon: 'music', sampleCoins: 1500, samplePriceCents: 129 },
  { slug: 'wyak', name: 'WYAK', nameAr: 'وياك', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'chat', sampleCoins: 3000, samplePriceCents: 105 },
  { slug: 'habi', name: 'Habi', nameAr: 'هابي', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'heart', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'somatch', name: 'SOMATCH', nameAr: 'سوماتش', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'flame', sampleCoins: 3500, samplePriceCents: 112 },
  { slug: 'bigo-live', name: 'Bigo Live', nameAr: 'بيجو لايف', category: 'live', currencyUnit: 'ماسة', palette: 'gold', icon: 'gem', sampleCoins: 100, samplePriceCents: 199 },
  { slug: 'karawan', name: 'KARAWAN', nameAr: 'كروان', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'bird', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'fofo-chat', name: 'fofo chat', nameAr: 'فوفو شات', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'mic', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'hoby-chat', name: 'hoby chat', nameAr: 'هوبي شات', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'mic', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'layla', name: 'LAYLA', nameAr: 'ليلى', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'chat', sampleCoins: 4000, samplePriceCents: 112 },
  { slug: 'roka-live', name: 'ROKA LIVE', nameAr: 'روكا لايف', category: 'live', currencyUnit: 'كوينز', palette: 'platinum', icon: 'video', sampleCoins: 3000, samplePriceCents: 115 },
  { slug: 'yohoo-star', name: 'Yohoo Star', nameAr: 'يوهو ستار', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'star', sampleCoins: 3500, samplePriceCents: 110 },
  { slug: 'amar', name: 'Amar', nameAr: 'قمر', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'star', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'falla', name: 'Falla', nameAr: 'فالا', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'mic', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'higo-live', name: 'Higo Live', nameAr: 'هيجو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'crimson', icon: 'video', sampleCoins: 3000, samplePriceCents: 112 },
  { slug: 'lightchat', name: 'LightChat', nameAr: 'لايت شات', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'chat', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'soul-star', name: 'soul star', nameAr: 'سول ستار', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'rocket', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'ooyuni', name: 'ooyuni', nameAr: 'عيوني', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'mic', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'saada-chat', name: 'Saada chat', nameAr: 'سعادة شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'chat', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: '4fun-lite', name: '4Fun lite', nameAr: 'فور فن لايت', category: 'live', currencyUnit: 'كوينز', palette: 'gold', icon: 'video', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'ligo-live', name: 'ligo live', nameAr: 'ليجو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'platinum', icon: 'video', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'dimo-chat', name: 'dimo chat', nameAr: 'ديمو شات', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'lion', sampleCoins: 3500, samplePriceCents: 112 },
  { slug: 'binmo', name: 'Binmo', nameAr: 'بينمو', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'star', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'azal-live', name: 'azal live', nameAr: 'أزال لايف', category: 'live', currencyUnit: 'كوينز', palette: 'crimson', icon: 'eagle', sampleCoins: 2500, samplePriceCents: 110 },
  { slug: 'mico-live', name: 'mico live', nameAr: 'ميكو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'video', sampleCoins: 1500, samplePriceCents: 120 },
  { slug: 'yoyo-chat', name: 'yoyo chat', nameAr: 'يويو شات', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'chat', sampleCoins: 3000, samplePriceCents: 105 },
  { slug: 'helili-chat', name: 'Helili chat', nameAr: 'هيليلي شات', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'bird', sampleCoins: 2500, samplePriceCents: 108 },
  { slug: 'fun-up', name: 'Fun up', nameAr: 'فن أب', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'rocket', sampleCoins: 3000, samplePriceCents: 105 },
  { slug: 'dana', name: 'dana', nameAr: 'دانا', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'bird', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'ditto-live', name: 'Ditto Live', nameAr: 'ديتو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'platinum', icon: 'cat', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'tiktok', name: 'Tiktok', nameAr: 'تيك توك', category: 'live', currencyUnit: 'عملة', palette: 'gold', icon: 'music', sampleCoins: 350, samplePriceCents: 399 },
  { slug: 'tayyb', name: 'tayyb', nameAr: 'طيب لايف', category: 'live', currencyUnit: 'كوينز', palette: 'gold', icon: 'bird', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'kago-live', name: 'kago Live', nameAr: 'كاجو لايف', category: 'live', currencyUnit: 'كوينز', palette: 'platinum', icon: 'video', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'bota-chat', name: 'BOTA CHAT', nameAr: 'بوتا شات', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'mic', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'fanc', name: 'FANC', nameAr: 'فانك', category: 'voice', currencyUnit: 'كوينز', palette: 'platinum', icon: 'crown', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'pocoo', name: 'POCOO', nameAr: 'بوكو', category: 'voice', currencyUnit: 'كوينز', palette: 'gold', icon: 'gem', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'ulfaa', name: 'ULFAA', nameAr: 'ألفة', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'bird', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'sahra', name: 'Sahra', nameAr: 'سهرة', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'flame', sampleCoins: 1400, samplePriceCents: 106 },
  { slug: 'veeki', name: 'Veeki', nameAr: 'فيكي', category: 'live', currencyUnit: 'كوينز', palette: 'gold', icon: 'video', sampleCoins: 2000, samplePriceCents: 110 },
  { slug: 'amisu', name: 'Amisu', nameAr: 'أمـيسو', category: 'voice', currencyUnit: 'كوينز', palette: 'amethyst', icon: 'heart', sampleCoins: 3000, samplePriceCents: 108 },
  { slug: 'kitta', name: 'Kitta', nameAr: 'كيتا', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'cat', sampleCoins: 2500, samplePriceCents: 105 },
  { slug: 'sana', name: 'Sana', nameAr: 'سنا', category: 'voice', currencyUnit: 'كوينز', palette: 'sapphire', icon: 'star', sampleCoins: 3000, samplePriceCents: 110 },
  { slug: 'sayfun', name: 'SayFun', nameAr: 'ساي فن', category: 'voice', currencyUnit: 'كوينز', palette: 'emerald', icon: 'gem', sampleCoins: 2500, samplePriceCents: 108 },
];

const SEED_FRAMES = [
  {
    name: 'الإطار الملكي الأزرق والذهبي (شفاف)',
    imageUrl: '/assets/aistudio/file_00000000098082109fa8faf7fa3cc7df_8d855c20.png',
    isTransparentCenter: true,
    insetShape: 'rounded',
    insetTopPct: 16,
    insetLeftPct: 16,
    insetSizePct: 68,
    sortOrder: 1,
  },
  {
    name: 'البوابة السيانية والذهبية بالكوينز',
    imageUrl: '/assets/aistudio/file_00000000276081f4a58aa64d57e849da_9594ca23.png',
    isTransparentCenter: false,
    insetShape: 'circle',
    insetTopPct: 14,
    insetLeftPct: 16,
    insetSizePct: 68,
    sortOrder: 2,
  },
  {
    name: 'الإطار البنفسجي الملكي بالتاج',
    imageUrl: '/assets/aistudio/1796786306344_ad1e195d.jpg',
    isTransparentCenter: false,
    insetShape: 'rounded',
    insetTopPct: 24,
    insetLeftPct: 26,
    insetSizePct: 48,
    sortOrder: 3,
  },
  {
    name: 'درع الزمرد الملكي',
    imageUrl: '/assets/aistudio/1796786228383_c7edcfed.jpg',
    isTransparentCenter: false,
    insetShape: 'rounded',
    insetTopPct: 21,
    insetLeftPct: 28,
    insetSizePct: 44,
    sortOrder: 4,
  },
  {
    name: 'الإطار الذهبي الأسود الفاخر',
    imageUrl: '/assets/aistudio/image_5bf2f7b4_37f8c906.jpg',
    isTransparentCenter: false,
    insetShape: 'rounded',
    insetTopPct: 8,
    insetLeftPct: 17,
    insetSizePct: 66,
    sortOrder: 5,
  },
  {
    name: 'إطار الياقوت الأحمر الملكي المثمّن',
    imageUrl: '/assets/aistudio/1796786234222_8a0fef60.jpg',
    isTransparentCenter: false,
    insetShape: 'rounded',
    insetTopPct: 22,
    insetLeftPct: 25,
    insetSizePct: 50,
    sortOrder: 6,
  },
  {
    name: 'الإطار السماوي والفضي المجنّح',
    imageUrl: '/assets/aistudio/1796786296111_7956ff79.png',
    isTransparentCenter: false,
    insetShape: 'circle',
    insetTopPct: 21,
    insetLeftPct: 28,
    insetSizePct: 44,
    sortOrder: 7,
  },
];

function buildDefaultPackages(spec: SeedAppSpec) {
  const baseCoins = spec.sampleCoins ?? 2000;
  const basePrice = spec.samplePriceCents ?? 105;
  const unit = spec.currencyUnit;
  const fmt = (n: number) => new Intl.NumberFormat('en-US').format(n);

  return [
    {
      title: `${fmt(baseCoins)} ${unit}`,
      coinsAmount: baseCoins,
      bonusCoins: 0,
      priceCents: basePrice,
      isPopular: false,
      sortOrder: 1,
    },
    {
      title: `${fmt(baseCoins * 5)} ${unit}`,
      coinsAmount: baseCoins * 5,
      bonusCoins: Math.round(baseCoins * 0.25),
      priceCents: Math.round(basePrice * 4.8),
      isPopular: true,
      sortOrder: 2,
    },
    {
      title: `${fmt(baseCoins * 10)} ${unit}`,
      coinsAmount: baseCoins * 10,
      bonusCoins: Math.round(baseCoins * 0.75),
      priceCents: Math.round(basePrice * 9.5),
      isPopular: false,
      sortOrder: 3,
    },
    {
      title: `${fmt(baseCoins * 25)} ${unit}`,
      coinsAmount: baseCoins * 25,
      bonusCoins: Math.round(baseCoins * 2.5),
      priceCents: Math.round(basePrice * 23),
      isPopular: false,
      sortOrder: 4,
    },
  ];
}

let seedPromise: Promise<void> | null = null;

async function ensureSchemaTables(): Promise<boolean> {
  const check = await pool.query<{
    has_settings: string | null;
    has_suppliers: string | null;
    has_password_col: string | null;
    has_music_data_col: string | null;
    has_app_cost_col: string | null;
    has_order_profit_col: string | null;
    has_audit_logs: string | null;
    has_vip_spotlights: string | null;
    has_beta_notice_col: string | null;
    settings_count: number;
    frames_count: number;
    banners_count: number;
    deposit_count: number;
    apps_count: number;
    frames_init: boolean | null;
  }>(
    `SELECT to_regclass('public.store_settings') AS has_settings,
            to_regclass('public.supplier_providers') AS has_suppliers,
            (SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash' LIMIT 1) AS has_password_col,
            (SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'music_file_data' LIMIT 1) AS has_music_data_col,
            (SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'apps' AND column_name = 'cost_rate_price_cents' LIMIT 1) AS has_app_cost_col,
            (SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'profit_cents_snapshot' LIMIT 1) AS has_order_profit_col,
            to_regclass('public.admin_audit_logs') AS has_audit_logs,
            to_regclass('public.vip_spotlights') AS has_vip_spotlights,
            (SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'store_settings' AND column_name = 'beta_notice_enabled' LIMIT 1) AS has_beta_notice_col,
            CASE WHEN to_regclass('public.store_settings') IS NOT NULL THEN (SELECT count(*)::int FROM "store_settings") ELSE 0 END AS settings_count,
            CASE WHEN to_regclass('public.app_frames') IS NOT NULL THEN (SELECT count(*)::int FROM "app_frames") ELSE 0 END AS frames_count,
            CASE WHEN to_regclass('public.banners') IS NOT NULL THEN (SELECT count(*)::int FROM "banners") ELSE 0 END AS banners_count,
            CASE WHEN to_regclass('public.deposit_methods') IS NOT NULL THEN (SELECT count(*)::int FROM "deposit_methods") ELSE 0 END AS deposit_count,
            CASE WHEN to_regclass('public.apps') IS NOT NULL THEN (SELECT count(*)::int FROM "apps") ELSE 0 END AS apps_count,
            CASE WHEN to_regclass('public.store_settings') IS NOT NULL THEN (SELECT "frames_initialized" FROM "store_settings" WHERE "key" = 'main' LIMIT 1) ELSE false END AS frames_init`
  );
  const row = check.rows[0];
  if (row?.has_settings && row?.has_suppliers) {
    if (
      row.has_password_col &&
      row.has_music_data_col &&
      row.has_beta_notice_col &&
      row.has_app_cost_col &&
      row.has_order_profit_col &&
      row.has_audit_logs &&
      row.has_vip_spotlights &&
      row.settings_count > 0 &&
      row.frames_count > 0 &&
      row.banners_count > 0 &&
      row.deposit_count > 0 &&
      row.apps_count > 0 &&
      row.frames_init === true
    ) {
      return true;
    }
    if (!row.has_password_col) {
      await pool.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_hash" text;`);
    }
    if (!row.has_music_data_col) {
      await pool.query(`
        ALTER TABLE "store_settings"
          ADD COLUMN IF NOT EXISTS "music_mode" text DEFAULT 'preset' NOT NULL,
          ADD COLUMN IF NOT EXISTS "music_preset" text DEFAULT 'warm_piano' NOT NULL,
          ADD COLUMN IF NOT EXISTS "music_url" text,
          ADD COLUMN IF NOT EXISTS "music_file_data" text,
          ADD COLUMN IF NOT EXISTS "music_file_name" text,
          ADD COLUMN IF NOT EXISTS "music_volume" integer DEFAULT 35 NOT NULL,
          ADD COLUMN IF NOT EXISTS "falling_gems_enabled" boolean DEFAULT true NOT NULL;
      `);
    }
    if (!row.has_beta_notice_col) {
      await pool.query(`
        ALTER TABLE "store_settings"
          ADD COLUMN IF NOT EXISTS "beta_notice_enabled" boolean DEFAULT true NOT NULL,
          ADD COLUMN IF NOT EXISTS "beta_notice_message" text DEFAULT 'أهلاً بكم في منصة FOR YOU STORE! المنصة حالياً في فترة تجريبية للمعاينة وليست قيد التشغيل الفعلي بعد. نسعد بتجربتكم لتسجيل الدخول وتصفح المنصة وإرسال آرائكم حول سهولة الاستخدام أو أي تعديل تقترحونه.' NOT NULL;
      `);
    }
    if (!row.has_app_cost_col) {
      await pool.query(`
        ALTER TABLE "apps"
          ADD COLUMN IF NOT EXISTS "cost_rate_price_cents" integer DEFAULT 0 NOT NULL,
          ADD COLUMN IF NOT EXISTS "profit_margin_bps" integer DEFAULT 0 NOT NULL,
          ADD COLUMN IF NOT EXISTS "tiered_pricing_enabled" boolean DEFAULT false NOT NULL,
          ADD COLUMN IF NOT EXISTS "profit_tiers_json" text;
      `);
    }
    if (!row.has_order_profit_col) {
      await pool.query(`
        ALTER TABLE "orders"
          ADD COLUMN IF NOT EXISTS "cost_cents_snapshot" integer,
          ADD COLUMN IF NOT EXISTS "profit_cents_snapshot" integer;
      `);
    }
    if (!row.has_audit_logs) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
          "id" serial PRIMARY KEY NOT NULL,
          "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
          "actor_email" text NOT NULL,
          "actor_display_name" text,
          "actor_platform_code" text,
          "actor_is_owner" boolean DEFAULT false NOT NULL,
          "action_type" text NOT NULL,
          "target_type" text,
          "target_id" text,
          "summary_ar" text NOT NULL,
          "details_json" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );
      `);
      try {
        await pool.query(`ALTER TABLE "admin_audit_logs" ENABLE ROW LEVEL SECURITY;`);
      } catch {
        // Ignore if role cannot toggle RLS
      }
    }
    if (!row.has_vip_spotlights) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "vip_spotlights" (
          "id" serial PRIMARY KEY NOT NULL,
          "kind" text DEFAULT 'vip_customer' NOT NULL,
          "title" text NOT NULL,
          "subtitle" text DEFAULT '' NOT NULL,
          "badge_text" text DEFAULT 'VIP الإمبراطور' NOT NULL,
          "avatar_url" text DEFAULT '' NOT NULL,
          "frame_style" text DEFAULT 'imperial_gold' NOT NULL,
          "linked_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
          "total_spent_cents" integer DEFAULT 0 NOT NULL,
          "show_amount" boolean DEFAULT false NOT NULL,
          "location_text" text DEFAULT '' NOT NULL,
          "display_days" integer,
          "starts_at" timestamp DEFAULT now() NOT NULL,
          "expires_at" timestamp,
          "is_active" boolean DEFAULT true NOT NULL,
          "sort_order" integer DEFAULT 1 NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        );
      `);
      try {
        await pool.query(`ALTER TABLE "vip_spotlights" ENABLE ROW LEVEL SECURITY;`);
      } catch {
        // Ignore if role cannot toggle RLS
      }
    }
    return false;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "users" (
      "id" serial PRIMARY KEY NOT NULL,
      "uid" text NOT NULL UNIQUE,
      "platform_code" text,
      "email" text NOT NULL,
      "display_name" text,
      "password_hash" text,
      "role" text DEFAULT 'customer' NOT NULL,
      "wallet_balance_cents" integer DEFAULT 0 NOT NULL,
      "is_banned" boolean DEFAULT false NOT NULL,
      "banned_until" timestamp,
      "ban_reason" text,
      "banned_by_user_id" integer,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "supplier_providers" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "adapter_type" text DEFAULT 'generic_json' NOT NULL,
      "base_url" text NOT NULL,
      "auth_type" text DEFAULT 'bearer' NOT NULL,
      "api_key" text,
      "api_secret" text,
      "balance_endpoint" text DEFAULT '/balance' NOT NULL,
      "order_endpoint" text DEFAULT '/orders' NOT NULL,
      "status_endpoint" text DEFAULT '/orders/{externalOrderId}' NOT NULL,
      "extra_headers_json" text,
      "auto_dispatch_on_order" boolean DEFAULT false NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "last_sync_at" timestamp,
      "last_balance_text" text,
      "last_error" text,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "wallet_deposits" (
      "id" serial PRIMARY KEY NOT NULL,
      "deposit_number" text NOT NULL UNIQUE,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "method" text NOT NULL,
      "method_name_snapshot" text,
      "amount_cents" integer NOT NULL,
      "local_amount_text" text,
      "sender_reference" text NOT NULL,
      "receipt_image_data" text NOT NULL,
      "customer_note" text,
      "status" text DEFAULT 'pending' NOT NULL,
      "admin_note" text,
      "reviewed_by_user_id" integer,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "reviewed_at" timestamp
    );

    CREATE TABLE IF NOT EXISTS "deposit_methods" (
      "id" serial PRIMARY KEY NOT NULL,
      "slug" text NOT NULL UNIQUE,
      "name_ar" text NOT NULL,
      "account_label_ar" text NOT NULL,
      "account_value" text NOT NULL,
      "instructions_ar" text DEFAULT '' NOT NULL,
      "image_url" text DEFAULT 'icon:wallet' NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "wallet_transactions" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "type" text NOT NULL,
      "amount_cents" integer NOT NULL,
      "balance_after_cents" integer NOT NULL,
      "description_ar" text NOT NULL,
      "reference_code" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "admin_invitations" (
      "id" serial PRIMARY KEY NOT NULL,
      "inviter_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "target_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "message" text NOT NULL,
      "status" text DEFAULT 'pending' NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "responded_at" timestamp
    );

    CREATE TABLE IF NOT EXISTS "notifications" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "type" text NOT NULL,
      "title" text NOT NULL,
      "body" text NOT NULL,
      "link_path" text,
      "is_read" boolean DEFAULT false NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "support_tickets" (
      "id" serial PRIMARY KEY NOT NULL,
      "ticket_number" text NOT NULL UNIQUE,
      "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "sender_name" text NOT NULL,
      "sender_contact" text NOT NULL,
      "subject" text NOT NULL,
      "order_number" text,
      "message" text NOT NULL,
      "status" text DEFAULT 'open' NOT NULL,
      "admin_reply" text,
      "replied_by_user_id" integer,
      "replied_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "apps" (
      "id" serial PRIMARY KEY NOT NULL,
      "slug" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "name_ar" text NOT NULL,
      "category" text DEFAULT 'live' NOT NULL,
      "currency_unit" text DEFAULT 'كوينز' NOT NULL,
      "description_ar" text NOT NULL,
      "id_helper_ar" text NOT NULL,
      "image_url" text NOT NULL,
      "track_stock" boolean DEFAULT false NOT NULL,
      "coin_stock" integer DEFAULT 0 NOT NULL,
      "rate_coins" integer DEFAULT 1000 NOT NULL,
      "rate_price_cents" integer DEFAULT 100 NOT NULL,
      "min_coins" integer DEFAULT 100 NOT NULL,
      "cost_rate_price_cents" integer DEFAULT 0 NOT NULL,
      "profit_margin_bps" integer DEFAULT 0 NOT NULL,
      "tiered_pricing_enabled" boolean DEFAULT false NOT NULL,
      "profit_tiers_json" text,
      "verify_endpoint_url" text,
      "verify_api_key" text,
      "supplier_provider_id" integer REFERENCES "supplier_providers"("id") ON DELETE SET NULL,
      "supplier_service_id" text,
      "supplier_auto_enabled" boolean DEFAULT true NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "app_frames" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "image_url" text NOT NULL,
      "is_transparent_center" boolean DEFAULT false NOT NULL,
      "inset_shape" text DEFAULT 'rounded' NOT NULL,
      "inset_top_pct" integer DEFAULT 18 NOT NULL,
      "inset_left_pct" integer DEFAULT 18 NOT NULL,
      "inset_size_pct" integer DEFAULT 64 NOT NULL,
      "sort_order" integer DEFAULT 1 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "custom_sections" (
      "id" serial PRIMARY KEY NOT NULL,
      "title_ar" text NOT NULL,
      "subtitle_ar" text DEFAULT '' NOT NULL,
      "image_url" text NOT NULL,
      "frame_image_url" text,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 1 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "custom_section_items" (
      "id" serial PRIMARY KEY NOT NULL,
      "section_id" integer NOT NULL REFERENCES "custom_sections"("id") ON DELETE CASCADE,
      "title_ar" text NOT NULL,
      "subtitle_ar" text DEFAULT '' NOT NULL,
      "badge_text" text DEFAULT '' NOT NULL,
      "price_text" text DEFAULT '' NOT NULL,
      "image_url" text NOT NULL,
      "target_type" text DEFAULT 'apps' NOT NULL,
      "target_value" text,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 1 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "verified_app_accounts" (
      "id" serial PRIMARY KEY NOT NULL,
      "app_id" integer NOT NULL REFERENCES "apps"("id") ON DELETE CASCADE,
      "target_user_id" text NOT NULL,
      "normalized_key" text NOT NULL,
      "display_name" text NOT NULL,
      "avatar_url" text,
      "source" text DEFAULT 'admin' NOT NULL,
      "verified_at" timestamp DEFAULT now() NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "packages" (
      "id" serial PRIMARY KEY NOT NULL,
      "app_id" integer NOT NULL REFERENCES "apps"("id") ON DELETE CASCADE,
      "title" text NOT NULL,
      "coins_amount" integer NOT NULL,
      "bonus_coins" integer DEFAULT 0 NOT NULL,
      "price_cents" integer NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "is_popular" boolean DEFAULT false NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "orders" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_number" text NOT NULL UNIQUE,
      "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "app_id" integer NOT NULL REFERENCES "apps"("id") ON DELETE RESTRICT,
      "package_id" integer REFERENCES "packages"("id") ON DELETE RESTRICT,
      "app_name_snapshot" text NOT NULL,
      "package_title_snapshot" text NOT NULL,
      "coins_amount_snapshot" integer NOT NULL,
      "bonus_coins_snapshot" integer DEFAULT 0 NOT NULL,
      "price_cents_snapshot" integer NOT NULL,
      "cost_cents_snapshot" integer,
      "profit_cents_snapshot" integer,
      "target_user_id" text NOT NULL,
      "target_account_name" text,
      "payment_method" text NOT NULL,
      "receipt_image_data" text,
      "customer_note" text,
      "status" text DEFAULT 'pending' NOT NULL,
      "admin_note" text,
      "supplier_provider_id" integer REFERENCES "supplier_providers"("id") ON DELETE SET NULL,
      "supplier_order_id" text,
      "supplier_status" text DEFAULT 'manual' NOT NULL,
      "supplier_response_message" text,
      "supplier_last_sync_at" timestamp,
      "supplier_attempts" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "banners" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" text NOT NULL,
      "subtitle" text DEFAULT '' NOT NULL,
      "badge" text DEFAULT 'FOR YOU STORE' NOT NULL,
      "image_url" text NOT NULL,
      "target_app_slug" text,
      "target_type" text DEFAULT 'apps' NOT NULL,
      "target_url" text,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "store_settings" (
      "id" serial PRIMARY KEY NOT NULL,
      "key" text NOT NULL UNIQUE,
      "announcement_text" text NOT NULL,
      "announcement_enabled" boolean DEFAULT true NOT NULL,
      "entry_card_title" text NOT NULL,
      "entry_card_subtitle" text NOT NULL,
      "entry_card_image_url" text NOT NULL,
      "apps_card_frame_url" text,
      "deposit_card_title" text DEFAULT 'إيداع رصيد' NOT NULL,
      "deposit_card_subtitle" text DEFAULT 'اشحن محفظتك بسهولة وأمان' NOT NULL,
      "deposit_card_image_url" text DEFAULT '/src/assets/images/card_deposit_showcase_1796692342429.jpg' NOT NULL,
      "deposit_card_frame_url" text,
      "active_app_frame_id" integer,
      "frames_initialized" boolean DEFAULT false NOT NULL,
      "whatsapp_enabled" boolean DEFAULT true NOT NULL,
      "whatsapp_number_1" text DEFAULT '' NOT NULL,
      "whatsapp_number_2" text DEFAULT '' NOT NULL,
      "whatsapp_channel_url" text DEFAULT '' NOT NULL,
      "whatsapp_channel_label" text DEFAULT 'انضم لقناة الواتساب لمتابعة كل جديد' NOT NULL,
      "bank_account_name" text NOT NULL,
      "bank_iban" text NOT NULL,
      "vodafone_cash_number" text DEFAULT '01000000000' NOT NULL,
      "instapay_handle" text DEFAULT 'foryou@instapay' NOT NULL,
      "etisalat_orange_number" text DEFAULT '01100000000' NOT NULL,
      "egp_exchange_rate" integer DEFAULT 50 NOT NULL,
      "music_mode" text DEFAULT 'preset' NOT NULL,
      "music_preset" text DEFAULT 'warm_piano' NOT NULL,
      "music_url" text,
      "music_file_data" text,
      "music_file_name" text,
      "music_volume" integer DEFAULT 35 NOT NULL,
      "falling_gems_enabled" boolean DEFAULT true NOT NULL,
      "maintenance_mode" boolean DEFAULT false NOT NULL,
      "maintenance_message" text DEFAULT 'عذراً، جاري تحديث المنصة حالياً لإضافة مزايا وتحسينات جديدة. سنعود للعمل خلال دقائق.' NOT NULL,
      "beta_notice_enabled" boolean DEFAULT true NOT NULL,
      "beta_notice_message" text DEFAULT 'أهلاً بكم في منصة FOR YOU STORE! المنصة حالياً في فترة تجريبية للمعاينة وليست قيد التشغيل الفعلي بعد. نسعد بتجربتكم لتسجيل الدخول وتصفح المنصة وإرسال آرائكم حول سهولة الاستخدام أو أي تعديل تقترحونه.' NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
      "id" serial PRIMARY KEY NOT NULL,
      "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "actor_email" text NOT NULL,
      "actor_display_name" text,
      "actor_platform_code" text,
      "actor_is_owner" boolean DEFAULT false NOT NULL,
      "action_type" text NOT NULL,
      "target_type" text,
      "target_id" text,
      "summary_ar" text NOT NULL,
      "details_json" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "vip_spotlights" (
      "id" serial PRIMARY KEY NOT NULL,
      "kind" text DEFAULT 'vip_customer' NOT NULL,
      "title" text NOT NULL,
      "subtitle" text DEFAULT '' NOT NULL,
      "badge_text" text DEFAULT 'VIP الإمبراطور' NOT NULL,
      "avatar_url" text DEFAULT '' NOT NULL,
      "frame_style" text DEFAULT 'imperial_gold' NOT NULL,
      "linked_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "total_spent_cents" integer DEFAULT 0 NOT NULL,
      "show_amount" boolean DEFAULT false NOT NULL,
      "location_text" text DEFAULT '' NOT NULL,
      "display_days" integer,
      "starts_at" timestamp DEFAULT now() NOT NULL,
      "expires_at" timestamp,
      "is_active" boolean DEFAULT true NOT NULL,
      "sort_order" integer DEFAULT 1 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
  `);
  return false;
}

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const alreadyFullySeeded = await ensureSchemaTables();
      if (alreadyFullySeeded) {
        return;
      }

      const [{ value: settingsCount }] = await db
        .select({ value: count() })
        .from(storeSettings);

      if (settingsCount === 0) {
        await db
          .insert(storeSettings)
          .values({
            key: 'main',
            announcementText:
              'شحن فوري وآمن 100% برقم المعرف (ID) فقط · تسليم سريع لجميع تطبيقات البث والدردشة',
            announcementEnabled: true,
            entryCardTitle: 'شحن تطبيقات',
            entryCardSubtitle: 'الدردشة الصوتية والبث المباشر',
            entryCardImageUrl: '/src/assets/images/card_apps_showcase_1796612637758.jpg',
            depositCardTitle: 'إيداع رصيد',
            depositCardSubtitle: 'اشحن محفظتك بسهولة وأمان',
            depositCardImageUrl:
              '/src/assets/images/card_deposit_showcase_1796692342429.jpg',
            bankAccountName: 'مؤسسة فور يو ستور للتجارة الرقمية',
            bankIban: 'SA44 8000 0320 6080 1049 2210',
          })
          .onConflictDoNothing({ target: storeSettings.key });
      }

      const [{ value: framesCount }] = await db
        .select({ value: count() })
        .from(appFrames);

      if (framesCount === 0) {
        await db.insert(appFrames).values(SEED_FRAMES);
      }

      const [mainSettingsRow] = await db
        .select()
        .from(storeSettings)
        .where(eq(storeSettings.key, 'main'))
        .limit(1);

      if (mainSettingsRow && !mainSettingsRow.framesInitialized) {
        const [firstFrame] = await db
          .select()
          .from(appFrames)
          .orderBy(asc(appFrames.sortOrder), asc(appFrames.id))
          .limit(1);
        if (firstFrame) {
          await db
            .update(storeSettings)
            .set({
              activeAppFrameId: firstFrame.id,
              framesInitialized: true,
              updatedAt: new Date(),
            })
            .where(eq(storeSettings.id, mainSettingsRow.id));
        } else {
          await db
            .update(storeSettings)
            .set({ framesInitialized: true, updatedAt: new Date() })
            .where(eq(storeSettings.id, mainSettingsRow.id));
        }
      }

      const [{ value: bannersCount }] = await db
        .select({ value: count() })
        .from(banners);

      if (bannersCount === 0) {
        await db.insert(banners).values([
          {
            title: 'جميع طرق الدفع والتحويل متوفرة',
            subtitle: 'شحن فوري وآمن برقم المعرف (ID) فقط خلال ثوانٍ',
            badge: 'FOR YOU STORE',
            imageUrl: '/src/assets/images/banner_instant_topup_1796612637572.jpg',
            targetAppSlug: null,
            targetType: 'wallet',
            targetUrl: null,
            isActive: true,
            sortOrder: 1,
          },
          {
            title: 'بونص كوينز وجواهر مجانية على الباقات',
            subtitle: 'استفد من الرصيد الإضافي الفوري في Poppo Live و Bigo و SoulChill',
            badge: 'عروض حصرية',
            imageUrl: '/src/assets/images/hero_coins_showcase_1796611289282.jpg',
            targetAppSlug: 'poppo-live',
            targetType: 'app',
            targetUrl: null,
            isActive: true,
            sortOrder: 2,
          },
          {
            title: 'تتبع مباشر لكل طلب برقم فريد',
            subtitle: 'متابعة لحظية من لحظة الدفع وحتى وصول العملات لحسابك',
            badge: 'دعم 24/7',
            imageUrl: '/src/assets/images/banner_instant_topup_1796612637572.jpg',
            targetAppSlug: null,
            targetType: 'contact',
            targetUrl: null,
            isActive: true,
            sortOrder: 3,
          },
        ]);
      }

      const [{ value: depositMethodsCount }] = await db
        .select({ value: count() })
        .from(depositMethods);

      if (depositMethodsCount === 0) {
        const [mainSettings] = await db
          .select()
          .from(storeSettings)
          .where(eq(storeSettings.key, 'main'))
          .limit(1);

        const vodafoneNum = mainSettings?.vodafoneCashNumber || '01000000000';
        const instapayHandle = mainSettings?.instapayHandle || 'foryou@instapay';
        const etisalatOrangeNum = mainSettings?.etisalatOrangeNumber || '01100000000';

        await db
          .insert(depositMethods)
          .values([
            {
              slug: 'vodafone_cash',
              nameAr: 'فودافون كاش',
              accountLabelAr: 'رقم فودافون كاش للتحويل',
              accountValue: vodafoneNum,
              instructionsAr:
                'قم بتحويل المبلغ إلى رقم فودافون كاش الموضح، ثم التقط صورة واضحة لتأكيد التحويل.',
              imageUrl: 'icon:smartphone',
              isActive: true,
              sortOrder: 1,
            },
            {
              slug: 'instapay',
              nameAr: 'إنستا باي (InstaPay)',
              accountLabelAr: 'عنوان InstaPay للتحويل',
              accountValue: instapayHandle,
              instructionsAr:
                'أرسل المبلغ إلى عنوان InstaPay الموضح، ثم ارفع صورة إيصال العملية.',
              imageUrl: 'icon:zap',
              isActive: true,
              sortOrder: 2,
            },
            {
              slug: 'orange_cash',
              nameAr: 'أورنج كاش',
              accountLabelAr: 'رقم محفظة أورنج كاش',
              accountValue: etisalatOrangeNum,
              instructionsAr:
                'حوّل المبلغ إلى محفظة أورنج كاش ثم أرفق صورة رسالة التأكيد.',
              imageUrl: 'icon:smartphone',
              isActive: true,
              sortOrder: 3,
            },
            {
              slug: 'etisalat_cash',
              nameAr: 'اتصالات كاش',
              accountLabelAr: 'رقم محفظة اتصالات كاش',
              accountValue: etisalatOrangeNum,
              instructionsAr:
                'حوّل المبلغ إلى محفظة اتصالات كاش ثم أرفق صورة رسالة التأكيد.',
              imageUrl: 'icon:smartphone',
              isActive: true,
              sortOrder: 4,
            },
          ])
          .onConflictDoNothing({ target: depositMethods.slug });
      }

      const [{ value: existingAppsCount }] = await db
        .select({ value: count() })
        .from(apps);

      if (existingAppsCount > 0) {
        // Auto-heal any gaps in sequential app numbering
        const orderedApps = await db
          .select({ id: apps.id, sortOrder: apps.sortOrder })
          .from(apps)
          .orderBy(asc(apps.sortOrder), asc(apps.id));
        let hasGap = false;
        for (let i = 0; i < orderedApps.length; i++) {
          if (orderedApps[i].sortOrder !== i + 1) {
            hasGap = true;
            break;
          }
        }
        if (hasGap) {
          for (let i = 0; i < orderedApps.length; i++) {
            await db
              .update(apps)
              .set({ sortOrder: i + 1 })
              .where(eq(apps.id, orderedApps[i].id));
          }
        }
        return;
      }

      for (let idx = 0; idx < APP_SPECS.length; idx++) {
        const spec = APP_SPECS[idx];
        const imageToken =
          spec.slug === 'yoho-waka'
            ? 'badge:gold:chat:YOHO WAKA'
            : `/assets/apps/${spec.slug}.jpg`;

        const [insertedApp] = await db
          .insert(apps)
          .values({
            slug: spec.slug,
            name: spec.name,
            nameAr: spec.nameAr,
            category: spec.category,
            currencyUnit: spec.currencyUnit,
            descriptionAr: `شحن ${spec.currencyUnit} ${spec.nameAr} (${spec.name}) فوري وآمن برقم المعرف (ID).`,
            idHelperAr: `افتح تطبيق ${spec.name}، اضغط على ملفك الشخصي في الأعلى، وانسخ رقم المعرف (ID) أسفل اسمك.`,
            imageUrl: imageToken,
            rateCoins: spec.sampleCoins ?? 2000,
            ratePriceCents: spec.samplePriceCents ?? 105,
            minCoins: Math.max(1, Math.min(100, spec.sampleCoins ?? 2000)),
            isActive: true,
            sortOrder: idx + 1,
          })
          .onConflictDoNothing({ target: apps.slug })
          .returning();

        const targetApp =
          insertedApp ??
          (await db.select().from(apps).where(eq(apps.slug, spec.slug)).limit(1))[0];

        if (!targetApp) continue;

        const [{ value: pkgCount }] = await db
          .select({ value: count() })
          .from(packages)
          .where(eq(packages.appId, targetApp.id));

        if (pkgCount === 0) {
          const defaultPkgs = buildDefaultPackages(spec);
          await db.insert(packages).values(
            defaultPkgs.map((p) => ({
              appId: targetApp.id,
              title: p.title,
              coinsAmount: p.coinsAmount,
              bonusCoins: p.bonusCoins,
              priceCents: p.priceCents,
              isActive: true,
              isPopular: p.isPopular,
              sortOrder: p.sortOrder,
            }))
          );
        }
      }
    } catch (error) {
      seedPromise = null;
      console.error('Database seed error:', error);
      throw new Error('تعذر تهيئة البيانات الأولية.', { cause: error });
    }
  })();

  return seedPromise;
}
