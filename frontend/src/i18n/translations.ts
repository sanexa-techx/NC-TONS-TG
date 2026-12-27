export type LanguageCode = 'en' | 'ru' | 'ur' | 'bn';
export type LanguagePreference = 'system' | LanguageCode;

export interface GuideStepCopy {
  tab: 'mining' | 'game' | 'missions' | 'friends' | 'wallet';
  badge: string;
  title: string;
  body: string;
  tip: string;
}

export interface TranslationDict {
  dir: 'ltr' | 'rtl';
  langName: string;
  nativeName: string;
  nav: { mining: string; game: string; missions: string; friends: string; wallet: string; admin: string };
  header: { guideBtn: string; langTitle: string; systemDefault: string; systemDetected: string; close: string };
  wallet: {
    title: string; subtitle: string; withdrawableGram: string; payoutReady: string;
    minedNc: string; swappable: string; convertToGram: string; fuelNc: string;
    miningTag: string; powersRig: string; swapTitle: string; withdrawNow: string;
  };
  mining: { timeRemaining: string; output: string; mined: string; boost: string; activateBoost: string; claimRewards: string };
  missions: { title: string; subtitle: string; promote: string; all: string; telegram: string; social: string; partners: string };
  guide: { headerBadge: string; stepOf: string; skip: string; back: string; next: string; finish: string; replayHint: string; steps: GuideStepCopy[] };
}

