import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Pencil, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function toDateKey(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export default function CycleCalendar() {
  const now = useMemo(() => new Date(), [])
  const todayKey = toDateKey(now.getFullYear(), now.getMonth(), now.getDate())

  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [savedDays, setSavedDays] = useState<string[]>([])
  const [draftDays, setDraftDays] = useState<string[]>([])
  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'error'>('idle')
  const [syncMessage, setSyncMessage] = useState('')

  const activeDays = isEditing ? draftDays : savedDays
  const activeSet = useMemo(() => new Set(activeDays), [activeDays])

  useEffect(() => {
    if (!supabase) {
      setSyncState('error')
      setSyncMessage('Chưa cấu hình Supabase; lịch chưa thể tải.')
      return
    }

    const client = supabase
    let active = true

    async function pullFromCloud() {
      try {
        const { data, error } = await client
          .from('period_days')
          .select('date_key')
          .order('date_key', { ascending: true })

        if (!active) return
        if (error) {
          console.error('Lỗi tải period_days:', error)
          setSyncState('error')
          setSyncMessage('Không thể tải dữ liệu cloud.')
          return
        }

        const remoteDays = (data ?? []).map((row) => row.date_key as string)

        if (!isEditing) {
          setSavedDays(remoteDays)
          setDraftDays(remoteDays)
        }
        setSyncState('idle')
        setSyncMessage('')
      } catch (error) {
        if (active) {
          console.error('Lỗi tải period_days:', error)
          setSyncState('error')
          setSyncMessage('Không thể kết nối cloud.')
        }
      }
    }

    setSyncState('syncing')
    void pullFromCloud()

    const channel = client
      .channel('period-days-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'period_days' },
        () => {
          void pullFromCloud()
        },
      )
      .subscribe()

    return () => {
      active = false
      void client.removeChannel(channel)
    }
  }, [isEditing])

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1)
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

    const cells: (number | null)[] = []
    for (let i = 0; i < startOffset; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(d)
    return cells
  }, [viewYear, viewMonth])

  const isCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth()

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  function goToday() {
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
  }

  function startEditing() {
    setDraftDays(savedDays)
    setSyncMessage('')
    setSyncState('idle')
    setIsEditing(true)
  }

  function cancelEditing() {
    setDraftDays(savedDays)
    setSyncMessage('')
    setSyncState('idle')
    setIsEditing(false)
  }

  function toggleDay(day: number) {
    if (!isEditing || saving) return
    const key = toDateKey(viewYear, viewMonth, day)
    const next = draftDays.includes(key)
      ? draftDays.filter((item) => item !== key)
      : [...draftDays, key].sort()

    setDraftDays(next)
    setSyncMessage('')
    if (syncState === 'error') setSyncState('idle')
  }

  async function confirmSave() {
    if (saving) return
    const finalDays = Array.from(new Set(draftDays)).sort()

    if (!supabase) {
      setSyncState('error')
      setSyncMessage('Chưa cấu hình Supabase; không thể lưu lịch.')
      return
    }

    setSaving(true)
    setSyncState('syncing')
    setSyncMessage('')
    const previousSet = new Set(savedDays)
    const finalSet = new Set(finalDays)
    const toInsert = finalDays
      .filter((key) => !previousSet.has(key))
      .map((date_key) => ({ date_key }))
    const toDelete = savedDays.filter((key) => !finalSet.has(key))

    try {
      if (toInsert.length > 0) {
        const { error } = await supabase.from('period_days').upsert(toInsert)
        if (error) throw error
      }
      if (toDelete.length > 0) {
        const { error } = await supabase
          .from('period_days')
          .delete()
          .in('date_key', toDelete)
        if (error) throw error
      }

      setSavedDays(finalDays)
      setDraftDays(finalDays)
      setSyncState('idle')
      setSyncMessage('')
      setIsEditing(false)
    } catch (error) {
      console.error('Lỗi lưu period_days:', error)
      setSyncState('error')
      setSyncMessage('Không thể lưu lên cloud. Bản nháp vẫn được giữ; hãy thử xác nhận lại.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className={`cycle-card ${isEditing ? 'is-editing' : ''}`}
      aria-label="Lịch theo dõi ngày tới dâu"
    >
      <div className="cycle-header">
        <div>
          <p className="eyebrow">CYCLE TRACKER</p>
          <h3>
            Tháng {viewMonth + 1}, {viewYear}
          </h3>
        </div>
        <div className="cycle-nav">
          {!isCurrentMonth && (
            <button type="button" className="cycle-today-btn" onClick={goToday}>
              Hôm nay
            </button>
          )}
          <button
            type="button"
            className="cycle-nav-btn"
            onClick={goPrevMonth}
            aria-label="Tháng trước"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="cycle-nav-btn"
            onClick={goNextMonth}
            aria-label="Tháng sau"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="cycle-weekdays">
        {WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="cycle-grid">
        {calendarCells.map((day, idx) => {
          if (day === null) {
            return <span key={`empty-${idx}`} className="cycle-empty" />
          }
          const key = toDateKey(viewYear, viewMonth, day)
          const isPeriod = activeSet.has(key)
          const isToday = key === todayKey

          return (
            <button
              key={key}
              type="button"
              disabled={!isEditing || saving}
              onClick={() => toggleDay(day)}
              aria-pressed={isPeriod}
              aria-label={`Ngày ${day} tháng ${viewMonth + 1} năm ${viewYear}${isPeriod ? ', ngày tới dâu' : ''}`}
              className={`cycle-day ${isPeriod ? 'is-period' : ''} ${
                isToday ? 'is-today' : ''
              } ${isEditing ? 'can-pick' : ''}`}
            >
              {day}
            </button>
          )
        })}
      </div>

      

      {syncMessage && (
        <p className="cycle-sync-message" role="status">
          {syncMessage}
        </p>
      )}

      <div className="cycle-actions">
        {!isEditing ? (
          <button
            type="button"
            className="cycle-edit-btn"
            onClick={startEditing}
          >
            <Pencil size={14} />
            <span>Chỉnh sửa</span>
          </button>
        ) : (
          <div className="cycle-edit-bar">
            <button
              type="button"
              className="cycle-cancel-btn"
              onClick={cancelEditing}
              disabled={saving}
            >
              <X size={14} />
              <span>Hủy</span>
            </button>
            <button
              type="button"
              className="cycle-confirm-btn"
              onClick={confirmSave}
              disabled={saving}
            >
              <Check size={14} />
              <span>{saving ? 'Đang lưu...' : 'Xác nhận lưu'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
