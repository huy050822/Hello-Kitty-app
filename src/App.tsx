import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronUp, Phone, X } from 'lucide-react'
import BottomNav, { type Tab } from './components/BottomNav'
import CycleCalendar from './components/CycleCalendar'
import InstallPrompt from './components/InstallPrompt'
import KittyPetTab from './components/KittyPetTab'
import LettersTab from './components/LettersTab'
import MoodBubbleLayer, { type FloatingBubble } from './components/MoodBubbleLayer'
import SendLetterPage from './components/SendLetterPage'
import { readMood, saveMood } from './lib/storage'
import { supabase } from './lib/supabase'
import type { DiaryEntry, Mood } from './types'

const moods: { id: Mood; icon: string; label: string }[] = [
  { id: 'happy', icon: '/assets/kitty-fun.png', label: 'Vui vẻ' },
  { id: 'okay', icon: '/assets/kitty-normal.png', label: 'Bình thường' },
  { id: 'tired', icon: '/assets/kitty-tired.png', label: 'Mệt' },
  { id: 'cramps', icon: '/assets/kitty-angry.png', label: 'Khó chịu' },
  { id: 'sad', icon: '/assets/kitty-sad.png', label: 'Buồn' },
]

type DiaryRow = {
  id: string
  mood: Mood
  note: string
  created_at: string
}

function isDiaryRow(value: unknown): value is DiaryRow {
  if (typeof value !== 'object' || value === null) return false

  const row = value as Record<string, unknown>
  return (
    typeof row.id === 'string' &&
    moods.some(({ id }) => id === row.mood) &&
    typeof row.note === 'string' &&
    typeof row.created_at === 'string'
  )
}

function mapDiaryRow(row: DiaryRow): DiaryEntry {
  return {
    id: row.id,
    mood: row.mood,
    note: row.note,
    date: row.created_at,
  }
}

const dailyQuotes = [
  'Hôm nay em không cần phải cố gắng thật nhiều đâu. Chỉ cần em bình an, ăn uống đầy đủ và vui vẻ một chút là anh đã thấy ngày hôm nay thật tốt rồi. Thương em, Chloe.',

  'Dù hôm nay có chậm hơn mọi ngày một chút cũng chẳng sao cả. Em cứ từ từ thôi nhé, không cần phải vội vàng với thế giới đâu. Caleb vẫn luôn tự hào về Chloe mà.',

  'Bbi nhớ uống nước, ăn uống đầy đủ và nghỉ ngơi khi thấy mệt nhé. Đừng mải lo cho mọi thứ mà quên mất phải thương bản thân mình. Có người luôn muốn em được khỏe mạnh và vui vẻ đấy.',

  'Ước gì hôm nay có thể gói hết những điều dễ thương trên thế giới gửi đến em. Mong Lam có một ngày thật nhẹ nhàng, ít muộn phiền, nhiều niềm vui và luôn được mọi người yêu thương.',

  'Em đừng khắt khe với bản thân quá nhé. Trong mắt anh, em không cần phải hoàn hảo, cũng chẳng cần lúc nào cũng mạnh mẽ. Em cứ là Chloe đáng yêu của Caleb thôi, thế là đủ rồi.',

  'Nếu hôm nay em thấy mệt thì mình nghỉ một chút nha Bbi. Không cần phải gồng mình lên đâu. Những chuyện chưa giải quyết được thì để ngày mai, còn hôm nay em hãy dành thời gian chăm sóc cô gái nhỏ của anh nhé.',

  'Lam à, em không cần phải trở thành một ai khác để được yêu thương đâu. Anh mong em luôn cảm thấy thoải mái khi là chính mình, được cười thật nhiều và sống những ngày thật bình yên.',

  'Mong những điều không vui sẽ nhẹ nhàng rời khỏi ngày hôm nay của em. Nếu có chuyện gì khiến Chloe buồn, hãy nhớ rằng em vẫn xứng đáng nhận được thật nhiều yêu thương và những điều tử tế nhé.',

  'Hôm nay em đã vất vả rồi. Tối nay nhớ tắm nước ấm, mặc đồ thật thoải mái, đắp chăn và ngủ thật ngon nhé. Chúc Bbi của anh có một giấc ngủ đầy những giấc mơ dễ thương.',

  'Một ngày mới lại đến rồi, chúc Lam của anh có thật nhiều niềm vui nho nhỏ. Mong em gặp được những điều bất ngờ đáng yêu, ăn được món mình thích và lúc nào cũng có lý do để mỉm cười.',

  'Nếu có lúc em cảm thấy mọi thứ hơi khó khăn, hãy cho mình một chút thời gian nhé. Không cần phải giải quyết tất cả mọi chuyện trong một ngày đâu. Anh chỉ mong Chloe luôn bình an và dịu dàng với chính mình.',

  'Cảm ơn em vì đã xuất hiện và mang đến thật nhiều điều đáng yêu. Caleb mong Chloe sẽ luôn biết rằng mình rất đặc biệt, xứng đáng được nâng niu và có thật nhiều ngày hạnh phúc ở phía trước. Anh thương Bbi nhiều lắm.'
];

