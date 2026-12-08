import { useEffect, useRef, useState } from 'react'
import { Cookie, Heart, Mic, MicOff, Moon, Sparkles, Volume2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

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

const PET_ROW_ID = 'lam-kitty'

// Tốc độ tụt (% mỗi phút) — muốn test nhanh thì tăng tạm các số này lên
const DECAY_PER_MINUTE: PetStats = {
  hunger: 0.25, // Tụt nhanh nhất (~15%/giờ)
  energy: 0.16, // Tụt vừa (~10%/giờ)
  happiness: 0.12, // Tụt chậm (~7%/giờ)
}

const KITTY_SPRITES: Record<KittyState, string> = {
  idle: '/assets/idle.png',
  listening: '/assets/idle.png',
  recording: '/assets/idle.png',
  talking: '/kitty/talking.png',
  happy: '/kitty/happy.png',
  eating: '/kitty/eating.png',
  sleeping: '/kitty/sleeping.png',
}

const DEFAULT_SPRITE = '/assets/idle.png'

const SPEECH_THRESHOLD = 0.032
const SILENCE_MS = 850
const MAX_RECORD_MS = 8000
const PITCH_RATE = 1.65

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value))
}

function applyDecay(base: PetStats, updatedAtIso: string): PetStats {
  const elapsedMs = Math.max(0, Date.now() - new Date(updatedAtIso).getTime())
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

export default function KittyPetTab() {
  const [kittyState, setKittyState] = useState<KittyState>('idle')
  const [micEnabled, setMicEnabled] = useState(false)
  const [micError, setMicError] = useState('')
  const [customStatus, setCustomStatus] = useState<string | null>(null)
  const [talkLevel, setTalkLevel] = useState(0)
  const [fxBurst, setFxBurst] = useState<{ id: number; type: 'heart' | 'food' | 'sleep' } | null>(null)

  const [stats, setStats] = useState<PetStats>({
    happiness: 85,
    hunger: 80,
    energy: 90,
  })
  const baseStatsRef = useRef<{ values: PetStats; updatedAt: string }>({
    values: { happiness: 85, hunger: 80, energy: 90 },
    updatedAt: new Date().toISOString(),
  })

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

  // Tải trạng thái từ Supabase & cập nhật tụt chỉ số mỗi 15 giây
  useEffect(() => {
    let active = true

    async function pullPetState() {
      if (!supabase) return
      const { data, error } = await supabase
        .from('pet_state')
        .select('happiness, hunger, energy, updated_at')
        .eq('id', PET_ROW_ID)
        .single()

      if (error || !data || !active) return

      const baseValues: PetStats = {
        happiness: Number(data.happiness),
        hunger: Number(data.hunger),
        energy: Number(data.energy),
      }
      baseStatsRef.current = {
        values: baseValues,
        updatedAt: data.updated_at as string,
      }
      setStats(applyDecay(baseValues, data.updated_at as string))
    }

    pullPetState()

    const tickId = window.setInterval(() => {
      const { values, updatedAt } = baseStatsRef.current
      setStats(applyDecay(values, updatedAt))
    }, 15_000)

    const client = supabase
    const channel = client
      ? client
          .channel('pet-state-realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'pet_state' },
            () => {
              pullPetState()
            },
          )
          .subscribe()
      : null

    return () => {
      active = false
      window.clearInterval(tickId)
      if (client && channel) client.removeChannel(channel)
    }
  }, [])

  // Dọn tài nguyên mic khi rời tab
  useEffect(() => {
    return () => {
      stopVoiceEngine()
      if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current)
    }
  }, [])

  async function commitStatUpdate(delta: Partial<PetStats>) {
    const current = applyDecay(
      baseStatsRef.current.values,
      baseStatsRef.current.updatedAt,
    )
    const next: PetStats = {
      happiness: clampStat(current.happiness + (delta.happiness ?? 0)),
      hunger: clampStat(current.hunger + (delta.hunger ?? 0)),
      energy: clampStat(current.energy + (delta.energy ?? 0)),
    }
    const nowIso = new Date().toISOString()

    baseStatsRef.current = { values: next, updatedAt: nowIso }
    setStats(next)

    if (!supabase) return
    await supabase.from('pet_state').upsert({
      id: PET_ROW_ID,
      happiness: next.happiness,
      hunger: next.hunger,
      energy: next.energy,
      updated_at: nowIso,
    })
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
      setCustomStatus('Kitty đang nhại lại lời cậu...')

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
          setCustomStatus('Kitty đang lắng nghe... cậu nói tiếp đi!')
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
        setCustomStatus('Kitty đang lắng nghe... thử nói rõ hơn chút nhé.')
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
    setCustomStatus('Kitty đang nghe cậu nói...')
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
      setCustomStatus('Kitty đang lắng nghe... cậu nói gì đi nào!')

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
        micEnabled ? 'Kitty đang lắng nghe... cậu nói gì đi nào!' : null,
      )
    }, duration)
  }

  function handlePetKitty() {
    commitStatUpdate({ happiness: 10, energy: -1 })
    triggerCareAction('happy', 'Kitty thích lắm, cảm ơn cậu đã xoa đầu!', 'heart')
  }

  function handleFeedKitty() {
    commitStatUpdate({ hunger: 18, happiness: 5 })
    triggerCareAction('eating', 'Măm măm... bánh quy dâu ngon quá!', 'food')
  }

  function handleSleepKitty() {
    commitStatUpdate({ energy: 22, hunger: -2 })
    triggerCareAction(
      'sleeping',
      'Kitty chợp mắt nghỉ một chút nhé...',
      'sleep',
      2800,
    )
  }

  // Thông điệp tự động dựa trên tình trạng thanh năng lượng
  const defaultStatus =
    stats.hunger <= 25
      ? 'Kitty đói bụng rồi, cho Kitty ăn chút bánh nhé!'
      : stats.energy <= 25
        ? 'Kitty hơi buồn ngủ rồi, cho Kitty nghỉ ngơi một chút nhé.'
        : stats.happiness <= 25
          ? 'Kitty đang nhớ cậu, chạm vào để xoa đầu Kitty đi.'
          : 'Chạm vào Kitty để vuốt ve hoặc bật mic để nói chuyện nhé.'

  const displayStatus = customStatus ?? defaultStatus
  const isDroopy =
    kittyState === 'idle' &&
    (stats.hunger <= 25 || stats.energy <= 25 || stats.happiness <= 25)

  const spriteSrc = KITTY_SPRITES[kittyState]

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
          aria-label="Vuốt ve Hello Kitty"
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
            : 'Bật mic để Kitty nhại giọng'}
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