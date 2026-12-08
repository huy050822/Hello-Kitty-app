import { Cat, Heart, Home, NotebookPen } from 'lucide-react'

export type Tab = 'home' | 'care' | 'letters' | 'pet'

const items: { id: Tab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Nhà', Icon: Home },
  { id: 'care', label: 'Chăm sóc', Icon: Heart },
  { id: 'letters', label: 'Thư', Icon: NotebookPen },
  { id: 'pet', label: 'Kitty', Icon: Cat },
]

export default function BottomNav({ active, onChange }: {
  active: Tab
  onChange: (tab: Tab) => void
}) {
  return (
    <nav className="bottom-nav" aria-label="Điều hướng chính">
      {items.map(({ id, label, Icon }) => (
        <button key={id} type="button" className={`nav-item ${active === id ? 'active' : ''}`}
          onClick={() => onChange(id)} aria-current={active === id ? 'page' : undefined}>
          <Icon size={19} strokeWidth={2} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}