import type { CSSProperties } from 'react'
import type { Mood } from '../types'

export type FloatingBubble = {
  id: string
  text: string
  mood: Mood
  offsetX: number
}

type BubbleStyle = CSSProperties & {
  '--start-x': string
}

export default function MoodBubbleLayer({
  bubbles,
}: {
  bubbles: FloatingBubble[]
}) {
  if (bubbles.length === 0) return null

  return (
    <div className="mood-bubble-layer" aria-hidden="true">
      {bubbles.map(bubble => {
        const style: BubbleStyle = {
          '--start-x': `${bubble.offsetX}px`,
        }

        return (
          <div
            key={bubble.id}
            className={`mood-bubble mood-${bubble.mood}`}
            style={style}
          >
            <span className="mood-bubble-glint" />
            <p>{bubble.text}</p>
          </div>
        )
      })}
    </div>
  )
}
