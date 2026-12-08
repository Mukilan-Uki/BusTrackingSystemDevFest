import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './Auth.jsx';

export const languages = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' };
const strings = {
  si: { 'Plan a journey': 'ගමනක් සැලසුම් කරන්න', 'Buses': 'බස් රථ', 'Routes': 'මාර්ග', 'Stops': 'නැවතුම්',
    'Live tracking': 'සජීවී නිරීක්ෂණය', 'Sign in': 'පිවිසෙන්න', 'Register': 'ලියාපදිංචි වන්න', 'Sign out': 'ඉවත් වන්න',
    'Dashboard': 'පාලක පුවරුව', 'Profile': 'පැතිකඩ', 'Search': 'සොයන්න', 'Loading…': 'පූරණය වෙමින්…',
    'Origin': 'ආරම්භය', 'Destination': 'ගමනාන්තය', 'Optional via': 'හරහා (විකල්ප)', 'About': 'පිළිබඳව', 'Retry': 'නැවත උත්සාහ කරන්න',
    'Direct journey': 'සෘජු ගමන', 'Halt check-in': 'නැවතුමේ පැමිණීම සටහන් කරන්න',
    'Weather and hazards': 'කාලගුණය සහ අවදානම්', 'Last-bus options': 'අවසන් බස් විකල්ප',
    'Transport assistant': 'ප්‍රවාහන සහායක', 'No journey found. Try selecting stops from the registry.': 'ගමනක් හමු නොවීය. ලැයිස්තුවෙන් නැවතුම් තෝරන්න.' },
  ta: { 'Plan a journey': 'பயணத்தைத் திட்டமிடுங்கள்', 'Buses': 'பேருந்துகள்', 'Routes': 'வழித்தடங்கள்', 'Stops': 'நிறுத்தங்கள்',
    'Live tracking': 'நேரடிக் கண்காணிப்பு', 'Sign in': 'உள்நுழைய', 'Register': 'பதிவு செய்ய', 'Sign out': 'வெளியேற',
    'Dashboard': 'கட்டுப்பாட்டுப் பலகை', 'Profile': 'சுயவிவரம்', 'Search': 'தேடுக', 'Loading…': 'ஏற்றுகிறது…',
    'Origin': 'தொடக்கம்', 'Destination': 'சேருமிடம்', 'Optional via': 'வழியாக (விருப்பம்)', 'About': 'பற்றி', 'Retry': 'மீண்டும் முயலவும்',
    'Direct journey': 'நேரடிப் பயணம்', 'Halt check-in': 'நிறுத்த வருகைப் பதிவு',
    'Weather and hazards': 'வானிலை மற்றும் அபாயங்கள்', 'Last-bus options': 'கடைசிப் பேருந்து மாற்றுகள்',
    'Transport assistant': 'போக்குவரத்து உதவியாளர்', 'No journey found. Try selecting stops from the registry.': 'பயணம் கிடைக்கவில்லை. பட்டியலில் இருந்து நிறுத்தங்களைத் தேர்ந்தெடுக்கவும்.' }
};
const LanguageContext = createContext({ language: 'en', t: (value) => value });

export function LanguageProvider({ children }) {
  const { user } = useAuth();
  const [choice, setChoice] = useState(() => {
    try { return localStorage.getItem('busmind.language'); } catch { return null; }
  });
  const language = user?.preferredLanguage ?? (choice in languages ? choice : 'en');
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  function setLanguage(value) {
    setChoice(value);
    try { localStorage.setItem('busmind.language', value); } catch { /* Preference remains in memory. */ }
  }
  return <LanguageContext.Provider value={{ language, setLanguage,
    t: (value) => strings[language]?.[value] ?? value }}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
export const localized = (value, language = 'en') => typeof value === 'string'
  ? value : value?.[language] || value?.en || '—';
