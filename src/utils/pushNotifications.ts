import { supabase } from '../lib/supabase'

const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
  'BCu30ymkVmsDbqL8tae69UwiMOz8BfCJxtwGqYCHoVg-jkl31ce-Ny9rgb0rKH1Xo74rcQ3hEuDzS8GZaqwFJO4'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function isStandaloneIOS(): boolean {
  if (typeof window === 'undefined') return false
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  const navigatorWithStandalone = navigator as Navigator & {
    standalone?: boolean
  }
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  return isIOS && isStandalone
}

async function saveCurrentSubscription(): Promise<boolean> {
  if (!supabase) return false

  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }

  const json = subscription.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      device_label: /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone' : 'Web',
    },
    { onConflict: 'endpoint' },
  )

  if (error) {
    console.error('Lỗi lưu thiết bị nhận thông báo:', error)
    return false
  }

  return true
}

export async function ensurePushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false
  if (Notification.permission === 'denied') return false

  try {
    if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') return false
    }

    return await saveCurrentSubscription()
  } catch (error) {
    console.error('Không thể đăng ký thông báo thư mới:', error)
    return false
  }
}

export async function syncPushIfGranted(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== 'granted') return
  try {
    await saveCurrentSubscription()
  } catch (error) {
    console.error('Silent push sync failed:', error)
  }
}
