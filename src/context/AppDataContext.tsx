import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import type { Mood } from '../types'

const TABLES = {
  diaryEntries: 'diary_entries',
  periodDays: 'period_days',
  letters: 'letters',
  petState: 'pet_state',
} as const

const PET_ROW_ID = 'lam-kitty'
const CACHE_KEY = 'lams_little_world_cache_v2'
const SYNC_COOLDOWN_MS = 8_000

export interface DiaryEntry {
  id: string
  mood: Mood
  note: string
  created_at: string
}

export interface LetterItem {
  id: string
  title: string | null
  content: string
  sender: string | null
  is_read: boolean
  created_at: string
}

export interface PetState {
  id: string
  name: string
  happiness: number
  hunger: number
  energy: number
  updated_at: string
}

interface AppSnapshot {
  diaryEntries: DiaryEntry[]
  periodDays: string[]
  letters: LetterItem[]
  pet: PetState
}

const DEFAULT_SNAPSHOT: AppSnapshot = {
  diaryEntries: [],
  periodDays: [],
  letters: [],
  pet: {
    id: PET_ROW_ID,
    name: 'Kitty',
    happiness: 100,
    hunger: 100,
    energy: 100,
    updated_at: new Date().toISOString(),
  },
}

function readCache(): AppSnapshot {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return DEFAULT_SNAPSHOT
    const parsed = JSON.parse(raw) as Partial<AppSnapshot>
    return {
      diaryEntries: Array.isArray(parsed.diaryEntries)
        ? parsed.diaryEntries
        : [],
      periodDays: Array.isArray(parsed.periodDays) ? parsed.periodDays : [],
      letters: Array.isArray(parsed.letters) ? parsed.letters : [],
      pet: parsed.pet
        ? { ...DEFAULT_SNAPSHOT.pet, ...parsed.pet }
        : DEFAULT_SNAPSHOT.pet,
    }
  } catch {
    return DEFAULT_SNAPSHOT
  }
}

function writeCache(snapshot: AppSnapshot) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot))
  } catch {
    // Bỏ qua nếu Safari chế độ ẩn danh chặn lưu bộ nhớ
  }
}

function clampFloatStat(value: number) {
  const clamped = Math.max(0, Math.min(100, value))
  return Number(clamped.toFixed(4))
}

interface AppDataContextValue {
  diaryEntries: DiaryEntry[]
  periodDays: string[]
  letters: LetterItem[]
  pet: PetState
  isSupabaseReady: boolean
  isSyncing: boolean
  syncError: string | null
  refreshAll: (force?: boolean) => Promise<void>
  addDiaryEntry: (mood: Mood, note: string) => Promise<boolean>
  deleteDiaryEntry: (id: string) => Promise<boolean>
  togglePeriodDay: (dateKey: string) => Promise<void>
  savePeriodDays: (nextDays: string[]) => Promise<boolean>
  markLetterAsRead: (id: string) => Promise<void>
  updatePetStats: (
    nextOrDelta:
      | Partial<Pick<PetState, 'happiness' | 'hunger' | 'energy'>>
      | ((prev: PetState) => Pick<PetState, 'happiness' | 'hunger' | 'energy'>),
  ) => void
  renamePet: (newName: string) => Promise<boolean>
}

