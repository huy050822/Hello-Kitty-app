import { useEffect, useState } from 'react'
import {
  ArrowDown,
  Check,
  Compass,
  Copy,
  MoreHorizontal,
  PlusSquare,
  Share,
  X,
} from 'lucide-react'

type PromptMode = 'hidden' | 'open-safari' | 'safari-install'

const DISMISS_KEY = 'little-kitty-install-dismissed'

function detectPromptMode(): PromptMode {
  if (typeof window === 'undefined') return 'hidden'

  const nav = window.navigator as Navigator & { standalone?: boolean }
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)

  if (isStandalone) return 'hidden'

  const ua = nav.userAgent
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)

  if (!isIOS) return 'hidden'

  const isInAppBrowser =
    /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line|TikTok|Threads|Twitter|MicroMessenger/i.test(
      ua,
    )
  const isOtherBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua)

  if (isInAppBrowser || isOtherBrowser) {
    return 'open-safari'
  }

  return 'safari-install'
}

export default function InstallPrompt() {
  const [mode, setMode] = useState<PromptMode>('hidden')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(DISMISS_KEY) === '1') return
    setMode(detectPromptMode())
  }, [])

  function handleDismiss() {
    sessionStorage.setItem(DISMISS_KEY, '1')
    setMode('hidden')
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      const input = document.createElement('input')
      input.value = window.location.href
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }

  if (mode === 'hidden') return null

  if (mode === 'open-safari') {
    return (
      <div className="install-backdrop" role="dialog" aria-modal="true" aria-label="Hướng dẫn mở bằng Safari">
        <div className="install-modal">
          <p className="eyebrow">CÀI ĐẶT TRÊN IPHONE</p>
          <h3>Mở bằng Safari để cài app</h3>
          <p className="install-desc">
            App đang mở trong khung trình duyệt của ứng dụng chat. Hãy chuyển sang Safari để đưa ra màn hình chính nhé.
          </p>

          <ol className="install-steps">
            <li>
              <span className="step-num">1</span>
              <span>
                Chạm nút{' '}
                <strong className="inline-chip">
                  <MoreHorizontal size={13} />
                </strong>{' '}
                hoặc{' '}
                <strong className="inline-chip">
                  <Compass size={13} />
                </strong>{' '}
                ở góc màn hình.
              </span>
            </li>
            <li>
              <span className="step-num">2</span>
              <span>
                Chọn <strong>Mở bằng Safari</strong> (hoặc <strong>Mở trong trình duyệt</strong>).
              </span>
            </li>
          </ol>

          <button
            type="button"
            className="primary-button full"
            onClick={handleCopyLink}
          >
            {copied ? (
              <>
                <Check size={15} /> Đã sao chép, dán vào Safari nhé
              </>
            ) : (
              <>
                <Copy size={15} /> Hoặc sao chép đường link
              </>
            )}
          </button>

          <button
            type="button"
            className="install-skip-btn"
            onClick={handleDismiss}
          >
            Để sau, xem trước trong đây
          </button>
        </div>
      </div>
    )
  }

  return (
    <aside className="install-banner" role="dialog" aria-label="Hướng dẫn thêm vào Màn hình chính">
      <button
        type="button"
        className="install-close"
        onClick={handleDismiss}
        aria-label="Đóng hướng dẫn"
      >
        <X size={15} />
      </button>

      <div className="install-banner-head">
        <img src="/assets/kitty-icon.png" alt="Little Kitty" className="install-banner-icon" />
        <div>
          <strong>Cài Little Kitty về máy</strong>
          <small>Mở nhanh ngoài màn hình chính như app</small>
        </div>
      </div>

      <ol className="install-banner-steps">
        <li>
          <span>1. Bấm biểu tượng Chia sẻ</span>
          <span className="inline-chip">
            <Share size={13} />
          </span>
          <span>ở ngay dưới đây.</span>
        </li>
        <li>
          <span>2. Chọn</span>
          <strong className="inline-chip">
            <PlusSquare size={13} /> Thêm vào Màn hình chính
          </strong>
          <span>rồi bấm <strong>Thêm</strong>.</span>
        </li>
      </ol>

      <div className="install-arrow" aria-hidden="true">
        <ArrowDown size={18} />
      </div>
    </aside>
  )
}
