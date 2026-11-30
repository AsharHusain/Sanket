import { test, expect } from 'vitest'
import { parseCount, matchLandmark, cleanRadio, isCorrection } from '../src/lib/text'

test.each(['teen log','moonu peru','tin jon','three people','മൂന്ന്','तीन','তিন','3'])('%s = 3', s => expect(parseCount(s)).toBe(3))
test('galat, chaar log hain → 4', () => expect(parseCount('Galat, chaar log hain')).toBe(4))
test('do log → 2', () => expect(parseCount('do log')).toBe(2))
test('no number → null', () => expect(parseCount('paani bahut hai')).toBeNull())
test('Manglish temple', () => expect(matchLandmark('Ambalathinte purakile veettil')?.id).toBe('temple'))
test('fuzzy transliteration', () => expect(matchLandmark('mandiir ke peeche')?.id).toBe('temple'))
test('palli koodam is school, palli is church', () => { expect(matchLandmark('palli koodam')?.id).toBe('school'); expect(matchLandmark('palli')?.id).toBe('church') })
test('unknown → null', () => expect(matchLandmark('neeli building')).toBeNull())
test('null → null', () => expect(matchLandmark(null)).toBeNull())
test('radio cleanup', () => expect(cleanRadio('Bravo, mandir wale ghar se teen log nikal liye. Over.')).toEqual({ text: 'mandir wale ghar se teen log nikal liye', callSign: 'Bravo' }))
test('strips copy', () => expect(cleanRadio('Copy, Alpha. School khali hai. Over').text).toBe('School khali hai'))
test.each(['Galat, chaar log hain','galat hai','തെറ്റ്, നാല് പേർ','wrong, four','ভুল'])('%s is correction', t => expect(isCorrection(t)).toBe(true))
test('not a correction', () => expect(isCorrection('Paani seedhi tak aa gaya')).toBe(false))
