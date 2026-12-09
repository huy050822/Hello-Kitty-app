export type PetStatKey = 'hunger' | 'happiness' | 'energy' | 'all' | 'none'
export type AlertLevel = 'critical' | 'warning' | 'gentle' | 'happy'

export interface PetStateInput {
  name?: string
  happiness: number
  hunger: number
  energy: number
}

export interface PetNotificationResult {
  level: AlertLevel
  stat: PetStatKey
  message: string
  actionLabel: string | null
  suggestedImage: string
  showTabBadge: boolean
}

const MESSAGES: Record<
  Exclude<AlertLevel, 'happy'>,
  Record<Exclude<PetStatKey, 'none'>, string[]>
> = {
  critical: {
    hunger: [
      'Cứu bé! {name} đói muốn xỉu ngang luôn rồi, cho ăn gấp gấp!',
      'Dỗi luôn đó nha, bụng đói cồn cào mà cậu chưa cho {name} ăn gì hết!',
    ],
    happiness: [
      '{name} phồng má giận cậu rồi đó! Mau xoa đầu năn nỉ bé đi!',
      'Huhu {name} cô đơn quá trời luôn, cậu mau vào dỗ bé liền đi mà!',
    ],
    energy: [
      'Sập nguồn thật rồi... {name} gục đầu ngủ gật tại chỗ luôn nè zZz...',
      'Báo động 1% pin! Cho {name} lên giường đắp chăn ngay cậu ơi!',
    ],
    all: ['Vừa đói vừa mệt lại vừa nhớ cậu... {name} cần được chiều gấp!'],
  },
  warning: {
    hunger: [
      'Đói meo râu rồi nè Lam ơi, {name} hết sức chạy nhảy luôn rồi...',
      'Bụng rỗng tuếch rồi cậu ơi, cho {name} ăn liền kẻo bé xỉu đó!',
    ],
    happiness: [
      'Cậu bỏ quên {name} hơi lâu rồi nha, bé tủi thân xịu mặt luôn nè...',
      'Không ai vuốt ve nên {name} buồn thiu rồi, dỗ bé đi mà~',
    ],
    energy: [
      'Hai mắt {name} díu lại rồi nè, cho bé đi ngủ gấp thôi cậu ơi...',
      'Pin của {name} sắp cạn rồi, cần sạc bằng một giấc ngủ ngon ngay!',
    ],
    all: ['{name} đang đuối lắm rồi nè, cho bé ăn rồi ngủ một giấc nha cậu!'],
  },
  gentle: {
    hunger: [
      'Bụng {name} bắt đầu kêu rột rột rồi nè, cho bé ăn miếng bánh nha!',
      'Hơi đói bụng xíu rồi cậu ơi, {name} thèm đồ ăn vặt quá~',
    ],
    happiness: [
      '{name} hơi chán một tẹo, cậu xoa đầu bé một cái đi mà~',
      'Đang nhớ cậu nè, lại chơi với {name} một chút nha!',
    ],
    energy: [
      'Ngáp một cái nhẹ... {name} hơi buồn ngủ rồi đó cậu ơi.',
      'Chơi nãy giờ hơi mỏi chân rồi, cho {name} chợp mắt tí nha~',
    ],
    all: ['{name} hơi xuống sức một chút rồi, vào chăm bé xíu nha cậu!'],
  },
}

const HAPPY_MESSAGES = [
  'Xoa đầu, cho ăn hay nói chuyện — {name} chiều cậu hết!',
  'No căng bụng, vui phơi phới! Cảm ơn Lam đã chăm {name} siêu khéo nha~',
  'Hôm nay {name} tràn đầy năng lượng luôn, cậu cần bé cổ vũ gì hông?',
]

function pickRandom(list: string[], name: string): string {
  const raw = list[Math.floor(Math.random() * list.length)]
  return raw.replace(/\{name\}/g, name)
}

export function getPetNotification(
  pet: PetStateInput,
): PetNotificationResult {
  const name = pet.name?.trim() || 'Bbi Chloe'
  const { hunger, happiness, energy } = pet

  if (hunger < 30 && happiness < 30 && energy < 30) {
    const level: Exclude<AlertLevel, 'happy'> =
      hunger < 20 || happiness < 20 || energy < 20 ? 'critical' : 'warning'
    return {
      level,
      stat: 'all',
      message: pickRandom(MESSAGES[level].all, name),
      actionLabel: 'Chăm sóc bé',
      suggestedImage: '/assets/kitty-sad.webp',
      showTabBadge: true,
    }
  }

  const stats: {
    key: 'hunger' | 'happiness' | 'energy'
    val: number
  }[] = [
    { key: 'hunger', val: hunger },
    { key: 'happiness', val: happiness },
    { key: 'energy', val: energy },
  ]
  stats.sort((a, b) => a.val - b.val)

  const lowest = stats[0]

  if (lowest.val < 60) {
    const level: Exclude<AlertLevel, 'happy'> =
      lowest.val < 20 ? 'critical' : lowest.val < 40 ? 'warning' : 'gentle'

    const actionMap: Record<'hunger' | 'happiness' | 'energy', string> = {
      hunger: 'Cho ăn',
      happiness: 'Vuốt ve',
      energy: 'Nghỉ ngơi',
    }

    const imageMap: Record<
      AlertLevel,
      Record<'hunger' | 'happiness' | 'energy', string>
    > = {
      critical: {
        hunger: '/assets/kitty-angry.webp',
        happiness: '/assets/kitty-angry.webp',
        energy: '/assets/kitty-tired.webp',
      },
      warning: {
        hunger: '/assets/kitty-sad.webp',
        happiness: '/assets/kitty-sad.webp',
        energy: '/assets/kitty-tired.webp',
      },
      gentle: {
        hunger: '/assets/kitty-normal.webp',
        happiness: '/assets/kitty-normal.webp',
        energy: '/assets/kitty-tired.webp',
      },
      happy: {
        hunger: '/assets/kitty-home.webp',
        happiness: '/assets/kitty-home.webp',
        energy: '/assets/kitty-home.webp',
      },
    }

    return {
      level,
      stat: lowest.key,
      message: pickRandom(MESSAGES[level][lowest.key], name),
      actionLabel: actionMap[lowest.key],
      suggestedImage: imageMap[level][lowest.key],
      showTabBadge: lowest.val < 40,
    }
  }

  const isSuperHappy = hunger > 85 && happiness > 85 && energy > 85
  return {
    level: 'happy',
    stat: 'none',
    message: pickRandom(HAPPY_MESSAGES, name),
    actionLabel: null,
    suggestedImage: isSuperHappy ? '/assets/kitty-fun.webp' : '/assets/kitty-home.webp',
    showTabBadge: false,
  }
}
