// English and Urdu labels. In Phase 4 the navigation, Home, Profile and screen
// titles are translated; the other screens still show English text.
import { useStore } from './store.js';

const ur = {
  Home: 'ہوم',
  'Search Bus': 'بس تلاش کریں',
  'AI Chatbot': 'اے آئی چیٹ بوٹ',
  Profile: 'پروفائل',
  'Find your bus': 'اپنی بس تلاش کریں',
  'Search by Stop': 'اسٹاپ سے تلاش',
  'I am at a stop. Which buses come here?': 'میں اسٹاپ پر ہوں۔ یہاں کون سی بسیں آتی ہیں؟',
  'Search by Destination': 'منزل سے تلاش',
  'I know where I am going. Which bus goes there?': 'مجھے معلوم ہے کہاں جانا ہے۔ کون سی بس وہاں جاتی ہے؟',
  'Friday Shuttle': 'جمعہ شٹل',
  'Registration closes Thursday 6 PM': 'رجسٹریشن جمعرات شام 6 بجے بند ہوگی',
  'Registration opens Saturday': 'رجسٹریشن ہفتے کو کھلے گی',
  Register: 'رجسٹر کریں',
  'Buy a Ticket': 'ٹکٹ خریدیں',
  'Rs 300 · 5 PM bus · any day except Friday': '300 روپے · شام 5 بجے کی بس · جمعہ کے سوا کوئی بھی دن',
  Buy: 'خریدیں',
  Announcements: 'اعلانات',
  'All bus routes': 'تمام بس روٹس',
  'See all': 'سب دیکھیں',
  'My Tickets': 'میرے ٹکٹ',
  Settings: 'ترتیبات',
  Notifications: 'اطلاعات',
  Language: 'زبان',
  'Admin portal': 'ایڈمن پورٹل',
  'Sign in': 'سائن اِن',
  'Sign out': 'سائن آؤٹ',
  'Roll number': 'رول نمبر',
  'Hostel resident': 'ہاسٹل رہائشی',
  'Day scholar': 'ڈے اسکالر',
  'Sign in to buy tickets and register for the Friday shuttle.': 'ٹکٹ خریدنے اور جمعہ شٹل کے لیے سائن اِن کریں۔',
  English: 'English',
  Urdu: 'اردو',
};

export function useT() {
  const lang = useStore((s) => s.lang);
  return (key) => (lang === 'ur' && ur[key]) || key;
}
