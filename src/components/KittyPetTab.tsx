import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Check,
  Cookie,
  Heart,
  Mic,
  MicOff,
  Moon,
  Pencil,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react'
import { useAppData } from '../context/AppDataContext'

type KittyState =
  | 'idle'
  | 'listening'
  | 'recording'
  | 'talking'
  | 'happy'
  | 'eating'
  | 'sleeping'

type PetStats = {
  happiness: number
  hunger: number
  energy: number
}

// Tốc độ tụt (% mỗi phút) — muốn test nhanh thì tăng tạm các số này lên
const DECAY_PER_MINUTE: PetStats = {
  hunger: 0.25, // Tụt nhanh nhất (~15%/giờ)
  energy: 0.16, // Tụt vừa (~10%/giờ)
  happiness: 0.12, // Tụt chậm (~7%/giờ)
}

const KITTY_SPRITES: Partial<Record<KittyState, string>> = {
  listening: '/assets/idle.webp',
  recording: '/assets/idle.webp',
  happy: '/assets/kitty-fun.webp',
  eating: '/assets/kitty-eat.webp',
  sleeping: '/assets/kitty-sleep.webp',
}

const DEFAULT_SPRITE = '/assets/idle.webp'

const SPEECH_THRESHOLD = 0.032
const SILENCE_MS = 850
const MAX_RECORD_MS = 8000
const PITCH_RATE = 1.65

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value))
}

function applyDecay(base: PetStats, updatedAtIso: string): PetStats {
  const updatedAt = new Date(updatedAtIso).getTime()
  const elapsedMs = Number.isFinite(updatedAt)
    ? Math.max(0, Date.now() - updatedAt)
    : 0
  const elapsedMin = elapsedMs / 60_000

  const nextHunger = clampStat(base.hunger - elapsedMin * DECAY_PER_MINUTE.hunger)
  const nextEnergy = clampStat(base.energy - elapsedMin * DECAY_PER_MINUTE.energy)
  // Nếu Kitty quá đói (< 20%) thì độ vui vẻ tụt nhanh hơn một chút
  const hungerPenalty = nextHunger < 20 ? 1.4 : 1
  const nextHappiness = clampStat(
    base.happiness - elapsedMin * DECAY_PER_MINUTE.happiness * hungerPenalty,
  )

  return {
    happiness: nextHappiness,
    hunger: nextHunger,
    energy: nextEnergy,
  }
}

function statToneClass(value: number): string {
  if (value <= 25) return 'is-low'
  if (value <= 50) return 'is-mid'
  return ''
}

const PET_LINES = [
  '{name} thích lắm, cảm ơn cậu đã xoa đầu!',
  'Êm quá đi mất, {name} muốn được vuốt thêm nữa cơ~',
  'Mỗi lần cậu chạm vào là {name} hết mệt liền luôn.',
  'Hì hì, nhột quá nhưng mà {name} thích lắm đó!',
  'Có cậu ở đây, hôm nay của {name} vui hẳn lên luôn.',
  '{name} dụi đầu vào tay cậu nè, thương cậu ghê!',
  'Cậu xoa đầu khéo quá, {name} sắp ngủ gật vì êm rồi~',
  'Tặng cậu một cái ôm thật chặt từ {name} nha!',
]

const FEED_LINES = [
  '{name} măm măm... bánh quy dâu ngon quá!',
  'Ngon xỉu luôn, cảm ơn đầu bếp của {name} nha!',
  'Chóp chép... vị này đúng gu {name} luôn đó!',
  'Ăn no rồi, {name} lại có sức chơi với cậu tiếp nè!',
  'Bánh thơm quá trời, cậu cũng nhớ ăn uống đầy đủ nha.',
  'Ưm ưm, đồ ăn cậu đưa lúc nào cũng ngon nhất hết!',
  '{name} ăn sạch bong luôn rồi nè, đỉnh quá đi!',
]

const SLEEP_LINES = [
  '{name} chợp mắt nghỉ một chút nhé...',
  'Khò khò... {name} đi sạc pin đây, chút nữa dậy chơi tiếp nha.',
  'Đắp chăn ấm quá, {name} mơ thấy cậu luôn đó...',
  '{name} nằm ngoan một xíu cho khỏe lại nè.',
  'Zzz... cậu cũng nhớ nghỉ ngơi khi mệt nhé!',
  'Chút xíu thôi là {name} đầy năng lượng lại ngay~',
]

