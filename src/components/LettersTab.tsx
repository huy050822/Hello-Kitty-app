import { useEffect, useRef, useState } from 'react'
import { Heart, Mail, MailOpen } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Letter } from '../types'

function formatInboxTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  )

  if (diffDays === 0) {
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }
  if (diffDays === 1) {
    return 'Hôm qua'
  }
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}-${mm}`
}

const AVATAR_TONES = ['tone-pink', 'tone-peach', 'tone-lavender', 'tone-mint']

export default function LettersTab() {
  const [letters, setLetters] = useState<Letter[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const cardRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!supabase) {
      setLoadError('Chưa cấu hình Supabase để tải thư.')
      setLoading(false)
      return
    }

    const client = supabase
    let active = true

    async function fetchLetters() {
      try {
        const { data, error } = await client
          .from('letters')
          .select('*')
          .order('created_at', { ascending: false })

        if (error) throw error
        if (!active) return
        const list = (data ?? []) as Letter[]
        setLetters(list)
        setLoadError('')
      } catch (error) {
        if (active) {
          console.error('Lỗi tải thư:', error)
          setLoadError('Không thể tải hộp thư từ cloud.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    const refreshLetters = () => {
      void fetchLetters()
    }

    refreshLetters()

    const channel = client
      .channel('letters-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'letters' },
        () => {
          setSelectedId(null)
          setOpened(false)
          refreshLetters()
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'letters' },
        refreshLetters,
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'letters' },
        refreshLetters,
      )
      .subscribe()

    window.addEventListener('focus', refreshLetters)

    return () => {
      active = false
      void client.removeChannel(channel)
      window.removeEventListener('focus', refreshLetters)
    }
  }, [])

  const activeLetter =
    letters.find((item) => item.id === selectedId) ?? letters[0] ?? null

  async function markRead(letter: Letter) {
    if (letter.is_read || !supabase) return
    setLetters((prev) => {
      return prev.map((item) =>
        item.id === letter.id ? { ...item, is_read: true } : item,
      )
    })
    try {
      const { error } = await supabase.rpc('mark_letter_read', { letter_id: letter.id })
      if (error) throw error
    } catch (error) {
      console.error('Lỗi cập nhật trạng thái thư:', error)
      setLoadError('Không thể cập nhật trạng thái đã đọc lên cloud.')
    }
  }

  function handleFlipCard() {
    if (!activeLetter) return
    const nextOpen = !opened
    setOpened(nextOpen)
    if (nextOpen) {
      markRead(activeLetter)
    }
  }

  function handleSelectInboxItem(letter: Letter) {
    setSelectedId(letter.id)
    setOpened(false)
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  if (loading && letters.length === 0) {
    return (
      <div className="empty-state">
        <p>Đang kiểm tra hộp thư...</p>
      </div>
    )
  }

  if (!activeLetter) {
    return (
      <div className="empty-state">
        <p role={loadError ? 'status' : undefined}>
          {loadError || 'Chưa có lá thư nào trong hộp thư. Đợi một chút nhé.'}
        </p>
      </div>
    )
  }

  const isNewest = letters[0]?.id === activeLetter.id

  return (
    <div className="letters-layout">
      {loadError && <p className="cycle-sync-message" role="status">{loadError}</p>}
      {/* Lá thư lớn ở trên — chạm để lật 3D */}
      <div ref={cardRef} className="letter-flip-scene">
        <button
          type="button"
          className={`letter-flip-card ${opened ? 'is-flipped' : ''}`}
          onClick={handleFlipCard}
          aria-pressed={opened}
          aria-label={opened ? 'Chạm để lật gấp thư' : 'Chạm để lật mở thư'}
        >
          {/* Mặt trước: Phong bì chưa mở */}
          <div className="letter-face letter-face-front">
            <div className="letter-front-top">
              <span className="letter-pill-tag">
                {isNewest ? 'Lá thư mới nhất' : 'Thư đang xem'}
              </span>
              {!activeLetter.is_read && <span className="unread-pill">Mới</span>}
            </div>

            <span className="letter-badge">
              <Mail size={28} />
            </span>

            <strong>{activeLetter.title}</strong>
            <span className="letter-teaser">
              Có một lời nhắn từ {activeLetter.sender} đang chờ cậu.
            </span>

            <small className="letter-flip-hint">CHẠM ĐỂ LẬT MỞ THƯ</small>
          </div>

          {/* Mặt sau: Nội dung thư sau khi lật */}
          <div className="letter-face letter-face-back">
            <div className="letter-back-head">
              <span className="letter-badge small">
                <MailOpen size={20} />
              </span>
              <div>
                <strong>{activeLetter.title}</strong>
                <span className="letter-meta">
                  Từ {activeLetter.sender} ·{' '}
                  {new Date(activeLetter.created_at).toLocaleDateString('vi-VN')}
                </span>
              </div>
            </div>

            <div className="letter-body">{activeLetter.content}</div>

            <small className="letter-flip-hint">CHẠM LẦN NỮA ĐỂ LẬT LẠI</small>
          </div>
        </button>
      </div>

      {/* Danh sách hộp thư kiểu Flo */}
      <section className="inbox-section" aria-label="Danh sách hộp thư">
        <div className="inbox-section-head">
          <p className="eyebrow">HỘP THƯ ({letters.length})</p>
        </div>

        <div className="inbox-list">
          {letters.map((item, idx) => {
            const isSelected = activeLetter.id === item.id
            const toneClass = AVATAR_TONES[idx % AVATAR_TONES.length]

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectInboxItem(item)}
                className={`inbox-row ${isSelected ? 'is-selected' : ''} ${
                  !item.is_read ? 'is-unread' : ''
                }`}
              >
                <span className={`inbox-avatar ${toneClass}`} aria-hidden="true">
                  {!item.is_read ? (
                    <Heart size={20} />
                  ) : isSelected && opened ? (
                    <MailOpen size={20} />
                  ) : (
                    <Mail size={20} />
                  )}
                </span>

                <div className="inbox-content">
                  <div className="inbox-row-top">
                    <strong className="inbox-title">{item.title}</strong>
                    <span className="inbox-time">
                      {formatInboxTime(item.created_at)}
                    </span>
                  </div>

                  <div className="inbox-row-bottom">
                    <p className="inbox-preview">
                      {!item.is_read
                        ? `Thư mới từ ${item.sender} · Chưa mở`
                        : `Từ ${item.sender} · Đã mở`}
                    </p>
                    {!item.is_read && (
                      <span
                        className="inbox-unread-dot"
                        aria-label="Thư chưa đọc"
                      />
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}