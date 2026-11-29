// phrasebook.js - short, polite bargaining phrases the app can say in the
// language the user names, even with no AI key configured.
//
// Each phrase has a native-script form (spoken with that language's voice when
// the device has one) and a roman form (spoken with the Hindi voice when the
// device has no voice for that language, so the user still hears something).

export const LANGUAGES = [
  { code: 'hi', name: 'Hindi', tag: 'hi-IN', aliases: ['hindi', 'hindee'] },
  { code: 'kn', name: 'Kannada', tag: 'kn-IN', aliases: ['kannada', 'kanada', 'kannad', 'bangalore kannada'] },
  { code: 'ta', name: 'Tamil', tag: 'ta-IN', aliases: ['tamil', 'tamizh', 'tamila'] },
  { code: 'te', name: 'Telugu', tag: 'te-IN', aliases: ['telugu', 'telgu'] },
  { code: 'mr', name: 'Marathi', tag: 'mr-IN', aliases: ['marathi', 'marati'] },
  { code: 'bn', name: 'Bengali', tag: 'bn-IN', aliases: ['bengali', 'bangla', 'bengoli'] },
  { code: 'ml', name: 'Malayalam', tag: 'ml-IN', aliases: ['malayalam', 'malyalam'] },
  { code: 'gu', name: 'Gujarati', tag: 'gu-IN', aliases: ['gujarati', 'gujrati'] },
  { code: 'pa', name: 'Punjabi', tag: 'pa-IN', aliases: ['punjabi', 'panjabi'] },
  { code: 'ur', name: 'Urdu', tag: 'ur-IN', aliases: ['urdu'] },
  { code: 'or', name: 'Odia', tag: 'or-IN', aliases: ['odia', 'oriya'] },
  { code: 'as', name: 'Assamese', tag: 'as-IN', aliases: ['assamese', 'asamiya'] },
  { code: 'en', name: 'English', tag: 'en-IN', aliases: ['english', 'angrezi'] }
];