const LISTENING_LINES = [
  '{name} đang lắng nghe... cậu nói gì đi nào!',
  'Tai {name} dỏng lên rồi nè, cậu kể chuyện đi!',
  '{name} nghe rõ lắm, nói gì vui vui cho {name} nhại theo nha!',
  'Hôm nay của cậu thế nào? Kể {name} nghe với!',
]

const STATUS_LINES = {
  hungry: [
    '{name} đói bụng rồi, cho {name} ăn chút bánh nhé!',
    'Bụng {name} kêu rột rột rồi nè, tiếp tế đồ ăn đi cậu ơi~',
    'Cho {name} măm một miếng bánh quy đi mà!',
  ],
  sleepy: [
    '{name} hơi buồn ngủ rồi, cho {name} nghỉ ngơi một chút nhé.',
    'Mắt {name} díu lại rồi nè... cho {name} chợp mắt xíu nha.',
    '{name} hết pin mất rồi, bấm Nghỉ ngơi giúp {name} nhé!',
  ],
  lonely: [
    '{name} đang nhớ cậu, chạm vào để xoa đầu {name} đi.',
    'Lâu rồi chưa được vuốt ve, {name} dỗi nhẹ đó nha~',
    'Xoa đầu {name} một cái cho {name} vui lên đi cậu!',
  ],
  normal: [
    'Chạm vào {name} để vuốt ve hoặc bật mic để nói chuyện nhé.',
    '{name} đang ngoan ngoãn đợi cậu chơi cùng nè!',
    'Hôm nay cậu thấy sao? Bật mic kể cho {name} nghe đi!',
    'Xoa đầu, cho ăn hay nói chuyện — {name} chiều cậu hết!',
  ],
} as const

function pickRandomLine(
  lines: readonly string[],
  name: string,
  lastLine?: string | null,
) {
  const formatted = lines.map((line) => line.replace(/\{name\}/g, name))
  const pool =
    lastLine && formatted.length > 1
      ? formatted.filter((line) => line !== lastLine)
      : formatted
  return pool[Math.floor(Math.random() * pool.length)]
}

