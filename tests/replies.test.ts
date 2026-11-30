import { test, expect } from 'vitest'
import landmarks from '../data/landmarks.json'
import type { Landmark } from '../src/lib/types'
import { landmarkPhrase, readBack, askLandmark, askLanguage, askSector, relayBrief, rescued, familyFound, familyNone, sectorAnswer, silencePrompt, wordCount } from '../src/lib/replies'

const temple = (landmarks as Landmark[]).find(l => l.id === 'temple')!
test('read-back', () => expect(readBack('hi',3,'दादी चल नहीं सकती','मंदिर के पीछे')).toBe("3 लोग, दादी चल नहीं सकती, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।"))
test('read-back without note', () => expect(readBack('hi',3,null,'मंदिर के पीछे')).toBe("3 लोग, मंदिर के पीछे। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।"))
test('relay', () => expect(relayBrief('Bravo', temple, 'behind', 3, 'एक बुज़ुर्ग चल नहीं सकती')).toBe('Bravo, मंदिर के पीछे 3 लोग, एक बुज़ुर्ग चल नहीं सकती। Over.'))
test('relay without note', () => expect(relayBrief('Bravo', temple, 'behind', 3, null)).toBe('Bravo, मंदिर के पीछे 3 लोग। Over.'))
test('rescued hi', () => expect(rescued('hi')).toBe('आपके लोग बचा लिए गए। यह संदेश आगे मत भेजिए।'))
test('rescued ml', () => expect(rescued('ml')).toBe('നിങ്ങളുടെ ആളുകളെ രക്ഷിച്ചു. ഈ സന്ദേശം ഇനി ഫോർവേഡ് ചെയ്യരുത്.'))
test('family', () => expect(familyFound('hi','district hospital')).toBe('एक मिलती-जुलती रिपोर्ट मिली, district hospital भेजी गई। वॉलंटियर पुष्टि करके कॉल करेगा।'))
test('sector', () => expect(sectorAnswer('hi',3,5,2,22)).toBe('सेक्टर 3 में 5 लोग, 2 क्रिटिकल, सबसे पुरानी रिक्वेस्ट 22 मिनट की।'))
test('ask language is bilingual', () => expect(askLanguage()).toBe('कौनसी भाषा? Which language?'))
test('ask landmark', () => expect(askLandmark('hi')).toBe('पास में कोई स्कूल या मंदिर है?'))
test('every template, every lang, < 20 words', () => (['hi','ml','bn','en'] as const).forEach(l =>
  [readBack(l,3,'दादी चल नहीं सकती','मंदिर के पीछे'), rescued(l), familyFound(l,'district hospital'), familyNone(l), sectorAnswer(l,3,5,2,22), askLandmark(l), askSector(l), silencePrompt(l)]
    .forEach(s => expect(wordCount(s)).toBeLessThan(20))))
test('ml, bn, en are translated, not copies of hi', () => (['ml','bn','en'] as const).forEach(l => [rescued, askLandmark, familyNone, silencePrompt].forEach(f => expect(f(l)).not.toBe(f('hi')))))
test('readBack trims landmark phrase to 3 words', () => {
  const s = readBack('hi', 3, 'दादी चल नहीं सकती', 'mandir ke peeche wala ghar')
  expect(s).toBe("3 लोग, दादी चल नहीं सकती, mandir ke peeche। टीम को बता दिया। गलत हो तो 'गलत' बोलिए।")
  expect(wordCount(s)).toBeLessThan(20)
})
test('landmarkPhrase', () => {
  expect(landmarkPhrase('hi', temple, 'behind')).toBe('मंदिर के पीछे')
  expect(landmarkPhrase('ml', temple, 'behind')).toBe('അമ്പലം പിന്നിൽ')
  expect(landmarkPhrase('en', temple, null)).toBe('temple')
})
test('readBack caps note at 5 words', () => {
  const s = readBack('hi', 3, 'a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11 a12', 'मंदिर के पीछे')
  expect(wordCount(s)).toBeLessThan(20)
  expect(s).toContain('a1 a2 a3 a4 a5,'); expect(s).not.toContain('a6')
})
test('en phrases survive the 3-word cap', () => {
  expect(landmarkPhrase('en', temple, 'front')).toBe('facing temple')
  const po = { names: { hi: 'डाकघर', ml: 'പോസ്റ്റ് ഓഫീസ്', bn: 'ডাকঘর', en: 'post office' } }
  expect(readBack('en', 2, null, landmarkPhrase('en', po, 'behind'))).toContain('behind post office')
})

test('landmarkPhrase never exceeds the 3-word read-back cap', () => {
  for (const lm of landmarks as Landmark[]) for (const lang of ['hi', 'ml', 'bn', 'en'] as const) for (const rel of ['behind', 'near', 'front', 'inside'] as const)
    expect(wordCount(landmarkPhrase(lang, lm, rel))).toBeLessThanOrEqual(3)
})
test('landmarkPhrase drops the relation when it would overflow', () => {
  const bus = (landmarks as Landmark[]).find(l => l.id === 'bus_stand')!
  expect(landmarkPhrase('hi', bus, 'behind')).toBe('बस स्टैंड')
})
test('relayBrief caps a long note', () => {
  const note = Array.from({ length: 12 }, (_, i) => `w${i}`).join(' ')
  expect(wordCount(relayBrief('Bravo', temple, 'behind', 3, note))).toBeLessThan(20)
})
