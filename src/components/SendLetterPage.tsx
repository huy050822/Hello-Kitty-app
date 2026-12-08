import { useEffect, useState, type FormEvent } from 'react'
import { LogOut, Send, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Letter } from '../types'

export default function SendLetterPage() {
  const [signedIn, setSignedIn] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  const [title, setTitle] = useState('Gửi Lam thân mến')
  const [content, setContent] = useState('')
  const [sender, setSender] = useState('Anh Huy')
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [letters, setLetters] = useState<Letter[]>([])

  useEffect(() => {
    if (!supabase) return
    const client = supabase

    client.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session))
    })

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session))
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (signedIn) loadLetters()
  }, [signedIn])

  async function loadLetters() {
    if (!supabase) return
    const { data } = await supabase
      .from('letters')
      .select('*')
      .order('created_at', { ascending: false })
    if (data) setLetters(data as Letter[])
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setAuthError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setAuthError('Sai email hoặc mật khẩu.')
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !content.trim()) return
    setSending(true)
    setStatus('')

    const { error } = await supabase.from('letters').insert({
      title: title.trim() || 'Gửi Lam thân mến',
      content: content.trim(),
      sender: sender.trim() || 'Anh Huy',
    })

    setSending(false)
    if (error) {
      setStatus('Gửi thất bại, kiểm tra lại kết nối hoặc quyền RLS.')
      return
    }

    setContent('')
    setStatus('Đã gửi thư vào app của Lam.')
    loadLetters()
  }

  async function handleDelete(id: string) {
    if (!supabase) return
    await supabase.from('letters').delete().eq('id', id)
    setLetters((prev) => prev.filter((item) => item.id !== id))
  }

  async function handleLogout() {
    if (!supabase) return
    await supabase.auth.signOut()
  }

  if (!supabase) {
    return (
      <main className="app-shell">
        <p className="saved-hint">
          Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.
        </p>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">SENDER CONSOLE</p>
          <h1>Gửi thư cho Lam</h1>
        </div>
        {signedIn && (
          <button
            type="button"
            className="cycle-nav-btn"
            onClick={handleLogout}
            aria-label="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        )}
      </header>

      {!signedIn ? (
        <form className="form-card sender-form" onSubmit={handleLogin}>
          <label htmlFor="admin-email">Email quản trị</label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <label htmlFor="admin-pass">Mật khẩu</label>
          <input
            id="admin-pass"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {authError && <p className="saved-hint">{authError}</p>}
          <button type="submit" className="primary-button full">
            Đăng nhập
          </button>
        </form>
      ) : (
        <>
          <form className="form-card sender-form" onSubmit={handleSend}>
            <label htmlFor="letter-title">Tiêu đề thư</label>
            <input
              id="letter-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Gửi Lam thân mến"
            />

            <label htmlFor="letter-sender">Người gửi</label>
            <input
              id="letter-sender"
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="Anh Huy"
            />

            <label htmlFor="letter-content">Nội dung thư</label>
            <textarea
              id="letter-content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Viết lời nhắn muốn gửi cho Lam..."
              required
            />

            <button type="submit" className="primary-button full" disabled={sending}>
              <Send size={15} /> {sending ? 'Đang gửi...' : 'Gửi thư ngay'}
            </button>
            {status && <p className="saved-hint">{status}</p>}
          </form>

          <div className="entry-list">
            {letters.map((item) => (
              <article className="entry-card" key={item.id}>
                <div className="sender-entry-head">
                  <small>
                    {new Date(item.created_at).toLocaleString('vi-VN')} ·{' '}
                    {item.is_read ? 'Lam đã đọc' : 'Chưa mở'}
                  </small>
                  <button
                    type="button"
                    className="delete-icon-btn"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Xóa thư"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <strong>{item.title}</strong>
                <p>{item.content}</p>
              </article>
            ))}
          </div>
        </>
      )}
    </main>
  )
}
