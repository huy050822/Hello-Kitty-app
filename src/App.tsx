import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronUp, Phone, X } from 'lucide-react'
import BottomNav, { type Tab } from './components/BottomNav'
import CycleCalendarCard from './components/CycleCalendarCard'
import KittyPetTab from './components/KittyPetTab'
import LettersTab from './components/LettersTab'
import MoodBubbleLayer, { type FloatingBubble } from './components/MoodBubbleLayer'
import SendLetterPage from './components/SendLetterPage'
import { useAppData } from './context/AppDataContext'
import { readMood, saveMood } from './lib/storage'
import {
  ensurePushSubscribed,
  isPushSupported,
  isStandaloneIOS,
  syncPushIfGranted,
} from './utils/pushNotifications'
import { preloadImagesOnce } from './utils/preloadImages'
import type { DiaryEntry, Mood } from './types'

const moods: { id: Mood; icon: string; label: string }[] = [
  { id: 'happy', icon: '/assets/kitty-fun.webp', label: 'Vui vẻ' },
  { id: 'okay', icon: '/assets/kitty-normal.webp', label: 'Bình thường' },
  { id: 'tired', icon: '/assets/kitty-tired.webp', label: 'Mệt' },
  { id: 'cramps', icon: '/assets/kitty-angry.webp', label: 'Khó chịu' },
  { id: 'sad', icon: '/assets/kitty-sad.webp', label: 'Buồn' },
]

const KITTY_IMAGES = [
  '/assets/idle.webp',
  '/assets/kitty-home.webp',
  '/assets/kitty-fun.webp',
  '/assets/kitty-normal.webp',
  '/assets/kitty-tired.webp',
  '/assets/kitty-angry.webp',
  '/assets/kitty-sad.webp',
  '/assets/kitty-eat.webp',
  '/assets/kitty-sleep.webp',
  '/assets/kitty-wait.webp',
  '/assets/kitty-warmth.webp',
  '/assets/kitty-water.webp',
]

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
  const { diaryEntries, addDiaryEntry, isSupabaseReady } = useAppData()
  const [tab, setTab] = useState<Tab>('home')
  const [hasVisitedCare, setHasVisitedCare] = useState(false)
  const [mood, setMood] = useState<Mood | null>(readMood())
  const [note, setNote] = useState('')
  const [showDiaryHistory, setShowDiaryHistory] = useState(false)
  const [showAllDiary, setShowAllDiary] = useState(false)
  const [isSavingDiary, setIsSavingDiary] = useState(false)
  const [diarySyncMessage, setDiarySyncMessage] = useState('')
  const [bubbles, setBubbles] = useState<FloatingBubble[]>([])
  const bubbleTimers = useRef<number[]>([])

  useEffect(() => {
    if (!isStandaloneIOS() || !isPushSupported()) return

    if (Notification.permission === 'granted') {
      void syncPushIfGranted()
      return
    }

    if (Notification.permission === 'default') {
      const handleFirstTap = () => {
        void ensurePushSubscribed()
      }
      window.addEventListener('click', handleFirstTap, {
        once: true,
        capture: true,
      })
      return () => {
        window.removeEventListener('click', handleFirstTap, { capture: true })
      }
    }
  }, [])

  function changeTab(nextTab: Tab) {
    setTab(nextTab)
    if (nextTab === 'care') setHasVisitedCare(true)
  }

  const today = useMemo(() => new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date()), [])
  const [dailyQuote, setDailyQuote] = useState<string>(getCurrentQuote)
  const entries = useMemo<DiaryEntry[]>(
    () =>
      diaryEntries.map((entry) => ({
        id: entry.id,
        date: entry.created_at,
        mood: entry.mood,
        note: entry.note,
      })),
    [diaryEntries],
  )
  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [entries],
  )
  const recentEntries = useMemo(() => sortedEntries.slice(0, 4), [sortedEntries])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      preloadImagesOnce(KITTY_IMAGES)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [])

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

  useEffect(() => {
    if (!isSupabaseReady) {
      setDiarySyncMessage('Chưa cấu hình Supabase; nhật ký chỉ lưu trên thiết bị.')
    }
  }, [isSupabaseReady])

  useEffect(() => () => {
    bubbleTimers.current.forEach(timer => window.clearTimeout(timer))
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

    setIsSavingDiary(true)
    setDiarySyncMessage('')
    try {
      const saved = await addDiaryEntry(mood, cleanNote)
      if (!saved) {
        setDiarySyncMessage('Không thể lưu nhật ký lên cloud. Ghi chú vẫn được giữ để thử lại.')
        return
      }
      setNote('')
      if (!isSupabaseReady) {
        setDiarySyncMessage('Đã lưu trên thiết bị; chưa đồng bộ với Supabase.')
      }
    } catch (error) {
      console.error('Lỗi lưu nhật ký:', error)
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
        <img src="/assets/kitty-icon.webp" alt="Kitty" />
      </div>
      </header>

      {tab === 'home' && (
        <section className="page is-active">
          <div className="hero-card">
            <div className="hero-copy">
              <span className="tiny-pill">{today}</span>
              <h2>
                Hôm nay Lam
                <br />
                thấy thế nào ?
              </h2>
              <p>Kitty luôn ở đây chăm sóc cậu</p>
              <button className="primary-button" onClick={() => changeTab('care')}>
                Góc chăm sóc <ArrowRight size={15} />
              </button>
            </div>

            <div className="hero-visual">
              <img
                src="/assets/kitty-home.webp"
                alt="Kitty y tá"
                className="hero-kitty"
                fetchPriority="high"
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
                {isSavingDiary ? 'ĐANG LƯU...' : 'LƯU'}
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

      {(tab === 'care' || hasVisitedCare) && (
        <section className={`page ${tab === 'care' ? 'is-active' : ''}`} hidden={tab !== 'care'}>
          <CycleCalendarCard />
          <div className="care-list">
            <CareCard
              icon="/assets/kitty-warmth.webp"
              title="Chườm ấm"
              text="Nếu Lam có đau bụng quá, chườm ấm bụng đi nhé Lam, không hết ngay lập tức nhưng cái nóng từ túi chườm sẽ giúp Lam đỡ đau"
            />
            <CareCard
              icon="/assets/kitty-water.webp"
              title="Uống đủ nước"
              text="Nhớ uống nhiều nước Lam nhé, ngày 2 chai Aquafina 1.5L cho anh"
            />
            <CareCard
              icon="/assets/kitty-eat.webp"
              title="Ăn uống"
              text="Ăn ngày 3-5 buổi, đừng có ăn cá viên chiên nữa, ăn gì có chất đi Lam ơi, ăn kem đánh á"
            />
            <CareCard
              icon="/assets/kitty-sleep.webp"
              title="Nghỉ ngơi"
              text="Ngủ đủ nhé Lam, ngủ đủ anh 8 tiếng anh mua kẹo cho"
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
        <section className="page is-active">
          <LettersTab />
        </section>
      )}

      {tab === 'pet' && (
        <section className="page pet-page is-active">
          <KittyPetTab />
        </section>
      )}

      <BottomNav active={tab} onChange={changeTab} />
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