export const TRANSLATIONS: Record<LanguageCode, TranslationDict> = {
  en: {
    dir: 'ltr', langName: 'English', nativeName: 'English',
    nav: { mining: 'Mining', game: 'Arcade', missions: 'Tasks', friends: 'Friends', wallet: 'Wallet', admin: 'Admin' },
    header: { guideBtn: 'Guide', langTitle: 'Select Language', systemDefault: 'System Default', systemDetected: 'Auto-detects your device/Telegram language', close: 'Close' },
    wallet: {
      title: 'Wallet & Payouts', subtitle: 'Withdraw mined GRAM to your wallet', withdrawableGram: 'Withdrawable $GRAM', payoutReady: 'PAYOUT READY',
      minedNc: 'Mined $NC', swappable: 'SWAPPABLE', convertToGram: 'Convert to $GRAM below', fuelNc: 'Fuel $NC',
      miningTag: 'MINING', powersRig: 'Powers your Mining Rig', swapTitle: 'Swap Mined $NC → $GRAM', withdrawNow: 'Withdraw GRAM Now',
    },
    mining: { timeRemaining: 'Time Remaining', output: 'OUTPUT', mined: 'MINED', boost: 'BOOST', activateBoost: 'ACTIVATE BOOST', claimRewards: 'CLAIM REWARDS' },
    missions: { title: 'Missions Marketplace', subtitle: 'Complete tasks or promote channels', promote: 'Promote', all: 'All', telegram: 'Telegram', social: 'Social', partners: 'Partners' },
    guide: {
      headerBadge: 'PLAYER GUIDE', stepOf: 'Step {current} of {total}', skip: 'Skip', back: 'Back', next: 'Next', finish: 'Start Earning',
      replayHint: 'Tap the ? button at the top anytime to replay.',
      steps: [
        { tab: 'mining', badge: '1. WELCOME TO NC GRAM', title: 'Two Currencies, One Goal: Real $GRAM', body: 'Fuel $NC powers your rig, Mined $NC swaps into real $GRAM, plus direct $GRAM rewards.', tip: 'Switch language anytime using the globe icon at the top.' },
        { tab: 'mining', badge: '2. MINING RIG', title: 'Keep Your Battery Charged & Claim Rewards', body: 'Your Mining Rig generates Mined $NC and $GRAM while charged. Tap ACTIVATE BOOST to recharge and CLAIM REWARDS to collect.', tip: 'Upgrade your Miner Level to multiply your $GRAM/s speed.' },
        { tab: 'game', badge: '3. ARCADE GAMES', title: 'Play 6 Full-Screen Mini-Games', body: 'Play Arrow Archery, Candy Crush, 2048 Neon, Memory Flip, Turbo Car Race, and Color Tube Sort for extra $NC and $GRAM.', tip: 'Use the Back or X button at the top anytime to exit a game.' },
        { tab: 'missions', badge: '4. TASKS & MISSIONS', title: 'Complete Missions, Reactions & Daily Streaks', body: 'Join channels, react to announcements (bot auto-verified), claim repeating missions, and complete ad combos.', tip: 'Repeating missions reset automatically after their timer.' },
        { tab: 'friends', badge: '5. FRIENDS & SQUAD', title: 'Invite Friends & Earn Lifetime Commissions', body: 'Share your invite link in Friends for instant $NC & $GRAM bonuses and Squad Milestone payouts.', tip: 'Tap Claim Commissions whenever your friends stay active.' },
        { tab: 'wallet', badge: '6. WALLET, SWAP & PAYOUTS', title: 'Swap Mined $NC to $GRAM & Withdraw', body: 'Swap Mined $NC into withdrawable $GRAM. Invite 3 unique friends for your 1st withdrawal, +2 for your 2nd (free after — no multi-accounts), clear the Daily Ad Gate, and withdraw $GRAM.', tip: 'Tap the ? Guide button at the top anytime to replay!' },
        { tab: 'mining', badge: '7. NOTIFICATIONS & ADMIN SUPPORT', title: 'Message Admin & Get Live Replies', body: 'Tap the Bell (🔔) icon in the top profile bar (or Profile → Message Admin) to send a direct message with a topic. Your Name, Telegram ID & stats attach automatically. Admin replies arrive both in the Bell badge and via @nctongrambot DM.', tip: 'Tap the ? Guide button at the top anytime to replay!' },
      ],
    },
  },
  ru: {
    dir: 'ltr', langName: 'Russian', nativeName: 'Русский',
    nav: { mining: 'Майнинг', game: 'Игры', missions: 'Задания', friends: 'Друзья', wallet: 'Кошелёк', admin: 'Админ' },
    header: { guideBtn: 'Гид', langTitle: 'Выберите язык', systemDefault: 'Язык системы', systemDetected: 'Автоопределение языка Telegram / устройства', close: 'Закрыть' },
    wallet: {
      title: 'Кошелёк и Выплаты', subtitle: 'Выводите добытые GRAM на свой кошелёк', withdrawableGram: 'Доступно $GRAM', payoutReady: 'ГОТОВО',
      minedNc: 'Добыто $NC', swappable: 'ОБМЕН', convertToGram: 'Обменяйте на $GRAM ниже', fuelNc: 'Топливо $NC',
      miningTag: 'МАЙНИНГ', powersRig: 'Питает майнинг-ферму', swapTitle: 'Обмен Mined $NC → $GRAM', withdrawNow: 'Вывести GRAM сейчас',
    },
    mining: { timeRemaining: 'Осталось времени', output: 'ДОХОД', mined: 'ДОБЫТО', boost: 'БУСТ', activateBoost: 'АКТИВИРОВАТЬ БУСТ', claimRewards: 'ЗАБРАТЬ НАГРАДЫ' },
    missions: { title: 'Биржа заданий', subtitle: 'Выполняйте задания и получайте награды', promote: 'Реклама', all: 'Все', telegram: 'Telegram', social: 'Соцсети', partners: 'Партнёры' },
    guide: {
      headerBadge: 'ГИД ИГРОКА', stepOf: 'Шаг {current} из {total}', skip: 'Пропустить', back: 'Назад', next: 'Далее', finish: 'Начать заработок',
      replayHint: 'Нажмите ? сверху в любое время, чтобы открыть гид снова.',
      steps: [
        { tab: 'mining', badge: '1. ДОБРО ПОЖАЛОВАТЬ В NC GRAM', title: 'Две валюты — одна цель: реальные $GRAM', body: 'Топливо $NC питает ферму, а Mined $NC обмениваются на реальные $GRAM.', tip: 'Смените язык в любой момент через глобус сверху.' },
        { tab: 'mining', badge: '2. МАЙНИНГ-ФЕРМА', title: 'Заряжайте батарею и забирайте награды', body: 'Ферма добывает Mined $NC и $GRAM автоматически. Нажимайте АКТИВИРОВАТЬ БУСТ и ЗАБРАТЬ НАГРАДЫ.', tip: 'Повышайте уровень майнера для роста скорости $GRAM/с.' },
        { tab: 'game', badge: '3. АРКАДНЫЕ ИГРЫ', title: '6 полноэкранных мини-игр', body: 'Играйте в Arrow Archery, Candy Crush, 2048 Neon, Memory Flip, Turbo Car Race и Color Tube Sort.', tip: 'Кнопки Назад и X всегда закреплены сверху.' },
        { tab: 'missions', badge: '4. ЗАДАНИЯ И МИССИИ', title: 'Миссии, реакции и ежедневный вход', body: 'Подписывайтесь на каналы, ставьте реакции на анонсы (бот проверяет сам) и выполняйте повторяемые миссии.', tip: 'Повторяемые миссии обновляются по таймеру.' },
        { tab: 'friends', badge: '5. ДРУЗЬЯ И КОМАНДА', title: 'Приглашайте друзей и получайте комиссии', body: 'Делитесь ссылкой и получайте бонусы $NC и $GRAM за каждого приглашённого.', tip: 'Забирайте комиссии, когда друзья активны.' },
        { tab: 'wallet', badge: '6. КОШЕЛЁК, ОБМЕН И ВЫВОД', title: 'Обменивайте Mined $NC на $GRAM и выводите', body: 'Обменяйте Mined $NC на $GRAM. Пригласите 3 уникальных друзей для 1-го вывода, +2 для 2-го (далее без ограничений — мультиаккаунты запрещены), пройдите Ad Gate и выводите $GRAM.', tip: 'Нажмите ? сверху, чтобы пройти гид снова!' },
        { tab: 'mining', badge: '7. УВЕДОМЛЕНИЯ И ПОДДЕРЖКА', title: 'Напишите админу и получайте ответы', body: 'Нажмите на колокольчик (🔔) в верхней панели профиля (или Профиль → Message Admin), выберите тему и отправьте сообщение. Имя и Telegram ID прикрепятся автоматически, а ответ придёт в приложение и в @nctongrambot.', tip: 'Нажмите ? сверху, чтобы пройти гид снова!' },
      ],
    },
  },
  ur: {
    dir: 'rtl', langName: 'Urdu', nativeName: 'اردو',
    nav: { mining: 'مائننگ', game: 'گیمز', missions: 'ٹاسکس', friends: 'دوست', wallet: 'والٹ', admin: 'ایڈمن' },
    header: { guideBtn: 'گائیڈ', langTitle: 'زبان منتخب کریں', systemDefault: 'سسٹم ڈیفالٹ', systemDetected: 'ڈیوائس یا ٹیلیگرام کی زبان خودکار منتخب ہوگی', close: 'بند کریں' },
    wallet: {
      title: 'والٹ اور ادائیگیاں', subtitle: 'مائن کیے گئے GRAM والٹ میں نکالیں', withdrawableGram: 'نکالنے کے قابل $GRAM', payoutReady: 'تیار',
      minedNc: 'مائنڈ $NC', swappable: 'تبدیل کریں', convertToGram: 'نیچے $GRAM میں تبدیل کریں', fuelNc: 'فیول $NC',
      miningTag: 'مائننگ', powersRig: 'مائننگ رگ چلاتا ہے', swapTitle: 'Mined $NC → $GRAM تبدیل کریں', withdrawNow: 'ابھی GRAM نکالیں',
    },
    mining: { timeRemaining: 'باقی وقت', output: 'پیداوار', mined: 'مائنڈ', boost: 'بوسٹ', activateBoost: 'بوسٹ فعال کریں', claimRewards: 'انعام حاصل کریں' },
    missions: { title: 'مشنز مارکیٹ', subtitle: 'ٹاسک مکمل کریں اور انعام جیتیں', promote: 'پروموٹ', all: 'سب', telegram: 'ٹیلیگرام', social: 'سوشل', partners: 'پارٹنرز' },
    guide: {
      headerBadge: 'پلیئر گائیڈ', stepOf: 'مرحلہ {current} از {total}', skip: 'چھوڑیں', back: 'پیچھے', next: 'اگلا', finish: 'کمائی شروع کریں',
      replayHint: 'کسی بھی وقت اوپر موجود ? بٹن دبا کر گائیڈ دوبارہ دیکھیں۔',
      steps: [
        { tab: 'mining', badge: '1. NC GRAM میں خوش آمدید', title: 'دو کرنسیاں، ایک مقصد: اصلی $GRAM', body: 'فیول $NC مائننگ رگ چلاتا ہے اور Mined $NC اصلی $GRAM میں تبدیل ہوتا ہے۔', tip: 'اوپر گلوب بٹن سے کسی بھی وقت زبان تبدیل کریں۔' },
        { tab: 'mining', badge: '2. مائننگ رگ', title: 'بیٹری چارج رکھیں اور انعام حاصل کریں', body: 'رگ چارج ہونے پر خودکار Mined $NC اور $GRAM بناتی ہے۔ ریچارج اور کلیم کریں۔', tip: 'تیز $GRAM/s رفتار کے لیے مائنر لیول بڑھائیں۔' },
        { tab: 'game', badge: '3. آرکیڈ گیمز', title: '6 فل اسکرین منی گیمز کھیلیں', body: 'Arrow Archery، Candy Crush، 2048 Neon اور دیگر گیمز کھیل کر اضافی $NC اور $GRAM کمائیں۔', tip: 'گیم کے اوپر Back اور X بٹن ہمیشہ موجود رہتے ہیں۔' },
        { tab: 'missions', badge: '4. ٹاسکس اور مشنز', title: 'مشنز، چینل ری ایکشن اور روزانہ اسٹریکس', body: 'اعلانات پر ری ایکشن دیں (بوٹ خودکار تصدیق کرتا ہے) اور ریپیٹ مشنز مکمل کریں۔', tip: 'ریپیٹ مشنز ٹائمر کے بعد دوبارہ دستیاب ہوتے ہیں۔' },
        { tab: 'friends', badge: '5. دوست اور ٹیم', title: 'دوستوں کو مدعو کریں اور کمیشن کمائیں', body: 'اپنا ریفرل لنک شیئر کریں اور ہر دوست پر $NC اور $GRAM بونس حاصل کریں۔', tip: 'اپنے کمیشن باقاعدگی سے کلیم کریں۔' },
        { tab: 'wallet', badge: '6. والٹ، سویپ اور نکلوانا', title: 'Mined $NC کو $GRAM میں بدلیں اور نکالیں', body: 'Mined $NC کو $GRAM میں بدلیں۔ پہلے ودڈرا کے لیے 3 دوست، دوسرے کے لیے 2 مزید دوست (اس کے بعد فری، ملٹی اکاؤنٹس منع ہیں) اور ڈیلی ایڈ گیٹ مکمل کر کے نکلوائیں۔', tip: 'دوبارہ گائیڈ کے لیے اوپر ? بٹن دبائیں!' },
        { tab: 'mining', badge: '7. نوٹیفکیشنز اور ایڈمن سپورٹ', title: 'ایڈمن کو میسج کریں اور جواب پائیں', body: 'اوپر پروفائل بار میں گھنٹی (🔔) دبائیں یا پروفائل میں Message Admin کھولیں، موضوع چنیں اور میسج بھیجیں۔ آپ کا نام اور آئی ڈی خود شامل ہو جائے گی اور ایڈمن کا جواب ایپ اور @nctongrambot دونوں میں ملے گا۔', tip: 'دوبارہ گائیڈ کے لیے اوپر ? بٹن دبائیں!' },
      ],
    },
  },
  bn: {
    dir: 'ltr', langName: 'Bangla', nativeName: 'বাংলা',
    nav: { mining: 'মাইনিং', game: 'গেমস', missions: 'টাস্ক', friends: 'বন্ধু', wallet: 'ওয়ালেট', admin: 'অ্যাডমিন' },
    header: { guideBtn: 'গাইড', langTitle: 'ভাষা নির্বাচন করুন', systemDefault: 'সিস্টেম ডিফল্ট', systemDetected: 'ডিভাইস বা টেলিগ্রামের ভাষা স্বয়ংক্রিয়ভাবে নেবে', close: 'বন্ধ করুন' },
    wallet: {
      title: 'ওয়ালেট ও উইথড্র', subtitle: 'আপনার মাইন করা GRAM ওয়ালেটে তুলুন', withdrawableGram: 'উইথড্রযোগ্য $GRAM', payoutReady: 'রেডি',
      minedNc: 'মাইনড $NC', swappable: 'সোয়াপযোগ্য', convertToGram: 'নিচে $GRAM এ কনভার্ট করুন', fuelNc: 'ফুয়েল $NC',
      miningTag: 'মাইনিং', powersRig: 'আপনার মাইনিং রিগ চালায়', swapTitle: 'Mined $NC → $GRAM সোয়াপ করুন', withdrawNow: 'এখনই GRAM তুলুন',
    },
    mining: { timeRemaining: 'বাকি সময়', output: 'আউটপুট', mined: 'মাইনড', boost: 'বুস্ট', activateBoost: 'বুস্ট চালু করুন', claimRewards: 'রিওয়ার্ড সংগ্রহ করুন' },
    missions: { title: 'মিশন মার্কেটপ্লেস', subtitle: 'টাস্ক সম্পন্ন করুন ও রিওয়ার্ড জিতুন', promote: 'প্রোমোট', all: 'সব', telegram: 'টেলিগ্রাম', social: 'সোশ্যাল', partners: 'পার্টনার' },
    guide: {
      headerBadge: 'প্লেয়ার গাইড', stepOf: 'ধাপ {current} / {total}', skip: 'এড়িয়ে যান', back: 'পিছনে', next: 'পরবর্তী', finish: 'আয় শুরু করুন',
      replayHint: 'যেকোনো সময় উপরের ? বাটনে ট্যাপ করে গাইড আবার দেখুন।',
      steps: [
        { tab: 'mining', badge: '১. NC GRAM-এ স্বাগতম', title: 'দুটি কারেন্সি, একটি লক্ষ্য: আসল $GRAM', body: 'ফুয়েল $NC আপনার রিগ চালায়, আর Mined $NC সরাসরি আসল $GRAM-এ সোয়াপ করা যায়।', tip: 'উপরের গ্লোব আইকনে ট্যাপ করে যেকোনো সময় ভাষা পাল্টান।' },
        { tab: 'mining', badge: '২. মাইনিং রিগ', title: 'ব্যাটারি চার্জ রাখুন এবং রিওয়ার্ড সংগ্রহ করুন', body: 'চার্জ থাকলে রিগ স্বয়ংক্রিয়ভাবে Mined $NC ও $GRAM তৈরি করে। বুস্ট চালু করুন ও রিওয়ার্ড তুলুন।', tip: 'মাইনার লেভেল বাড়ালে $GRAM/s স্পিড বাড়ে।' },
        { tab: 'game', badge: '৩. আর্কেড গেমস', title: '৬টি ফুল-স্ক্রিন মিনি-গেম খেলুন', body: 'Arrow Archery, Candy Crush, 2048 Neon, Memory Flip, Car Race ও Color Tube Sort খেলে $NC ও $GRAM জিতুন।', tip: 'খেলার সময় উপরের Back বা X বাটনে ট্যাপ করে বের হতে পারবেন।' },
        { tab: 'missions', badge: '৪. টাস্ক ও মিশন', title: 'মিশন, চ্যানেল রিঅ্যাকশন ও ডেইলি স্ট্রিক', body: 'চ্যানেল অ্যানাউন্সমেন্টে রিঅ্যাকশন দিন (বট অটো-ভেরিফাই করে) এবং রিপিট মিশন সম্পন্ন করুন।', tip: 'রিপিট মিশন টাইমার শেষ হলে আবার করা যায়।' },
        { tab: 'friends', badge: '৫. বন্ধু ও স্কোয়াড', title: 'বন্ধুদের ইনভাইট করুন ও কমিশন পান', body: 'রেফারেল লিংক শেয়ার করে প্রতিটি বন্ধুর জন্য $NC ও $GRAM বোনাস ও মাইলস্টোন রিওয়ার্ড জিতুন।', tip: 'বন্ধুরা সক্রিয় থাকলে কমিশন ক্লেইম করুন।' },
        { tab: 'wallet', badge: '৬. ওয়ালেট, সোয়াপ ও উইথড্র', title: 'Mined $NC থেকে $GRAM সোয়াপ ও উইথড্র করুন', body: 'Mined $NC সোয়াপ করে $GRAM করুন। ১ম উইথড্রর জন্য ৩ জন আসল বন্ধু, ২য় উইথড্রর জন্য আরও ২ জন বন্ধু (এরপর ফ্রি, মাল্টি-অ্যাকাউন্ট গ্রহণযোগ্য নয়) ও ডেইলি অ্যাড গেট পূরণ করে উইথড্র করুন।', tip: 'যেকোনো সময় উপরের ? গাইড বাটনে ট্যাপ করে আবার দেখুন!' },
        { tab: 'mining', badge: '৭. নোটিফিকেশন ও অ্যাডমিন সাপোর্ট', title: 'অ্যাডমিনকে মেসেজ পাঠান ও রিপ্লাই পান', body: 'উপরের প্রোফাইল বারে বেল (🔔) আইকনে ট্যাপ করুন (অথবা প্রোফাইল → Message Admin), টপিক সিলেক্ট করে মেসেজ পাঠান। আপনার নাম ও টেলিগ্রাম আইডি অটোমেটিক যুক্ত হবে এবং অ্যাডমিনের রিপ্লাই অ্যাপ ও @nctongrambot উভয় জায়গায় পাবেন।', tip: 'যেকোনো সময় উপরের ? গাইড বাটনে ট্যাপ করে আবার দেখুন!' },
      ],
    },
  },
};
