import { browser } from '$app/environment';
import { derived, get, writable } from 'svelte/store';

export type Locale = 'en' | 'bn';
export type TranslationVars = Record<string, string | number>;

const STORAGE_KEY = 'kuthuri.locale';
const COOKIE_KEY = 'kuthuri_locale';

/** English is the complete fallback dictionary; Bangla fills the core UI. */
const EN: Record<string, string> = {
  'nav.home': 'Home',
  'nav.search': 'Search',
  'nav.saved': 'Saved',
  'nav.messages': 'Messages',
  'nav.profile': 'Profile',
  'nav.rent': 'Rent',
  'nav.buy': 'Buy',
  'nav.areas': 'Areas',
  'nav.how': 'How it works',
  'nav.signin': 'Sign in',
  'nav.signout': 'Sign out',
  'nav.list': 'List your home',
  'nav.listShort': 'List home',
  'nav.owner': 'Owner',
  'nav.admin': 'Admin',
  'nav.demo': 'Demo data',
  'nav.notifications': 'Notifications',
  'nav.language': 'Switch to Bangla',
  'hero.badge': 'Verified homeowners across Dhaka',
  'hero.title': 'Find a home that feels like yours',
  'hero.subtitle':
    'Browse sunlit apartments directly from NID-verified owners in Dhanmondi, Banani, Uttara, and beyond with zero hidden broker fees.',
  'hero.rent': 'Rent',
  'hero.buy': 'Buy',
  'hero.area': 'Area',
  'hero.anyArea': 'Any area',
  'hero.budget': 'Budget',
  'hero.bedrooms': 'Bedrooms',
  'hero.any': 'Any',
  'hero.search': 'Search',
  'hero.homes': '{count} homes listed',
  'listing.verified': 'Verified owner',
  'listing.forRent': 'For rent',
  'listing.forSale': 'For sale',
  'listing.beds': '{count} beds',
  'listing.baths': '{count} baths',
  'listing.sqft': '{count} sqft',
  'listing.save': 'Save home',
  'listing.saved': 'Saved',
  'auth.welcome': 'Welcome to Kuthuri',
  'auth.subtitle': 'Sign in with your Bangladeshi mobile number to rent or buy directly.',
  'auth.mobile': 'Mobile number',
  'auth.name': 'Name (optional)',
  'auth.role': 'I am a',
  'auth.renter': 'Renter / buyer',
  'auth.homeowner': 'Homeowner',
  'auth.sendOtp': 'Send OTP',
  'auth.sending': 'Sending…',
  'auth.verify': 'Verify & sign in',
  'auth.verifying': 'Verifying…',
  'auth.demo': 'Demo accounts',
  'auth.customer': 'Customer',
  'auth.signin': 'Sign in',
  'auth.signout': 'Sign out',
  'auth.dashboard': 'Go to dashboard',
  'search.filters': 'Filters',
  'search.reset': 'Reset all',
  'search.type': 'Listing type',
  'search.any': 'Any',
  'search.results': 'Search results',
  'search.loading': 'Loading homes…',
  'dashboard.ownerPortal': 'Homeowner portal',
  'dashboard.welcome': 'Welcome back, {name}',
  'dashboard.add': 'Add a listing',
  'dashboard.myListings': 'My listings',
  'dashboard.payments': 'Payments',
  'dashboard.reviews': 'Reviews',
  'dashboard.offers': 'Offers',
  'dashboard.notifications': 'Notifications',
  'dashboard.renterPortal': 'Dhaka renter & buyer portal',
  'dashboard.adminConsole': 'Admin console',
  'common.loading': 'Loading…',
  'common.retry': 'Try again',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.send': 'Send',
  'common.close': 'Close'
};