export default function KittyPetTab() {
  const { pet, updatePetStats, renamePet } = useAppData()
  const [kittyState, setKittyState] = useState<KittyState>('idle')
  const [micEnabled, setMicEnabled] = useState(false)
  const [micError, setMicError] = useState('')
  const [customStatus, setCustomStatus] = useState<string | null>(null)
  const [talkLevel, setTalkLevel] = useState(0)
  const [fxBurst, setFxBurst] = useState<{ id: number; type: 'heart' | 'food' | 'sleep' } | null>(null)
  const petName = pet.name
  const [isEditingName, setIsEditingName] = useState(false)
  const [draftName, setDraftName] = useState('Kitty')
  const [nameSaveError, setNameSaveError] = useState('')
  const petNameRef = useRef(petName)
  const lastLineRef = useRef<string | null>(null)
  const [clock, setClock] = useState(() => Date.now())
  const stats = useMemo(
    () =>
      applyDecay(
        {
          happiness: pet.happiness,
          hunger: pet.hunger,
          energy: pet.energy,
        },
        pet.updated_at,
      ),
    [pet, clock],
  )

  const audioCtxRef = useRef<AudioContext | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const rafRef = useRef<number | null>(null)
  const talkRafRef = useRef<number | null>(null)

  const isRecordingRef = useRef(false)
  const isTalkingRef = useRef(false)
  const cooldownUntilRef = useRef(0)
  const lastSoundAtRef = useRef(0)
  const recordStartedAtRef = useRef(0)
  const actionTimerRef = useRef<number | null>(null)

  useEffect(() => {
    petNameRef.current = petName
  }, [petName])

  useEffect(() => {
    const tickId = window.setInterval(() => setClock(Date.now()), 15_000)
    return () => {
      window.clearInterval(tickId)
    }
  }, [])

  // Dọn tài nguyên mic khi rời tab
  useEffect(() => {
    return () => {
      stopVoiceEngine()
      if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current)
    }
  }, [])

  function commitStatUpdate(delta: Partial<PetStats>) {
    updatePetStats((previous) => {
      const current = applyDecay(
        {
          happiness: previous.happiness,
          hunger: previous.hunger,
          energy: previous.energy,
        },
        previous.updated_at,
      )
      return {
        happiness: clampStat(current.happiness + (delta.happiness ?? 0)),
        hunger: clampStat(current.hunger + (delta.hunger ?? 0)),
        energy: clampStat(current.energy + (delta.energy ?? 0)),
      }
    })
  }

  function startEditingName() {
    setDraftName(petName)
    setNameSaveError('')
    setIsEditingName(true)
  }

  async function handleSaveName(e: FormEvent) {
    e.preventDefault()
    const cleanName = draftName.trim().slice(0, 20) || 'Kitty'
    petNameRef.current = cleanName
    setIsEditingName(false)
    setNameSaveError('')

    const saved = await renamePet(cleanName)
    if (!saved) {
      setNameSaveError('Không thể lưu tên nhân vật.')
    }
  }

  function stopVoiceEngine() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (talkRafRef.current) {
      cancelAnimationFrame(talkRafRef.current)
      talkRafRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.onstop = null
      recorderRef.current.stop()
    }
    recorderRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close()
    }
    audioCtxRef.current = null
    analyserRef.current = null
    isRecordingRef.current = false
    isTalkingRef.current = false
    setTalkLevel(0)
    setMicEnabled(false)
    setKittyState('idle')
  }

  async function playMimicBlob(blob: Blob) {
    const ctx = audioCtxRef.current
    if (!ctx || blob.size < 800) {
      if (streamRef.current) setKittyState('listening')
      return
    }

    try {
      if (ctx.state === 'suspended') await ctx.resume()
      const arrayBuffer = await blob.arrayBuffer()
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0))

      const source = ctx.createBufferSource()
      source.buffer = audioBuffer
      source.playbackRate.value = PITCH_RATE

      const playbackAnalyser = ctx.createAnalyser()
      playbackAnalyser.fftSize = 256

      source.connect(playbackAnalyser)
      playbackAnalyser.connect(ctx.destination)

      isTalkingRef.current = true
      setKittyState('talking')
      setCustomStatus(`${petNameRef.current} đang nhại lại lời cậu...`)

      const freqData = new Uint8Array(playbackAnalyser.frequencyBinCount)
      const animateTalk = () => {
        if (!isTalkingRef.current) {
          setTalkLevel(0)
          return
        }
        playbackAnalyser.getByteFrequencyData(freqData)
        let sum = 0
        for (let i = 0; i < freqData.length; i++) sum += freqData[i]
        const avg = sum / freqData.length / 255
        setTalkLevel(Math.min(1, avg * 2.5))
        talkRafRef.current = requestAnimationFrame(animateTalk)
      }
      animateTalk()

      source.onended = () => {
        isTalkingRef.current = false
        setTalkLevel(0)
        cooldownUntilRef.current = performance.now() + 600
        commitStatUpdate({ happiness: 4, energy: -1.5 })
        if (streamRef.current) {
          setKittyState('listening')
          setCustomStatus(nextLine(LISTENING_LINES, petNameRef.current))
        } else {
          setKittyState('idle')
          setCustomStatus(null)
        }
      }

      source.start(0)
    } catch {
      isTalkingRef.current = false
      setTalkLevel(0)
      if (streamRef.current) {
        setKittyState('listening')
        setCustomStatus(nextLine(LISTENING_LINES, petNameRef.current))
      }
    }
  }

  function startRecordingSegment() {
    const stream = streamRef.current
    if (!stream || isRecordingRef.current || isTalkingRef.current) return

    chunksRef.current = []
    let recorder: MediaRecorder
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
    } catch {
      recorder = new MediaRecorder(stream)
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data)
    }

    recorder.onstop = () => {
      isRecordingRef.current = false
      const recordedBlob = new Blob(chunksRef.current, {
        type: recorder.mimeType || 'audio/webm',
      })
      chunksRef.current = []
      playMimicBlob(recordedBlob)
    }

    recorderRef.current = recorder
    isRecordingRef.current = true
    recordStartedAtRef.current = performance.now()
    lastSoundAtRef.current = performance.now()
    recorder.start()
    setKittyState('recording')
    setCustomStatus(`${petNameRef.current} đang nghe cậu nói...`)
  }

  function stopRecordingSegment() {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop()
    }
  }

  async function toggleMic() {
    if (micEnabled) {
      stopVoiceEngine()
      setCustomStatus(null)
      return
    }

    setMicError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') await ctx.resume()

      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      source.connect(analyser)

      audioCtxRef.current = ctx
      streamRef.current = stream
      analyserRef.current = analyser

      setMicEnabled(true)
      setKittyState('listening')
      setCustomStatus(nextLine(LISTENING_LINES, petNameRef.current))

      const buffer = new Float32Array(analyser.fftSize)
      const monitorLoop = () => {
        if (!analyserRef.current || !streamRef.current) return

        analyserRef.current.getFloatTimeDomainData(buffer)
        let sumSq = 0
        for (let i = 0; i < buffer.length; i++) sumSq += buffer[i] * buffer[i]
        const rms = Math.sqrt(sumSq / buffer.length)
        const now = performance.now()

        if (!isTalkingRef.current && now >= cooldownUntilRef.current) {
          if (rms > SPEECH_THRESHOLD) {
            lastSoundAtRef.current = now
            if (!isRecordingRef.current) {
              startRecordingSegment()
            }
          } else if (isRecordingRef.current) {
            const silentLongEnough = now - lastSoundAtRef.current > SILENCE_MS
            const recordedTooLong =
              now - recordStartedAtRef.current > MAX_RECORD_MS
            if (silentLongEnough || recordedTooLong) {
              stopRecordingSegment()
            }
          }
        }

        rafRef.current = requestAnimationFrame(monitorLoop)
      }
      monitorLoop()
    } catch {
      setMicError(
        'Không mở được micro. Hãy cấp quyền micro cho trình duyệt rồi thử lại.',
      )
      stopVoiceEngine()
    }
  }

  function triggerCareAction(
    nextState: KittyState,
    message: string,
    fxType: 'heart' | 'food' | 'sleep',
    duration = 2200,
  ) {
    if (isRecordingRef.current || isTalkingRef.current) return
    if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current)

    setKittyState(nextState)
    setCustomStatus(message)
    setFxBurst({ id: Date.now(), type: fxType })

    actionTimerRef.current = window.setTimeout(() => {
      setKittyState(micEnabled ? 'listening' : 'idle')
      setCustomStatus(
        micEnabled ? nextLine(LISTENING_LINES, petNameRef.current) : null,
      )
    }, duration)
  }

  function nextLine(lines: readonly string[], name = petName) {
    const picked = pickRandomLine(lines, name, lastLineRef.current)
    lastLineRef.current = picked
    return picked
  }

  function handlePetKitty() {
    commitStatUpdate({ happiness: 10, energy: -1 })
    triggerCareAction('happy', nextLine(PET_LINES), 'heart')
  }

  function handleFeedKitty() {
    commitStatUpdate({ hunger: 18, happiness: 5 })
    triggerCareAction('eating', nextLine(FEED_LINES), 'food')
  }

  function handleSleepKitty() {
    commitStatUpdate({ energy: 22, hunger: -2 })
    triggerCareAction('sleeping', nextLine(SLEEP_LINES), 'sleep', 2800)
  }

  // Thông điệp tự động dựa trên tình trạng thanh năng lượng
  const statusBucket =
    stats.hunger <= 25
      ? 'hungry'
      : stats.energy <= 25
        ? 'sleepy'
        : stats.happiness <= 25
          ? 'lonely'
          : 'normal'

  const statusLineIndex = useMemo(
    () => Math.floor(Math.random() * STATUS_LINES[statusBucket].length),
    [statusBucket],
  )

  const defaultStatus = STATUS_LINES[statusBucket][statusLineIndex].replace(
    /\{name\}/g,
    petName,
  )

  const displayStatus = customStatus ?? defaultStatus
  const isDroopy =
    kittyState === 'idle' &&
    (stats.hunger <= 25 || stats.energy <= 25 || stats.happiness <= 25)

  const spriteSrc = KITTY_SPRITES[kittyState] ?? DEFAULT_SPRITE

  return (
    <div className="kitty-pet-wrap">
      {/* 3 thanh chỉ số tự tụt theo thời gian */}
      <div className="kitty-stats">
        <div className="kitty-stat-item">
          <div className="kitty-stat-head">
            <span>Vui vẻ</span>
            <strong>{Math.round(stats.happiness)}%</strong>
          </div>
          <div className="kitty-stat-bar">
            <i
              className={statToneClass(stats.happiness)}
              style={{ width: `${Math.round(stats.happiness)}%` }}
            />
          </div>
        </div>

        <div className="kitty-stat-item">
          <div className="kitty-stat-head">
            <span>No bụng</span>
            <strong>{Math.round(stats.hunger)}%</strong>
          </div>
          <div className="kitty-stat-bar">
            <i
              className={statToneClass(stats.hunger)}
              style={{ width: `${Math.round(stats.hunger)}%` }}
            />
          </div>
        </div>

        <div className="kitty-stat-item">
          <div className="kitty-stat-head">
            <span>Năng lượng</span>
            <strong>{Math.round(stats.energy)}%</strong>
          </div>
          <div className="kitty-stat-bar">
            <i
              className={statToneClass(stats.energy)}
              style={{ width: `${Math.round(stats.energy)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Sân khấu nhân vật Hello Kitty 3D */}
      <div
        className={`kitty-stage state-${kittyState} ${isDroopy ? 'is-droopy' : ''}`}
      >
        <div className="kitty-speech-pill">
          {kittyState === 'talking' && <Volume2 size={14} />}
          <span>{displayStatus}</span>
        </div>

        <button
          type="button"
          className="kitty-character-btn"
          onClick={handlePetKitty}
          aria-label={`Vuốt ve ${petName}`}
        >
          {/* Hiệu ứng hạt bay theo hành động */}
          {fxBurst && (
            <div key={fxBurst.id} className="kitty-fx-layer" aria-hidden="true">
              {fxBurst.type === 'heart' && (
                <>
                  <Heart size={16} fill="#f06b98" color="#f06b98" />
                  <Sparkles size={14} color="#f398b8" />
                  <Heart size={14} fill="#e85b8b" color="#e85b8b" />
                </>
              )}
              {fxBurst.type === 'food' && (
                <>
                  <Cookie size={16} color="#d47a4a" />
                  <Sparkles size={14} color="#f08eb0" />
                  <Cookie size={13} color="#e09464" />
                </>
              )}
              {fxBurst.type === 'sleep' && (
                <span className="kitty-zzz">Zzz</span>
              )}
            </div>
          )}

          {/* Sóng âm khi đang nghe / nhại giọng */}
          {(kittyState === 'recording' || kittyState === 'talking') && (
            <div className="kitty-sound-rings" aria-hidden="true">
              <span />
              <span />
            </div>
          )}

          <div
            className="kitty-sprite-rig"
            style={{
              ['--talk-lift' as string]: `${Math.round(talkLevel * -12)}px`,
              ['--talk-stretch-y' as string]: (1 + talkLevel * 0.1).toFixed(3),
              ['--talk-stretch-x' as string]: (1 - talkLevel * 0.05).toFixed(3),
            }}
          >
            <img
              src={spriteSrc}
              alt="Hello Kitty"
              className="kitty-sprite-img"
              draggable={false}
              onError={(e) => {
                if (!e.currentTarget.src.endsWith(DEFAULT_SPRITE)) {
                  e.currentTarget.src = DEFAULT_SPRITE
                }
              }}
            />
          </div>

          <span className="kitty-floor-shadow" aria-hidden="true" />
        </button>

        {isEditingName ? (
          <form className="kitty-name-form" onSubmit={handleSaveName}>
            <input
              type="text"
              className="kitty-name-input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={20}
              placeholder="Đặt tên cho bé..."
              autoFocus
            />
            <button
              type="submit"
              className="kitty-name-icon-btn is-save"
              aria-label="Lưu tên"
            >
              <Check size={15} />
            </button>
            <button
              type="button"
              className="kitty-name-icon-btn"
              onClick={() => setIsEditingName(false)}
              aria-label="Hủy"
            >
              <X size={15} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="kitty-name-badge"
            onClick={startEditingName}
            title="Bấm để đổi tên"
          >
            <span>{petName}</span>
            <Pencil size={13} />
          </button>
        )}
        {nameSaveError && <p className="kitty-name-error">{nameSaveError}</p>}

        {micError && <p className="kitty-mic-error">{micError}</p>}
      </div>

      {/* Nút bật/tắt chế độ nhại giọng */}
      <button
        type="button"
        className={`kitty-mic-btn ${micEnabled ? 'is-active' : ''}`}
        onClick={toggleMic}
      >
        {micEnabled ? <MicOff size={18} /> : <Mic size={18} />}
        <span>
          {micEnabled
            ? 'Tắt chế độ nhại giọng'
            : `Bật mic để ${petName} nhại giọng`}
        </span>
      </button>

      {/* 3 nút chăm sóc nhân vật */}
      <div className="kitty-care-actions">
        <button type="button" className="kitty-action-btn" onClick={handlePetKitty}>
          <Heart size={18} />
          <span>Vuốt ve</span>
        </button>
        <button type="button" className="kitty-action-btn" onClick={handleFeedKitty}>
          <Cookie size={18} />
          <span>Cho ăn</span>
        </button>
        <button type="button" className="kitty-action-btn" onClick={handleSleepKitty}>
          <Moon size={18} />
          <span>Nghỉ ngơi</span>
        </button>
      </div>
    </div>
  )
}