const PHRASES = {
  hi: {
    too_high: (n) => [`ये बहुत ज़्यादा है, मैं ${n} दूँगा।`, `Ye bahut zyada hai, main ${n} dunga.`],
    ask_lower: () => ['थोड़ा कम कीजिए, ठीक दाम बताइए।', 'Thoda kam kijiye, theek daam bataiye.']
  },
  kn: {
    too_high: (n) => [`ಇಷ್ಟು ಜಾಸ್ತಿ ಆಗುತ್ತೆ, ನಾನು ${n} ಕೊಡ್ತೀನಿ.`, `Ishtu jaasti aagutte, naanu ${n} kodtini.`],
    ask_lower: () => ['ಸ್ವಲ್ಪ ಕಮ್ಮಿ ಮಾಡಿ, ಒಳ್ಳೆ ಬೆಲೆ ಹೇಳಿ.', 'Swalpa kammi maadi, oLLE bele heli.']
  },
  ta: {
    too_high: (n) => [`இது ரொம்ப ஜாஸ்தி, நான் ${n} தர்றேன்.`, `Idhu romba jaasthi, naan ${n} tharen.`],
    ask_lower: () => ['கொஞ்சம் குறைச்சு சொல்லுங்க, நல்ல விலை சொல்லுங்க.', 'Konjam kuraichu sollunga, nalla vilai sollunga.']
  },
  te: {
    too_high: (n) => [`ఇది చాలా ఎక్కువ, నేను ${n} ఇస్తాను.`, `Idi chaala ekkuva, nenu ${n} istaanu.`],
    ask_lower: () => ['కొంచెం తగ్గించండి, మంచి ధర చెప్పండి.', 'Konchem tagginchandi, manchi dhara cheppandi.']
  },
  mr: {
    too_high: (n) => [`हे खूप जास्त आहे, मी ${n} देईन.`, `He khoop jaast aahe, mi ${n} dein.`],
    ask_lower: () => ['थोडं कमी करा, बरं भाव सांगा.', 'Thoda kami kara, baram bhaav saanga.']
  },
  bn: {
    too_high: (n) => [`এটা অনেক বেশি, আমি ${n} দেব.`, `Eta onek beshi, ami ${n} deb.`],
    ask_lower: () => ['একটু কম করুন, ভালো দাম বলুন.', 'Ektu kom korun, bhalo dam bolun.']
  },
  ml: {
    too_high: (n) => [`ഇത് വളരെ കൂടുതലാണ്, ഞാൻ ${n} തരാം.`, `Ithu valare kooduthalaanu, njaan ${n} tharaam.`],
    ask_lower: () => ['അൽപം കുറയ്ക്കാമോ, നല്ല വില പറയൂ.', 'Alpam kuraykkamo, nalla vila parayoo.']
  },
  gu: {
    too_high: (n) => [`આ ઘણું વધારે છે, હું ${n} આપીશ.`, `Aa ghanu vadhaare chhe, hu ${n} aapish.`],
    ask_lower: () => ['થોડું ઓછું કરો, સારો ભાવ કહો.', 'Thodu ochhu karo, saaro bhaav kaho.']
  },
  pa: {
    too_high: (n) => [`ਇਹ ਬਹੁਤ ਜ਼ਿਆਦਾ ਹੈ, ਮੈਂ ${n} ਦੇਵਾਂਗਾ.`, `Eh bahut zyada hai, main ${n} devaanga.`],
    ask_lower: () => ['ਥੋੜ੍ਹਾ ਘੱਟ ਕਰੋ, ਵਧੀਆ ਭਾਅ ਦੱਸੋ.', 'Thoda ghatt karo, vadhia bhaa dasso.']
  },
  ur: {
    too_high: (n) => [`یہ بہت زیادہ ہے، میں ${n} دوں گا۔`, `Ye bahut zyada hai, main ${n} dunga.`],
    ask_lower: () => ['تھوڑا کم کیجیے، ٹھیک دام بتائیے۔', 'Thoda kam kijiye, theek daam bataiye.']
  },
  or: {
    too_high: (n) => [`ଏହା ବହୁତ ଅଧିକ, ମୁଁ ${n} ଦେବି.`, `Eha bahuta adhika, mun ${n} debi.`],
    ask_lower: () => ['ଟିକେ କମ୍ କରନ୍ତୁ, ଭଲ ଦାମ କୁହନ୍ତୁ.', 'Tike kam karantu, bhala dama kahantu.']
  },
  as: {
    too_high: (n) => [`এইটো বহুত বেছি, মই ${n} দিম.`, `Eito bohut beshi, moi ${n} dim.`],
    ask_lower: () => ['অলপ কম কৰক, ভাল দাম কওক.', 'Olop kom korok, bhal dam kowk.']
  },
  en: {
    too_high: (n) => [`That's a bit high. I can pay ${n}.`, `That's a bit high. I can pay ${n}.`],
    ask_lower: () => ['Please make it a little lower, what is your best price?', 'Please make it a little lower, what is your best price?']
  }
};

export function getLanguage(nameOrCode) {
  if (!nameOrCode) return null;
  const q = String(nameOrCode).toLowerCase().trim();
  return (
    LANGUAGES.find((l) => l.code === q) ||
    LANGUAGES.find((l) => l.name.toLowerCase() === q) ||
    LANGUAGES.find((l) => l.aliases.includes(q)) ||
    null
  );
}

export function findLanguageIn(text) {
  const low = ' ' + String(text || '').toLowerCase() + ' ';
  let best = null;
  for (const lang of LANGUAGES) {
    for (const alias of lang.aliases) {
      if (low.includes(' ' + alias + ' ') || low.includes(' ' + alias + ',')) {
        if (!best || alias.length > best.alias.length) best = { lang, alias };
      }
    }
  }
  return best ? best.lang : null;
}

/**
 * @param {string} code language code
 * @param {'too_high'|'ask_lower'} kind
 * @param {{number?:number, romanNumber?:string}} opts
 * @returns {{native:string, roman:string, name:string, tag:string}|null}
 */
export function phrase(code, kind = 'too_high', opts = {}) {
  const lang = getLanguage(code);
  if (!lang) return null;
  const table = PHRASES[lang.code] || PHRASES.hi;
  const builder = table[kind] || table.too_high;
  const [native, roman] = builder(opts.number ?? '');
  return { native, roman, name: lang.name, tag: lang.tag, code: lang.code };
}