const BN: Record<string, string> = {
  'nav.home': 'হোম',
  'nav.search': 'খুঁজুন',
  'nav.saved': 'সংরক্ষিত',
  'nav.messages': 'বার্তা',
  'nav.profile': 'প্রোফাইল',
  'nav.rent': 'ভাড়া',
  'nav.buy': 'কিনুন',
  'nav.areas': 'এলাকা',
  'nav.how': 'এটি কীভাবে কাজ করে',
  'nav.signin': 'সাইন ইন',
  'nav.signout': 'সাইন আউট',
  'nav.list': 'আপনার বাড়ি তালিকাভুক্ত করুন',
  'nav.listShort': 'বাড়ি তালিকা',
  'nav.owner': 'মালিক',
  'nav.admin': 'অ্যাডমিন',
  'nav.demo': 'ডেমো ডেটা',
  'nav.notifications': 'নোটিফিকেশন',
  'nav.language': 'Switch to English',
  'hero.badge': 'ঢাকা জুড়ে যাচাইকৃত বাড়ির মালিক',
  'hero.title': 'আপনার বাড়ি খুঁজুন',
  'hero.subtitle':
    'ধানমন্ডি, বনানী, উত্তরা ও আশপাশের এলাকায় এনআইডি-যাচাইকৃত মালিকের সরাসরি বাড়ি ব্রাউজ করুন, কোনো লুকানো ব্রোকার ফি ছাড়াই।',
  'hero.rent': 'ভাড়া',
  'hero.buy': 'কিনুন',
  'hero.area': 'এলাকা',
  'hero.anyArea': 'যেকোনো এলাকা',
  'hero.budget': 'বাজেট',
  'hero.bedrooms': 'বেডরুম',
  'hero.any': 'যেকোনো',
  'hero.search': 'খুঁজুন',
  'hero.homes': '{count}টি বাড়ি তালিকাভুক্ত',
  'listing.verified': 'যাচাইকৃত মালিক',
  'listing.forRent': 'ভাড়ার জন্য',
  'listing.forSale': 'বিক্রয়ের জন্য',
  'listing.beds': '{count} বেড',
  'listing.baths': '{count} বাথ',
  'listing.sqft': '{count} বর্গফুট',
  'listing.save': 'বাড়ি সংরক্ষণ করুন',
  'listing.saved': 'সংরক্ষিত',
  'auth.welcome': 'কুঠুরিতে স্বাগতম',
  'auth.subtitle': 'ভাড়া বা কেনার জন্য বাংলাদেশি মোবাইল নম্বর দিয়ে সাইন ইন করুন।',
  'auth.mobile': 'মোবাইল নম্বর',
  'auth.name': 'নাম (ঐচ্ছিক)',
  'auth.role': 'আমি একজন',
  'auth.renter': 'ভাড়াটে / ক্রেতা',
  'auth.homeowner': 'বাড়ির মালিক',
  'auth.sendOtp': 'OTP পাঠান',
  'auth.sending': 'পাঠানো হচ্ছে…',
  'auth.verify': 'যাচাই করে সাইন ইন',
  'auth.verifying': 'যাচাই করা হচ্ছে…',
  'auth.demo': 'ডেমো অ্যাকাউন্ট',
  'auth.customer': 'গ্রাহক',
  'auth.signin': 'সাইন ইন',
  'auth.signout': 'সাইন আউট',
  'auth.dashboard': 'ড্যাশবোর্ডে যান',
  'search.filters': 'ফিল্টার',
  'search.reset': 'সব রিসেট',
  'search.type': 'তালিকার ধরন',
  'search.any': 'যেকোনো',
  'search.results': 'খুঁজার ফলাফল',
  'search.loading': 'বাড়ি লোড হচ্ছে…',
  'dashboard.ownerPortal': 'বাড়ির মালিক পোর্টাল',
  'dashboard.welcome': 'আবার স্বাগতম, {name}',
  'dashboard.add': 'তালিকা যোগ করুন',
  'dashboard.myListings': 'আমার তালিকা',
  'dashboard.payments': 'পেমেন্ট',
  'dashboard.reviews': 'রিভিউ',
  'dashboard.offers': 'অফার',
  'dashboard.notifications': 'নোটিফিকেশন',
  'dashboard.renterPortal': 'ঢাকা ভাড়াটে ও ক্রেতা পোর্টাল',
  'dashboard.adminConsole': 'অ্যাডমিন কনসোল',
  'common.loading': 'লোড হচ্ছে…',
  'common.retry': 'আবার চেষ্টা করুন',
  'common.cancel': 'বাতিল',
  'common.save': 'সংরক্ষণ',
  'common.send': 'পাঠান',
  'common.close': 'বন্ধ করুন'
};

export const locale = writable<Locale>('en');

function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

function translate(current: Locale, key: string, vars?: TranslationVars): string {
  const template = (current === 'bn' ? BN[key] : undefined) ?? EN[key] ?? key;
  return interpolate(template, vars);
}

/** A store so every `$t(...)` in a Svelte template updates on locale changes. */
export const t = derived(locale, ($locale) => (key: string, vars?: TranslationVars) =>
  translate($locale, key, vars)
);

function persist(next: Locale): void {
  if (!browser) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
    document.cookie = `${COOKIE_KEY}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    // The in-memory locale still works when storage is restricted.
  }
  document.documentElement.lang = next;
}

export function setLocale(next: Locale): void {
  locale.set(next);
  persist(next);
}

/** Read the persisted choice after hydration to keep SSR HTML deterministic. */
export function initI18n(): void {
  if (!browser) return;
  let saved: Locale | undefined;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'bn') saved = stored;
  } catch {
    // Storage can be unavailable in privacy-restricted browsers.
  }
  if (!saved) {
    const cookie = document.cookie
      .split('; ')
      .find((part) => part.startsWith(`${COOKIE_KEY}=`))
      ?.split('=')[1];
    if (cookie === 'en' || cookie === 'bn') saved = cookie;
  }
  const next = saved ?? get(locale);
  locale.set(next);
  document.documentElement.lang = next;
}