const AppDataContext = createContext<AppDataContextValue | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => readCache())
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)

  const snapshotRef = useRef<AppSnapshot>(snapshot)
  const lastSyncAtRef = useRef<number>(0)
  const petSyncTimerRef = useRef<number | null>(null)
  const realtimeRefreshTimerRef = useRef<number | null>(null)

  const isSupabaseReady = Boolean(supabase)

  const commitSnapshot = useCallback((next: AppSnapshot) => {
    snapshotRef.current = next
    setSnapshot(next)
    writeCache(next)
  }, [])

  // --- ĐỒNG BỘ SONG SONG 4 BẢNG ---
  const refreshAll = useCallback(
    async (force = false) => {
      const client = supabase
      if (!client) return

      const now = Date.now()
      if (!force && now - lastSyncAtRef.current < SYNC_COOLDOWN_MS) {
        return
      }
      lastSyncAtRef.current = now
      setIsSyncing(true)

      try {
        const [diaryRes, periodRes, lettersRes, petRes] =
          await Promise.allSettled([
            client
              .from(TABLES.diaryEntries)
              .select('id, mood, note, created_at')
              .order('created_at', { ascending: false })
              .limit(200),
            client
              .from(TABLES.periodDays)
              .select('date_key')
              .order('date_key', { ascending: true }),
            client
              .from(TABLES.letters)
              .select('id, title, content, sender, is_read, created_at')
              .order('created_at', { ascending: false }),
            client
              .from(TABLES.petState)
              .select('id, name, happiness, hunger, energy, updated_at')
              .eq('id', PET_ROW_ID)
              .single(),
          ])

        const next: AppSnapshot = { ...snapshotRef.current }
        let hasAnyError = false

        if (
          diaryRes.status === 'fulfilled' &&
          !diaryRes.value.error &&
          diaryRes.value.data
        ) {
          next.diaryEntries = diaryRes.value.data as DiaryEntry[]
        } else {
          hasAnyError = true
        }

        if (
          periodRes.status === 'fulfilled' &&
          !periodRes.value.error &&
          periodRes.value.data
        ) {
          next.periodDays = periodRes.value.data
            .map((row: { date_key: string }) => row.date_key)
            .filter(Boolean)
            .sort()
        } else {
          hasAnyError = true
        }

        if (
          lettersRes.status === 'fulfilled' &&
          !lettersRes.value.error &&
          lettersRes.value.data
        ) {
          next.letters = lettersRes.value.data as LetterItem[]
        } else {
          hasAnyError = true
        }

        if (
          petRes.status === 'fulfilled' &&
          !petRes.value.error &&
          petRes.value.data
        ) {
          const row = petRes.value.data
          next.pet = {
            id: PET_ROW_ID,
            name:
              typeof row.name === 'string' && row.name.trim()
                ? row.name.trim()
                : 'Kitty',
            happiness: clampFloatStat(Number(row.happiness ?? 100)),
            hunger: clampFloatStat(Number(row.hunger ?? 100)),
            energy: clampFloatStat(Number(row.energy ?? 100)),
            updated_at: row.updated_at ?? new Date().toISOString(),
          }
        } else {
          hasAnyError = true
        }

        commitSnapshot(next)
        setSyncError(
          hasAnyError ? 'Một số dữ liệu chưa đồng bộ được, sẽ tự thử lại.' : null,
        )
      } finally {
        setIsSyncing(false)
      }
    },
    [commitSnapshot],
  )

  useEffect(() => {
    void refreshAll(true)

    const client = supabase
    const scheduleRefresh = () => {
      if (realtimeRefreshTimerRef.current) {
        window.clearTimeout(realtimeRefreshTimerRef.current)
      }
      realtimeRefreshTimerRef.current = window.setTimeout(() => {
        void refreshAll(true)
      }, 200)
    }

    const channel = client
      ? client
          .channel('app-data-realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: TABLES.diaryEntries },
            scheduleRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: TABLES.periodDays },
            scheduleRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: TABLES.letters },
            scheduleRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: TABLES.petState },
            scheduleRefresh,
          )
          .subscribe()
      : null

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshAll(false)
      }
    }

    const onOnline = () => {
      void refreshAll(true)
    }

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      if (channel && client) void client.removeChannel(channel)
      if (realtimeRefreshTimerRef.current) {
        window.clearTimeout(realtimeRefreshTimerRef.current)
      }
      if (petSyncTimerRef.current) {
        window.clearTimeout(petSyncTimerRef.current)
      }
    }
  }, [refreshAll])

  // --- NHẬT KÝ: THÊM (OPTIMISTIC) ---
  const addDiaryEntry = useCallback(
    async (mood: Mood, note: string) => {
      const trimmed = note.trim()

      const tempId = `temp-${Date.now()}`
      const optimisticEntry: DiaryEntry = {
        id: tempId,
        mood,
        note: trimmed,
        created_at: new Date().toISOString(),
      }

      const current = snapshotRef.current
      commitSnapshot({
        ...current,
        diaryEntries: [optimisticEntry, ...current.diaryEntries],
      })

      const client = supabase
      if (!client) return true

      try {
        const { data, error } = await client
          .from(TABLES.diaryEntries)
          .insert({ mood, note: trimmed })
          .select('id, mood, note, created_at')
          .single()
        if (error || !data) throw error ?? new Error('Empty diary insert result')

        const latest = snapshotRef.current
        commitSnapshot({
          ...latest,
          diaryEntries: latest.diaryEntries.map((item) =>
            item.id === tempId ? (data as DiaryEntry) : item,
          ),
        })
        setSyncError(null)
        return true
      } catch (error) {
        console.error('Lỗi lưu nhật ký:', error)
        const latest = snapshotRef.current
        commitSnapshot({
          ...latest,
          diaryEntries: latest.diaryEntries.filter((item) => item.id !== tempId),
        })
        setSyncError('Không lưu được nhật ký, hãy kiểm tra kết nối mạng.')
        return false
      }
    },
    [commitSnapshot],
  )

  // --- NHẬT KÝ: XÓA (OPTIMISTIC) ---
  const deleteDiaryEntry = useCallback(
    async (id: string) => {
      const prevEntries = snapshotRef.current.diaryEntries
      commitSnapshot({
        ...snapshotRef.current,
        diaryEntries: prevEntries.filter((item) => item.id !== id),
      })

      const client = supabase
      if (!client || id.startsWith('temp-')) return true

      try {
        const { error } = await client
          .from(TABLES.diaryEntries)
          .delete()
          .eq('id', id)
        if (error) throw error
        setSyncError(null)
        return true
      } catch (error) {
        console.error('Lỗi xóa nhật ký:', error)
        commitSnapshot({
          ...snapshotRef.current,
          diaryEntries: prevEntries,
        })
        setSyncError('Không xóa được mục nhật ký.')
        return false
      }
    },
    [commitSnapshot],
  )

  // --- LỊCH CHU KỲ: TÍCH / BỎ TÍCH TỪNG NGÀY (OPTIMISTIC) ---
  const togglePeriodDay = useCallback(
    async (dateKey: string) => {
      const current = snapshotRef.current
      const exists = current.periodDays.includes(dateKey)
      const nextDays = exists
        ? current.periodDays.filter((d) => d !== dateKey)
        : [...current.periodDays, dateKey].sort()

      commitSnapshot({ ...current, periodDays: nextDays })

      const client = supabase
      if (!client) return

      try {
        const { error } = exists
          ? await client.from(TABLES.periodDays).delete().eq('date_key', dateKey)
          : await client
              .from(TABLES.periodDays)
              .upsert({ date_key: dateKey }, { onConflict: 'date_key' })
        if (error) throw error
        setSyncError(null)
      } catch (error) {
        console.error('Lỗi cập nhật period_days:', error)
        const latest = snapshotRef.current
        commitSnapshot({
          ...latest,
          periodDays: exists
            ? Array.from(new Set([...latest.periodDays, dateKey])).sort()
            : latest.periodDays.filter((d) => d !== dateKey),
        })
        setSyncError('Không cập nhật được lịch, thử lại sau nhé.')
      }
    },
    [commitSnapshot],
  )

  // --- LỊCH CHU KỲ: LƯU HÀNG LOẠT KHI DÙNG NÚT "CHỈNH SỬA -> LƯU" ---
  const savePeriodDays = useCallback(
    async (nextDaysInput: string[]) => {
      const prevDays = snapshotRef.current.periodDays
      const nextDays = Array.from(new Set(nextDaysInput)).sort()

      const prevSet = new Set(prevDays)
      const nextSet = new Set(nextDays)
      const toAdd = nextDays.filter((d) => !prevSet.has(d))
      const toRemove = prevDays.filter((d) => !nextSet.has(d))

      commitSnapshot({ ...snapshotRef.current, periodDays: nextDays })

      const client = supabase
      if (!client || (toAdd.length === 0 && toRemove.length === 0)) return true

      const tasks: PromiseLike<{ error: unknown }>[] = []
      if (toAdd.length > 0) {
        tasks.push(
          client
            .from(TABLES.periodDays)
            .upsert(
              toAdd.map((date_key) => ({ date_key })),
              { onConflict: 'date_key' },
            ),
        )
      }
      if (toRemove.length > 0) {
        tasks.push(
          client.from(TABLES.periodDays).delete().in('date_key', toRemove),
        )
      }

      try {
        const results = await Promise.all(tasks)
        const failed = results.some((res) => Boolean(res.error))
        if (failed) throw new Error('Supabase period_days update failed')
      } catch (error) {
        console.error('Lỗi lưu period_days:', error)
        commitSnapshot({ ...snapshotRef.current, periodDays: prevDays })
        setSyncError('Không lưu được thay đổi lịch chu kỳ.')
        return false
      }

      setSyncError(null)
      return true
    },
    [commitSnapshot],
  )

  // --- THƯ: ĐÁNH DẤU ĐÃ ĐỌC (OPTIMISTIC) ---
  const markLetterAsRead = useCallback(
    async (id: string) => {
      const current = snapshotRef.current
      const target = current.letters.find((l) => l.id === id)
      if (!target || target.is_read) return

      commitSnapshot({
        ...current,
        letters: current.letters.map((l) =>
          l.id === id ? { ...l, is_read: true } : l,
        ),
      })

      const client = supabase
      if (!client) return

      try {
        const { error } = await client.rpc('mark_letter_read', {
          letter_id: id,
        })
        if (error) throw error
        setSyncError(null)
      } catch (error) {
        console.error('Lỗi cập nhật trạng thái thư:', error)
        const latest = snapshotRef.current
        commitSnapshot({
          ...latest,
          letters: latest.letters.map((l) =>
            l.id === id ? { ...l, is_read: false } : l,
          ),
        })
        setSyncError('Không thể cập nhật trạng thái đã đọc của thư.')
      }
    },
    [commitSnapshot],
  )

  // --- KITTY: CẬP NHẬT CHỈ SỐ (OPTIMISTIC + DEBOUNCE 400MS) ---
  const updatePetStats = useCallback(
    (
      nextOrDelta:
        | Partial<Pick<PetState, 'happiness' | 'hunger' | 'energy'>>
        | ((prev: PetState) => Pick<PetState, 'happiness' | 'hunger' | 'energy'>),
    ) => {
      const current = snapshotRef.current
      const computed =
        typeof nextOrDelta === 'function'
          ? nextOrDelta(current.pet)
          : {
              happiness: current.pet.happiness + (nextOrDelta.happiness ?? 0),
              hunger: current.pet.hunger + (nextOrDelta.hunger ?? 0),
              energy: current.pet.energy + (nextOrDelta.energy ?? 0),
            }

      const nextPet: PetState = {
        ...current.pet,
        happiness: clampFloatStat(computed.happiness),
        hunger: clampFloatStat(computed.hunger),
        energy: clampFloatStat(computed.energy),
        updated_at: new Date().toISOString(),
      }

      commitSnapshot({ ...current, pet: nextPet })

      if (petSyncTimerRef.current) {
        window.clearTimeout(petSyncTimerRef.current)
      }

      petSyncTimerRef.current = window.setTimeout(async () => {
        const client = supabase
        if (!client) return
        const latestPet = snapshotRef.current.pet
        try {
          const { error } = await client.from(TABLES.petState).upsert({
            id: PET_ROW_ID,
            name: latestPet.name,
            happiness: latestPet.happiness,
            hunger: latestPet.hunger,
            energy: latestPet.energy,
            updated_at: latestPet.updated_at,
          })
          if (error) throw error
          setSyncError(null)
        } catch (error) {
          console.error('Lỗi đồng bộ trạng thái bé:', error)
          setSyncError('Chưa đồng bộ được trạng thái bé.')
        }
      }, 400)
    },
    [commitSnapshot],
  )

  // --- KITTY: ĐỔI TÊN (OPTIMISTIC) ---
  const renamePet = useCallback(
    async (newName: string) => {
      const cleanName = newName.trim().slice(0, 20) || 'Kitty'
      const prevName = snapshotRef.current.pet.name
      const current = snapshotRef.current

      commitSnapshot({
        ...current,
        pet: {
          ...current.pet,
          name: cleanName,
        },
      })

      const client = supabase
      if (!client) return true

      try {
        const { error } = await client
          .from(TABLES.petState)
          .update({ name: cleanName })
          .eq('id', PET_ROW_ID)
        if (error) throw error
        setSyncError(null)
        return true
      } catch (error) {
        console.error('Lỗi lưu tên nhân vật:', error)
        const latest = snapshotRef.current
        commitSnapshot({
          ...latest,
          pet: { ...latest.pet, name: prevName },
        })
        setSyncError('Không lưu được tên mới.')
        return false
      }
    },
    [commitSnapshot],
  )

  const value = useMemo<AppDataContextValue>(
    () => ({
      diaryEntries: snapshot.diaryEntries,
      periodDays: snapshot.periodDays,
      letters: snapshot.letters,
      pet: snapshot.pet,
      isSupabaseReady,
      isSyncing,
      syncError,
      refreshAll,
      addDiaryEntry,
      deleteDiaryEntry,
      togglePeriodDay,
      savePeriodDays,
      markLetterAsRead,
      updatePetStats,
      renamePet,
    }),
    [
      snapshot,
      isSupabaseReady,
      isSyncing,
      syncError,
      refreshAll,
      addDiaryEntry,
      deleteDiaryEntry,
      togglePeriodDay,
      savePeriodDays,
      markLetterAsRead,
      updatePetStats,
      renamePet,
    ],
  )

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  )
}

export function useAppData() {
  const ctx = useContext(AppDataContext)
  if (!ctx) {
    throw new Error('useAppData phải được gọi bên trong AppDataProvider')
  }
  return ctx
}