import type { Landmark, Lang, Relation, SectorId } from './types'

const REL_HI = { behind: 'के पीछे', near: 'के पास', front: 'के सामने', inside: 'में' }

const REL: Record<Lang, Record<NonNullable<Relation>, string>> = {
  hi: REL_HI,
  // TODO native-speaker check
  ml: { behind: 'പിന്നിൽ', near: 'അടുത്ത്', front: 'മുന്നിൽ', inside: 'ഉള്ളിൽ' },
  // TODO native-speaker check
  bn: { behind: 'পিছনে', near: 'কাছে', front: 'সামনে', inside: 'ভিতরে' },
  en: { behind: 'behind', near: 'near', front: 'facing', inside: 'inside' },
}
export const landmarkPhrase = (lang: Lang, lm: Pick<Landmark, 'names'>, rel: Relation | null) => {
  const name = lm.names[lang]
  if (!rel) return name
  const phrase = lang === 'en' ? `${REL.en[rel]} ${name}` : `${name} ${REL[lang][rel]}`
  // readBack caps at 3 words; a truncated phrase would dangle the relation, so drop it
  return wordCount(phrase) > 3 ? name : phrase
}
const capNote = (note: string | null) => note?.split(/\s+/).filter(Boolean).slice(0, 5).join(' ') ?? null

interface T {
  readBack: (n: number, note: string | null, lm: string) => string
  askLandmark: string; askSector: string; rescued: string
  familyFound: (dest: string) => string; familyNone: string
  sectorAnswer: (s: SectorId, n: number, crit: number, min: number) => string
  silence: string
}

const T: Record<Lang, T> = {
  hi: {
    readBack: (n, note, lm) => `${n} लोग, ${note ? note + ', ' : ''}${lm}। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।`,
    askLandmark: 'पास में कोई स्कूल या मंदिर है?',
    askSector: 'कौनसा सेक्टर?',
    rescued: 'आपके लोग बचा लिए गए। यह संदेश आगे मत भेजिए।',
    familyFound: d => `एक मिलती-जुलती रिपोर्ट मिली, ${d} भेजी गई। वॉलंटियर पुष्टि करके कॉल करेगा।`,
    familyNone: 'अभी कोई मिलती रिपोर्ट नहीं। मिलते ही कॉल करेंगे।',
    sectorAnswer: (s, n, c, m) => `सेक्टर ${s} में ${n} लोग, ${c} क्रिटिकल, सबसे पुरानी रिक्वेस्ट ${m} मिनट की।`,
    silence: 'कृपया बोलिए, हम सुन रहे हैं।',
  },
  // TODO native-speaker check
  ml: {
    readBack: (n, note, lm) => `${n} ആളുകൾ, ${note ? note + ', ' : ''}${lm}. ടീമിനെ അറിയിച്ചു. തെറ്റാണെങ്കിൽ 'തെറ്റ്' എന്ന് പറയൂ.`,
    askLandmark: 'അടുത്ത് സ്കൂളോ അമ്പലമോ ഉണ്ടോ?',
    askSector: 'ഏത് സെക്ടർ?',
    rescued: 'നിങ്ങളുടെ ആളുകളെ രക്ഷിച്ചു. ഈ സന്ദേശം ഇനി ഫോർവേഡ് ചെയ്യരുത്.',
    familyFound: d => `ഒത്തുപോകുന്ന ഒരു റിപ്പോർട്ട് കിട്ടി, ${d} അയച്ചു. വോളന്റിയർ ഉറപ്പാക്കി വിളിക്കും.`,
    familyNone: 'ഇപ്പോൾ ഒത്തുപോകുന്ന റിപ്പോർട്ട് ഇല്ല. കിട്ടിയാൽ ഉടൻ വിളിക്കും.',
    sectorAnswer: (s, n, c, m) => `സെക്ടർ ${s} ൽ ${n} ആളുകൾ, ${c} ക്രിട്ടിക്കൽ, ഏറ്റവും പഴയ അഭ്യർത്ഥന ${m} മിനിറ്റ്.`,
    silence: 'ദയവായി സംസാരിക്കൂ, ഞങ്ങൾ കേൾക്കുന്നുണ്ട്.',
  },
  // TODO native-speaker check
  bn: {
    readBack: (n, note, lm) => `${n} জন, ${note ? note + ', ' : ''}${lm}। দলকে জানানো হয়েছে। ভুল হলে 'ভুল' বলুন।`,
    askLandmark: 'কাছে কোনো স্কুল বা মন্দির আছে?',
    askSector: 'কোন সেক্টর?',
    rescued: 'আপনার লোকজনকে উদ্ধার করা হয়েছে। এই বার্তা আর ফরোয়ার্ড করবেন না।',
    familyFound: d => `একটি মিলে যাওয়া রিপোর্ট পাওয়া গেছে, ${d} পাঠানো হয়েছে। স্বেচ্ছাসেবক নিশ্চিত করে ফোন করবেন।`,
    familyNone: 'এখন কোনো মিলে যাওয়া রিপোর্ট নেই। পেলেই ফোন করব।',
    sectorAnswer: (s, n, c, m) => `সেক্টর ${s} এ ${n} জন, ${c} জন ক্রিটিকাল, সবচেয়ে পুরনো অনুরোধ ${m} মিনিটের।`,
    silence: 'দয়া করে বলুন, আমরা শুনছি।',
  },
  en: {
    readBack: (n, note, lm) => `${n} people, ${note ? note + ', ' : ''}${lm}. Team informed. Say 'wrong' if this is wrong.`,
    askLandmark: 'Is there a school or temple nearby?',
    askSector: 'Which sector?',
    rescued: 'Your people have been rescued. Please stop forwarding this message.',
    familyFound: d => `A matching report was found and sent to ${d}. A volunteer will confirm and call.`,
    familyNone: 'No matching report yet. We will call as soon as one comes in.',
    sectorAnswer: (s, n, c, m) => `Sector ${s}: ${n} people, ${c} critical, oldest request ${m} minutes old.`,
    silence: 'Please speak, we are listening.',
  },
}

export const readBack = (lang: Lang, people: number, note: string | null, landmarkPhrase: string) => T[lang].readBack(people, capNote(note), landmarkPhrase.split(/\s+/).filter(Boolean).slice(0, 3).join(' '))
export const askLandmark = (lang: Lang) => T[lang].askLandmark
export const askLanguage = () => 'कौनसी भाषा? Which language?'
export const askSector = (lang: Lang) => T[lang].askSector
export const relayBrief = (team: string, lm: { names: { hi: string } }, rel: Relation, people: number, note: string | null) =>
  `${team}, ${lm.names.hi} ${REL_HI[rel ?? 'near']} ${people} लोग${note ? `, ${capNote(note)}` : ''}। Over.`
export const rescued = (lang: Lang) => T[lang].rescued
export const familyFound = (lang: Lang, destination: string) => T[lang].familyFound(destination)
export const familyNone = (lang: Lang) => T[lang].familyNone
export const sectorAnswer = (lang: Lang, sector: SectorId, people: number, critical: number, oldestMin: number) => T[lang].sectorAnswer(sector, people, critical, oldestMin)
export const silencePrompt = (lang: Lang) => T[lang].silence
export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length
