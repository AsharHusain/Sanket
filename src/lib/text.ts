import landmarks from '../../data/landmarks.json'
import teams from '../../data/teams.json'
import type { Landmark } from './types'

const norm = (s: string) => s.toLowerCase().replace(/[\u200c\u200d]/g, '').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)

// index = number - 1; romanized + native script for hi, ml, bn, en
const WORDS = [
  'ek one एक ഒന്ന് onnu এক', 'do two दो രണ്ട് randu dui দুই', 'teen three तीन മൂന്ന് moonu moonnu tin তিন',
  'chaar char four चार നാല് naalu চার', 'paanch panch five पांच पाँच അഞ്ച് anju পাঁচ', 'chhe chhah six छह छः ആറ് aaru chhoy ছয়',
  'saat sat seven सात ഏഴ് ezhu সাত', 'aath aat eight आठ എട്ട് ettu আট', 'nau noy nine नौ ഒമ്പത് ombathu নয়', 'das dosh ten दस പത്ത് pathu দশ',
].reduce((m, row, i) => { row.split(' ').forEach(w => m.set(w, i + 1)); return m }, new Map<string, number>())

const ZEROS = [0x30, 0x966, 0x9e6, 0xd66] // ASCII, Devanagari, Bengali, Malayalam

export function parseCount(s: string): number | null {
  for (const t of norm(s)) {
    if (/^\p{Nd}+$/u.test(t)) return +[...t].map(c => { const cp = c.codePointAt(0)!; return cp - ZEROS.filter(z => z <= cp).pop()! }).join('')
    const n = WORDS.get(t); if (n) return n
  }
  return null
}

function lev(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

export function matchLandmark(phrase: string | null): Landmark | null {
  if (!phrase) return null
  const words = norm(phrase)
  let best: { lm: Landmark; score: number; dist: number } | null = null
  for (const lm of landmarks as Landmark[])
    for (const alias of lm.aliases) {
      const aw = norm(alias), a = aw.join(' ')
      let dist = Infinity
      for (let i = 0; i + aw.length <= words.length; i++)
        dist = Math.min(dist, lev(a, words.slice(i, i + aw.length).join(' ')))
      if (dist > Math.floor(a.length / 5)) continue
      const score = a.length - dist
      if (!best || score > best.score || (score === best.score && dist < best.dist)) best = { lm, score, dist }
    }
  return best?.lm ?? null
}

const SIGNS = (teams as { callSign: string }[]).map(t => t.callSign)
const RADIO = new RegExp(`\\b(over|copy|roger|${SIGNS.join('|')})\\b[\\s,.;:!?]*`, 'gi')

export function cleanRadio(t: string): { text: string; callSign: string | null } {
  const m = t.match(new RegExp(`\\b(${SIGNS.join('|')})\\b`, 'i'))
  const callSign = m ? SIGNS.find(x => x.toLowerCase() === m[1].toLowerCase())! : null
  const text = t.replace(RADIO, '').replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, '')
  return { text, callSign }
}

const CORRECTIONS = ['galat', 'गलत', 'thett', 'തെറ്റ', 'bhul', 'ভুল', 'wrong']
export const isCorrection = (t: string) => { const l = t.trim().toLowerCase(); return CORRECTIONS.some(w => l.startsWith(w)) }
