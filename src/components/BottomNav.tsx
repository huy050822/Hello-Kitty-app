import { Cat, Heart, Home, NotebookPen } from 'lucide-react'
import { useMemo } from 'react'
import { useAppData } from '../context/AppDataContext'
import { getPetNotification } from '../utils/petNotifications'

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
  const { pet } = useAppData()
  const petAlert = useMemo(
    () => getPetNotification(pet),
    [
      pet.name,
      Math.floor(pet.hunger / 10),
      Math.floor(pet.happiness / 10),
      Math.floor(pet.energy / 10),
    ],
  )

  return (
    <nav className="bottom-nav" aria-label="Điều hướng chính">
      {items.map(({ id, label, Icon }) => (
        <button key={id} type="button" className={`nav-item ${active === id ? 'active' : ''}`}
          onClick={() => onChange(id)} aria-current={active === id ? 'page' : undefined}>
          <Icon size={19} strokeWidth={2} />
          {id === 'pet' && petAlert.showTabBadge && (
            <span className="nav-item-badge" aria-hidden="true" />
          )}
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}