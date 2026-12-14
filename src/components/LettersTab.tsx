import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Mail,
  MailOpen,
} from 'lucide-react'
import { useAppData, type LetterItem } from '../context/AppDataContext'

function getLocalDateKey(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatLetterDate(input: string): string {
  const date = new Date(input)
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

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
  const { letters, isSyncing, syncError, markLetterAsRead } = useAppData()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [openedPastId, setOpenedPastId] = useState<string | null>(null)
  const [todayDateKey, setTodayDateKey] = useState(() =>
    getLocalDateKey(new Date()),
  )
  const cardRef = useRef<HTMLDivElement | null>(null)
  const newestLetterIdRef = useRef<string | null>(null)
  const loadError = syncError ?? ''

  useEffect(() => {
    const now = new Date()
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    )
    const timerId = window.setTimeout(
      () => setTodayDateKey(getLocalDateKey(new Date())),
      nextMidnight.getTime() - now.getTime(),
    )

    return () => window.clearTimeout(timerId)
  }, [todayDateKey])

  useEffect(() => {
    const newestId = letters[0]?.id ?? null
    if (
      newestLetterIdRef.current !== null &&
      newestId !== newestLetterIdRef.current
    ) {
      setSelectedId(null)
      setOpened(false)
    }
    newestLetterIdRef.current = newestId
  }, [letters])

  const { todayLetters, pastLetters } = useMemo(() => {
    const today: LetterItem[] = []
    const past: LetterItem[] = []

    for (const letter of letters) {
      if (getLocalDateKey(letter.created_at) === todayDateKey) {
        today.push(letter)
      } else {
        past.push(letter)
      }
    }

    return { todayLetters: today, pastLetters: past }
  }, [letters, todayDateKey])

  const activeLetter =
    todayLetters.find((item) => item.id === selectedId) ??
    todayLetters[0] ??
    null

  function markRead(letter: LetterItem) {
    if (!letter.is_read) void markLetterAsRead(letter.id)
  }

  function handleFlipCard() {
    if (!activeLetter) return
    const nextOpen = !opened
    setOpened(nextOpen)
    if (nextOpen) {
      markRead(activeLetter)
    }
  }

  function handleSelectInboxItem(letter: LetterItem) {
    setSelectedId(letter.id)
    setOpened(false)
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  if (isSyncing && letters.length === 0) {
    return (
      <div className="empty-state">
        <p>Đang kiểm tra hộp thư...</p>
      </div>
    )
  }

  const isNewest = activeLetter !== null && todayLetters[0]?.id === activeLetter.id

  return (
    <div className="letters-layout">
      {loadError && (
        <p className="cycle-sync-message" role="status">{loadError}</p>
      )}
      <section className="inbox-section" aria-label="Thư hôm nay">
        <div className="inbox-section-head">
          <p className="eyebrow">THƯ HÔM NAY ({todayLetters.length})</p>
        </div>

        {todayLetters.length > 0 && activeLetter ? (
          <>
            <div ref={cardRef} className="letter-flip-scene">
              <div
                role="button"
                tabIndex={0}
                className={`letter-flip-card ${opened ? 'is-flipped' : ''}`}
                onClick={handleFlipCard}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleFlipCard()
                  }
                }}
                aria-pressed={opened}
                aria-label={opened ? 'Chạm để lật gấp thư' : 'Chạm để lật mở thư'}
              >
                <div className="letter-face letter-face-front">
                  <div className="letter-front-top">
                    <span className="letter-pill-tag">
                      {isNewest ? 'Lá thư mới nhất hôm nay' : 'Thư đang xem'}
                    </span>
                    {!activeLetter.is_read && <span className="unread-pill">Mới</span>}
                  </div>

                  <span className="letter-badge">
                    <Mail size={28} />
                  </span>

                  <strong>{activeLetter.title}</strong>
                  <span className="letter-teaser">
                    Có một lời nhắn từ {activeLetter.sender} đang chờ cậu
                  </span>

                  <small className="letter-flip-hint">CHẠM ĐỂ LẬT MỞ THƯ</small>
                </div>

                <div className="letter-face letter-face-back">
                  <div className="letter-back-head">
                    <span className="letter-badge small">
                      <MailOpen size={20} />
                    </span>
                    <div>
                      <strong>{activeLetter.title}</strong>
                      <span className="letter-meta">
                        Từ {activeLetter.sender} ·{' '}
                        {formatLetterDate(activeLetter.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="letter-body">{activeLetter.content}</div>

                  <small className="letter-flip-hint">CHẠM LẦN NỮA ĐỂ LẬT LẠI</small>
                </div>
              </div>
            </div>

            <div className="today-letters-list inbox-list">
              {todayLetters.map((item, idx) => {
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
          </>
        ) : (
          <div className="empty-letter-card">
            <div className="empty-letter-frame">
              <img
                src="/assets/kitty-wait.webp"
                alt="Hello Kitty đang đợi thư hôm nay"
                className="empty-letter-photo"
                decoding="async"
              />
            </div>
            <p className="empty-letter-title">Hôm nay chưa có lá thư mới nào</p>
      
          </div>
        )}
      </section>

      {pastLetters.length > 0 && (
        <section className="letter-archive" aria-label="Kho thư cũ">
          <button
            type="button"
            className="letter-archive-toggle"
            onClick={() => setShowArchive((prev) => !prev)}
            aria-expanded={showArchive}
          >
            <span className="letter-archive-label">
              <Mail size={16} />
              Thư những ngày trước ({pastLetters.length})
            </span>
            {showArchive ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {showArchive && (
            <div className="letter-archive-list">
              {pastLetters.map((letter) => {
                const isOpen = openedPastId === letter.id
                return (
                  <div key={letter.id} className="archive-item">
                    <button
                      type="button"
                      className="archive-item-head"
                      onClick={() => {
                        setOpenedPastId(isOpen ? null : letter.id)
                        if (!isOpen) markRead(letter)
                      }}
                      aria-expanded={isOpen}
                    >
                      <span className="archive-item-meta">
                        <span className="archive-item-date">
                          {formatLetterDate(letter.created_at)}
                        </span>
                        <span className="archive-item-title">
                          {letter.title || letter.content.slice(0, 36)}
                        </span>
                      </span>
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {isOpen && (
                      <div className="archive-item-body">{letter.content}</div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}