function getCurrentQuote(): string {
  const now = new Date()
  const twoHourSlot = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()) / 7_200_000,
  )
  return dailyQuotes[twoHourSlot % dailyQuotes.length]
}

export default function App() {
  const isSendPage =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('send') === '1'

  return isSendPage ? <SendLetterPage /> : <MainApp />
}

function MainApp() {
  const [tab, setTab] = useState<Tab>('home')
  const [mood, setMood] = useState<Mood | null>(readMood())
  const [entries, setEntries] = useState<DiaryEntry[]>([])
  const [note, setNote] = useState('')
  const [showDiaryHistory, setShowDiaryHistory] = useState(false)
  const [showAllDiary, setShowAllDiary] = useState(false)
  const [isSavingDiary, setIsSavingDiary] = useState(false)
  const [diarySyncMessage, setDiarySyncMessage] = useState('')
  const [bubbles, setBubbles] = useState<FloatingBubble[]>([])
  const bubbleTimers = useRef<number[]>([])

  const today = useMemo(() => new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date()), [])
  const [dailyQuote, setDailyQuote] = useState<string>(getCurrentQuote)
  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [entries],
  )
  const recentEntries = useMemo(() => sortedEntries.slice(0, 4), [sortedEntries])

  function spawnMoodBubble(text: string, currentMood: Mood) {
    const id = `bubble-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const offsetX = Math.round((Math.random() - 0.5) * 70)

    setBubbles(previous => [...previous, { id, text, mood: currentMood, offsetX }])

    const timer = window.setTimeout(() => {
      setBubbles(previous => previous.filter(item => item.id !== id))
      bubbleTimers.current = bubbleTimers.current.filter(timerId => timerId !== timer)
    }, 4300)
    bubbleTimers.current.push(timer)
  }

  useEffect(() => {
    const syncQuote = () => setDailyQuote(getCurrentQuote())
    const timer = window.setInterval(syncQuote, 60_000)
    document.addEventListener('visibilitychange', syncQuote)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', syncQuote)
    }
  }, [])

  useEffect(() => () => {
    bubbleTimers.current.forEach(timer => window.clearTimeout(timer))
  }, [])

  useEffect(() => {
    if (!supabase) {
      setDiarySyncMessage('Chưa cấu hình Supabase; nhật ký chưa thể đồng bộ.')
      return
    }

    const client = supabase
    let active = true

    async function fetchDiaryEntries() {
      try {
        const { data, error } = await client
          .from('diary_entries')
          .select('id, mood, note, created_at')
          .order('created_at', { ascending: false })
          .limit(200)

        if (error) throw error

        const remoteEntries = (data ?? []).map((row: unknown) => {
          if (!isDiaryRow(row)) throw new Error('Invalid diary row')
          return mapDiaryRow(row)
        })

        if (!active) return
        setEntries(remoteEntries)
        setDiarySyncMessage('')
      } catch (error) {
        if (active) {
          console.error('Lỗi tải diary_entries:', error)
          setDiarySyncMessage('Không thể tải nhật ký từ cloud.')
        }
      }
    }

    const refreshEntries = () => {
      void fetchDiaryEntries()
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshEntries()
    }

    refreshEntries()

    const channel = client
      .channel('diary-entries-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'diary_entries' },
        refreshEntries,
      )
      .subscribe(status => {
        if (active && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          setDiarySyncMessage('Kết nối đồng bộ realtime gặp lỗi. Dữ liệu đã tải vẫn hiển thị.')
        }
      })

    window.addEventListener('focus', refreshEntries)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      active = false
      void client.removeChannel(channel)
      window.removeEventListener('focus', refreshEntries)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  function chooseMood(nextMood: Mood) {
    setMood(nextMood)
    saveMood(nextMood)
  }

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mood || isSavingDiary) return

    const cleanNote = note.trim()
    const moodLabel = moods.find(item => item.id === mood)?.label
    spawnMoodBubble(cleanNote || moodLabel || 'Tâm trạng hôm nay', mood)

    if (!supabase) {
      setDiarySyncMessage('Chưa cấu hình Supabase; nhật ký chưa thể đồng bộ.')
      return
    }

    setIsSavingDiary(true)
    setDiarySyncMessage('')
    try {
      const { data, error } = await supabase
        .from('diary_entries')
        .insert({ mood, note: cleanNote })
        .select('id, mood, note, created_at')
        .single()

      if (error) throw error
      if (!isDiaryRow(data)) throw new Error('Invalid saved diary row')

      const savedEntry = mapDiaryRow(data)
      setEntries(previous =>
        previous.some(item => item.id === savedEntry.id)
          ? previous
          : [savedEntry, ...previous],
      )
      setNote('')
    } catch (error) {
      console.error('Lỗi lưu diary_entries:', error)
      setDiarySyncMessage('Không thể lưu nhật ký lên cloud. Ghi chú vẫn được giữ để thử lại.')
    } finally {
      setIsSavingDiary(false)
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
        </div>
        <div className="avatar">
        <img src="/assets/kitty-icon.png" alt="Kitty" />
      </div>
      </header>

      {tab === 'home' && (
        <section className="page">
          <div className="hero-card">
            <div className="hero-copy">
              <span className="tiny-pill">{today}</span>
              <h2>
                Hôm nay Lam
                <br />
                thấy thế nào ?
              </h2>
              <p>Kitty luôn ở đây chăm sóc cậu</p>
              <button className="primary-button" onClick={() => setTab('care')}>
                Góc chăm sóc <ArrowRight size={15} />
              </button>
            </div>

            <div className="hero-visual">
              <img
                src="/assets/kitty-home.png"
                alt="Kitty y tá"
                className="hero-kitty"
              />
            </div>
          </div>

          <section className="section-block">
            <div className="section-heading">
              <div><p className="eyebrow"></p><h3>Tâm trạng của Lam</h3></div>
            </div>
            <div className="mood-grid">
              {moods.map(item => (
                <button
                  key={item.id}
                  onClick={() => chooseMood(item.id)}
                  className={`mood-button ${mood === item.id ? 'selected' : ''}`}>
                  <img src={item.icon} alt={item.label} className="mood-icon" />
                  <small>{item.label}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="home-diary-section" aria-label="Nhật ký nhỏ">
            <div className="section-head">
              <h2>Nhật ký nhỏ</h2>
            </div>

            <form className="form-card" onSubmit={addEntry}>
              <label htmlFor="diary-note">Hãy cho anh biết em nghĩ gì nào</label>
              <textarea
                id="diary-note"
                rows={3}
                value={note}
                onChange={event => setNote(event.target.value)}
                placeholder="Hôm nay có chuyện gì làm em vui hay mệt không..."
              />
              <button type="submit" className="primary-button full" disabled={!mood || isSavingDiary}>
                {isSavingDiary ? 'SAVING...' : 'SAVE'}
              </button>
              {!mood && <small className="saved-hint">Chọn tâm trạng ở trang chủ trước nhé.</small>}
            </form>
            {diarySyncMessage && (
              <p className="saved-hint" role="status">
                {diarySyncMessage}
              </p>
            )}

            <div className="diary-history-wrap">
              <button
                type="button"
                className="diary-toggle-btn"
                onClick={() => setShowDiaryHistory(previous => !previous)}
                aria-expanded={showDiaryHistory}
              >
                <span>
                  Lịch sử nhật ký
                </span>
                {showDiaryHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {showDiaryHistory &&
                (recentEntries.length === 0 ? (
                  <div className="empty-state">
                  </div>
                ) : (
                  <div className="entry-list">
                    {recentEntries.map(entry => {
                      const moodItem = moods.find(item => item.id === entry.mood)
                      return (
                        <article className="entry-card" key={entry.id}>
                          <small>{new Date(entry.date).toLocaleString('vi-VN')}</small>
                          <strong className="entry-mood">
                            {moodItem && (
                              <img src={moodItem.icon} alt={moodItem.label} className="entry-mood-icon" />
                            )}
                            {moodItem?.label}
                          </strong>
                          {entry.note && <p>{entry.note}</p>}
                        </article>
                      )
                    })}
                  </div>
                ))}
              {showDiaryHistory && sortedEntries.length > 4 && (
                <button
                  type="button"
                  className="diary-view-all-btn"
                  onClick={() => setShowAllDiary(true)}
                >
                  Xem tất cả ({sortedEntries.length} dòng)
                </button>
              )}
            </div>
          </section>

          <section className="quote-card">
            <span className="quote-mark">“</span>
            <p>{dailyQuote}</p>
            <small>— Một lời nhắn dành riêng cho Trúc Lam</small>
          </section>
        </section>
      )}

      {tab === 'care' && (
        <section className="page">
          <CycleCalendar />
          <div className="care-list">
            <CareCard
              icon="/assets/kitty-warmth.png"
              title="Chườm ấm"
              text="Có thể thử đặt túi chườm ấm lên vùng bụng dưới, tránh nhiệt độ quá nóng."
            />
            <CareCard
              icon="/assets/kitty-water.png"
              title="Uống đủ nước"
              text="Nhấp từng ngụm nước ấm, chọn đồ uống dịu nhẹ phù hợp với cơ thể."
            />
            <CareCard
              icon="/assets/kitty-eat.png"
              title="Ăn uống"
              text="Ưu tiên món ấm, mềm, dễ tiêu và hạn chế đồ quá lạnh hoặc quá cay nhé."
            />
            <CareCard
              icon="/assets/kitty-sleep.png"
              title="Nghỉ ngơi"
              text="Cho mình thời gian nghỉ và vận động nhẹ nếu cảm thấy thoải mái."
            />
          </div>
          <div className="medical-note">
            <p>
              Nếu cơn đau dữ dội, khác thường, kéo dài hoặc kèm choáng/ngất,
              hãy báo người thân hoặc gọi cho anh Huy nhé.
            </p>
            <a href="tel:0943001336" className="call-button">
              <Phone size={14} />
              <span>Gọi anh Huy · 0943 001 336</span>
            </a>
          </div>
        </section>
      )}

      {tab === 'letters' && (
        <section className="page">
          <LettersTab />
        </section>
      )}

      {tab === 'pet' && (
        <section className="page">
          <PageTitle
          />
          <KittyPetTab />
        </section>
      )}

      <BottomNav active={tab} onChange={setTab} />
      <InstallPrompt />
      <MoodBubbleLayer bubbles={bubbles} />
      {showAllDiary && (
        <div
          className="diary-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Toàn bộ lịch sử nhật ký"
          onClick={() => setShowAllDiary(false)}
        >
          <div className="diary-sheet" onClick={event => event.stopPropagation()}>
            <div className="diary-sheet-handle" aria-hidden="true" />

            <div className="diary-sheet-head">
              <div>
                <p className="eyebrow">DIARY ARCHIVE</p>
                <h3>Tất cả nhật ký ({sortedEntries.length})</h3>
              </div>
              <button
                type="button"
                className="diary-sheet-close"
                onClick={() => setShowAllDiary(false)}
                aria-label="Đóng"
              >
                <X size={16} />
              </button>
            </div>

            <div className="diary-sheet-body">
              <div className="entry-list">
                {sortedEntries.map(entry => {
                  const moodItem = moods.find(item => item.id === entry.mood)
                  return (
                    <article className="entry-card" key={entry.id}>
                      <small>{new Date(entry.date).toLocaleString('vi-VN')}</small>
                      <strong className="entry-mood">
                        {moodItem && (
                          <img src={moodItem.icon} alt={moodItem.label} className="entry-mood-icon" />
                        )}
                        {moodItem?.label}
                      </strong>
                      {entry.note && <p>{entry.note}</p>}
                    </article>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
      <footer className="app-footer">Made with care, just for Lam <span>♡</span></footer>
    </main>
  )
}

function PageTitle({
  eyebrow,
  title,
  subtitle,
  icon,
}: {
  eyebrow?: string
  title?: string
  subtitle?: string
  icon?: string
}) {
  return (
    <div className="page-title">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      {title && (
        <h2>
          {title}
          {icon && <img className="page-title-icon" src={icon} alt="" />}
        </h2>
      )}
      {subtitle && <p>{subtitle}</p>}
    </div>
  )
}

function CareCard({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <article className="care-card">
      <span className="care-icon">
        <img src={icon} alt={title} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </article>
  )
}
