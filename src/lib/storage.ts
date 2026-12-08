import type { DiaryEntry, Mood } from '../types'

const DIARY_KEY = 'little-kitty-diary'
const MOOD_KEY = 'little-kitty-mood'

export function readDiary(): DiaryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(DIARY_KEY) ?? '[]') as DiaryEntry[]
  } catch {
    return []
  }
}

export function saveDiary(entries: DiaryEntry[]) {
  localStorage.setItem(DIARY_KEY, JSON.stringify(entries))
}

export function readMood(): Mood | null {
  return localStorage.getItem(MOOD_KEY) as Mood | null
}

export function saveMood(mood: Mood) {
  localStorage.setItem(MOOD_KEY, mood)
}

const PERIOD_DAYS_KEY = 'little-kitty-period-days'

export function readPeriodDays(): string[] {
  try {
    const raw = localStorage.getItem(PERIOD_DAYS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

export function savePeriodDays(days: string[]) {
  const uniqueSorted = Array.from(new Set(days)).sort()
  localStorage.setItem(PERIOD_DAYS_KEY, JSON.stringify(uniqueSorted))
  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {})
  }
}