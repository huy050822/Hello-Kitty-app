export type Mood = 'happy' | 'tired' | 'cramps' | 'sad' | 'okay'

export type DiaryEntry = {
  id: string
  date: string
  mood: Mood
  note: string
}

export type Letter = {
  id: string
  title: string
  content: string
  sender: string
  is_read: boolean
  created_at: string
}