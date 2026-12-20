export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const

export const DEFAULT_RECENT_EMOJIS = [
  '😂',
  '😭',
  '💔',
  '😌',
  '💯',
  '❤️',
  '🙌',
  '📝',
  '🤗',
  '🙂',
  '🤭',
  '✅',
  '🙏',
  '💋',
  '🔥',
  '👏',
]

export interface EmojiEntry {
  char: string
  keywords: string
}

export interface EmojiCategory {
  id:
    | 'smileys'
    | 'animals'
    | 'food'
    | 'activities'
    | 'travel'
    | 'objects'
    | 'symbols'
    | 'flags'
  label: string
  icon: string
  emojis: EmojiEntry[]
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys & People',
    icon: '😀',
    emojis: [
      { char: '😀', keywords: 'grin happy smile' },
      { char: '😃', keywords: 'happy smile big' },
      { char: '😄', keywords: 'happy laugh eyes' },
      { char: '😁', keywords: 'grin teeth smile' },
      { char: '😆', keywords: 'laugh squint xd' },
      { char: '🥹', keywords: 'touched tears grateful' },
      { char: '😅', keywords: 'sweat laugh nervous' },
      { char: '😂', keywords: 'joy laugh cry tears lol' },
      { char: '🤣', keywords: 'rofl laugh floor' },
      { char: '🥲', keywords: 'smile tear bittersweet' },
      { char: '😊', keywords: 'blush warm happy' },
      { char: '😇', keywords: 'angel halo innocent' },
      { char: '🙂', keywords: 'smile slight' },
      { char: '🙃', keywords: 'upside down silly' },
      { char: '😉', keywords: 'wink flirt' },
      { char: '😌', keywords: 'relieved calm peaceful' },
      { char: '😍', keywords: 'heart eyes love' },
      { char: '🥰', keywords: 'love hearts smiling' },
      { char: '😘', keywords: 'kiss love heart' },
      { char: '😋', keywords: 'yum tasty delicious' },
      { char: '😛', keywords: 'tongue playful' },
      { char: '😜', keywords: 'wink tongue crazy' },
      { char: '🤪', keywords: 'zany goofy wild' },
      { char: '🤨', keywords: 'eyebrow skeptical' },
      { char: '🧐', keywords: 'monocle inspect curious' },
      { char: '🤓', keywords: 'nerd glasses smart' },
      { char: '😎', keywords: 'cool sunglasses' },
      { char: '🥳', keywords: 'party celebrate birthday' },
      { char: '😏', keywords: 'smirk sly' },
      { char: '😔', keywords: 'sad pensive' },
      { char: '😞', keywords: 'disappointed sad' },
      { char: '😢', keywords: 'cry sad tear' },
      { char: '😭', keywords: 'sob loud cry tears' },
      { char: '😤', keywords: 'frustrated huff triumph' },
      { char: '😠', keywords: 'angry mad' },
      { char: '😡', keywords: 'rage furious' },
      { char: '🤯', keywords: 'mind blown shocked' },
      { char: '😳', keywords: 'flushed surprised' },
      { char: '😱', keywords: 'scream shocked omg' },
      { char: '😨', keywords: 'fear scared' },
      { char: '🤗', keywords: 'hug warm hands' },
      { char: '🤔', keywords: 'think hmm' },
      { char: '🫣', keywords: 'peek shy' },
      { char: '🤭', keywords: 'oops giggle cover mouth' },
      { char: '🫡', keywords: 'salute respect yes' },
      { char: '🤫', keywords: 'shh quiet secret' },
      { char: '😐', keywords: 'neutral meh' },
      { char: '🙄', keywords: 'eyeroll whatever' },
      { char: '😴', keywords: 'sleep tired zzz' },
      { char: '🤒', keywords: 'sick fever' },
      { char: '🤝', keywords: 'handshake deal agree' },
      { char: '👍', keywords: 'thumbs up ok yes like good' },
      { char: '👎', keywords: 'thumbs down no dislike' },
      { char: '👏', keywords: 'clap applause bravo' },
      { char: '🙌', keywords: 'raised hands praise yay' },
      { char: '🙏', keywords: 'pray please thanks grateful' },
      { char: '💪', keywords: 'strong muscle flex' },
      { char: '👋', keywords: 'wave hello hi bye' },
      { char: '✌️', keywords: 'peace victory two' },
      { char: '🤞', keywords: 'crossed fingers luck' },
      { char: '👌', keywords: 'ok perfect nice' },
      { char: '🤌', keywords: 'chef kiss perfect' },
      { char: '🫶', keywords: 'heart hands love' },
      { char: '❤️', keywords: 'red heart love' },
      { char: '🧡', keywords: 'orange heart' },
      { char: '💛', keywords: 'yellow heart' },
      { char: '💚', keywords: 'green heart' },
      { char: '💙', keywords: 'blue heart' },
      { char: '💜', keywords: 'purple heart' },
      { char: '🖤', keywords: 'black heart' },
      { char: '🤍', keywords: 'white heart' },
      { char: '💔', keywords: 'broken heart sad' },
      { char: '💯', keywords: 'hundred perfect 100' },
      { char: '🔥', keywords: 'fire hot lit amazing' },
      { char: '✨', keywords: 'sparkles shine magic' },
      { char: '💋', keywords: 'kiss lips' },
      { char: '👑', keywords: 'crown king queen vip' },
      { char: '👀', keywords: 'eyes look see' },
    ],
  },
  {
    id: 'animals',
    label: 'Animals & Nature',
    icon: '🌿',
    emojis: [
      { char: '🐶', keywords: 'dog puppy pet' },
      { char: '🐱', keywords: 'cat kitty pet' },
      { char: '🦁', keywords: 'lion kenya safari' },
      { char: '🐘', keywords: 'elephant safari' },
      { char: '🦒', keywords: 'giraffe' },
      { char: '🦓', keywords: 'zebra' },
      { char: '🦋', keywords: 'butterfly' },
      { char: '🐝', keywords: 'bee honey' },
      { char: '🐢', keywords: 'turtle slow' },
      { char: '🐬', keywords: 'dolphin ocean' },
      { char: '🌹', keywords: 'rose flower love' },
      { char: '🌸', keywords: 'flower blossom' },
      { char: '🌻', keywords: 'sunflower' },
      { char: '🌿', keywords: 'herb plant green' },
      { char: '🌴', keywords: 'palm beach tropical' },
      { char: '🌳', keywords: 'tree nature' },
      { char: '☀️', keywords: 'sun sunny bright' },
      { char: '🌙', keywords: 'moon night' },
      { char: '⭐', keywords: 'star favorite' },
      { char: '🌟', keywords: 'glowing star' },
      { char: '⚡', keywords: 'lightning fast energy' },
      { char: '🌈', keywords: 'rainbow' },
      { char: '🌧️', keywords: 'rain weather' },
      { char: '🌊', keywords: 'wave ocean sea' },
    ],
  },
  {
    id: 'food',
    label: 'Food & Drink',
    icon: '☕',
    emojis: [
      { char: '☕', keywords: 'coffee tea morning' },
      { char: '🍵', keywords: 'tea green cup' },
      { char: '🥤', keywords: 'drink soda juice' },
      { char: '🥂', keywords: 'cheers champagne celebrate' },
      { char: '🍷', keywords: 'wine' },
      { char: '🍕', keywords: 'pizza food' },
      { char: '🍔', keywords: 'burger food' },
      { char: '🍟', keywords: 'fries' },
      { char: '🍗', keywords: 'chicken' },
      { char: '🥗', keywords: 'salad healthy' },
      { char: '🍣', keywords: 'sushi' },
      { char: '🍝', keywords: 'pasta' },
      { char: '🍰', keywords: 'cake birthday sweet' },
      { char: '🎂', keywords: 'birthday cake' },
      { char: '🍫', keywords: 'chocolate sweet' },
      { char: '🍩', keywords: 'donut' },
      { char: '🍎', keywords: 'apple fruit' },
      { char: '🥭', keywords: 'mango fruit' },
      { char: '🥑', keywords: 'avocado' },
      { char: '🍉', keywords: 'watermelon' },
    ],
  },
  {
    id: 'activities',
    label: 'Activities',
    icon: '🎉',
    emojis: [
      { char: '🎉', keywords: 'party celebrate confetti' },
      { char: '🎊', keywords: 'confetti celebration' },
      { char: '🎈', keywords: 'balloon party' },
      { char: '🎁', keywords: 'gift present bonus' },
      { char: '🏆', keywords: 'trophy winner award' },
      { char: '🥇', keywords: 'gold medal first' },
      { char: '🎯', keywords: 'target goal bullseye' },
      { char: '⚽', keywords: 'soccer football' },
      { char: '🏀', keywords: 'basketball' },
      { char: '🎾', keywords: 'tennis' },
      { char: '🎵', keywords: 'music note' },
      { char: '🎶', keywords: 'music song' },
      { char: '🎬', keywords: 'video movie reel' },
      { char: '📸', keywords: 'camera photo flash' },
      { char: '🎮', keywords: 'game controller' },
      { char: '🚀', keywords: 'rocket launch growth fast' },
    ],
  },
  {
    id: 'travel',
    label: 'Travel & Places',
    icon: '🚗',
    emojis: [
      { char: '🏠', keywords: 'house home property real estate' },
      { char: '🏡', keywords: 'home garden villa' },
      { char: '🏢', keywords: 'office building commercial' },
      { char: '🏙️', keywords: 'city skyline apartments' },
      { char: '🏗️', keywords: 'construction offplan' },
      { char: '🔑', keywords: 'key handover move in' },
      { char: '🚗', keywords: 'car drive visit' },
      { char: '🚕', keywords: 'taxi uber' },
      { char: '✈️', keywords: 'airplane flight travel' },
      { char: '🏖️', keywords: 'beach coast mombasa diani' },
      { char: '🗺️', keywords: 'map directions location' },
      { char: '📍', keywords: 'pin location map address' },
      { char: '🌍', keywords: 'world globe africa' },
      { char: '🏨', keywords: 'hotel stay' },
      { char: '🏦', keywords: 'bank mortgage finance' },
      { char: '🛍️', keywords: 'shopping mall store' },
    ],
  },
  {
    id: 'objects',
    label: 'Objects',
    icon: '💡',
    emojis: [
      { char: '📱', keywords: 'phone mobile whatsapp' },
      { char: '💻', keywords: 'laptop computer work' },
      { char: '📞', keywords: 'call telephone' },
      { char: '📧', keywords: 'email mail' },
      { char: '📝', keywords: 'note memo write edit' },
      { char: '📄', keywords: 'document file pdf' },
      { char: '📎', keywords: 'paperclip attach' },
      { char: '📅', keywords: 'calendar schedule viewing date' },
      { char: '⏰', keywords: 'alarm time clock reminder' },
      { char: '💰', keywords: 'money cash price kes usd' },
      { char: '💳', keywords: 'card payment paystack' },
      { char: '📈', keywords: 'chart growth roi up' },
      { char: '📊', keywords: 'bar chart analytics poll' },
      { char: '💡', keywords: 'idea tip lightbulb' },
      { char: '🔒', keywords: 'lock secure privacy' },
      { char: '📌', keywords: 'pushpin important' },
      { char: '🎁', keywords: 'gift offer' },
      { char: '🔔', keywords: 'bell notification' },
      { char: '📣', keywords: 'megaphone announce marketing' },
      { char: '🧾', keywords: 'receipt invoice' },
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols',
    icon: '✅',
    emojis: [
      { char: '✅', keywords: 'check done yes approved verified' },
      { char: '☑️', keywords: 'checkbox check' },
      { char: '✔️', keywords: 'check mark' },
      { char: '❌', keywords: 'cross no cancel error' },
      { char: '⚠️', keywords: 'warning alert' },
      { char: 'ℹ️', keywords: 'info details' },
      { char: '❓', keywords: 'question help' },
      { char: '❗', keywords: 'exclamation urgent important' },
      { char: '➕', keywords: 'plus add' },
      { char: '➡️', keywords: 'arrow right next' },
      { char: '⬅️', keywords: 'arrow left back' },
      { char: '🔄', keywords: 'refresh sync repeat' },
      { char: '🟢', keywords: 'green circle live available' },
      { char: '🟡', keywords: 'yellow circle pending' },
      { char: '🔴', keywords: 'red circle sold urgent' },
      { char: '🔵', keywords: 'blue circle' },
      { char: '⭐', keywords: 'star rating' },
      { char: '💬', keywords: 'speech chat message' },
      { char: '🔗', keywords: 'link url' },
      { char: '🆕', keywords: 'new fresh' },
    ],
  },
  {
    id: 'flags',
    label: 'Flags',
    icon: '🇰🇪',
    emojis: [
      { char: '🇰🇪', keywords: 'kenya nairobi' },
      { char: '🇺🇬', keywords: 'uganda kampala' },
      { char: '🇹🇿', keywords: 'tanzania' },
      { char: '🇷🇼', keywords: 'rwanda kigali' },
      { char: '🇳🇬', keywords: 'nigeria lagos' },
      { char: '🇿🇦', keywords: 'south africa' },
      { char: '🇬🇭', keywords: 'ghana' },
      { char: '🇪🇬', keywords: 'egypt' },
      { char: '🇦🇪', keywords: 'uae dubai' },
      { char: '🇬🇧', keywords: 'uk britain london' },
      { char: '🇺🇸', keywords: 'usa america' },
      { char: '🇨🇦', keywords: 'canada' },
      { char: '🇩🇪', keywords: 'germany' },
      { char: '🇫🇷', keywords: 'france' },
      { char: '🇮🇳', keywords: 'india' },
      { char: '🇨🇳', keywords: 'china' },
    ],
  },
]

const RECENT_STORAGE_KEY = 'cillah_inbox_recent_emojis_v1'

export function getRecentEmojis(): string[] {
  if (typeof window === 'undefined') return DEFAULT_RECENT_EMOJIS
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return DEFAULT_RECENT_EMOJIS
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x) => typeof x === 'string').slice(0, 16)
    }
  } catch {}
  return DEFAULT_RECENT_EMOJIS
}

export function recordRecentEmoji(emoji: string): string[] {
  const current = getRecentEmojis()
  const next = [emoji, ...current.filter((e) => e !== emoji)].slice(0, 16)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next))
    } catch {}
  }
  return next
}

export interface CuratedGifItem {
  id: string
  label: string
  keywords: string
  emoji: string
  gradient: string
  messageText: string
}

export const CURATED_WHATSAPP_GIFS: CuratedGifItem[] = [
  {
    id: 'thank-you',
    label: 'Thank You!',
    keywords: 'thanks thank you grateful',
    emoji: '🙏✨',
    gradient: 'from-emerald-600 to-teal-500',
    messageText: 'Thank you so much! 🙏✨',
  },
  {
    id: 'welcome',
    label: 'Welcome!',
    keywords: 'welcome hello hi greet',
    emoji: '👋😊',
    gradient: 'from-blue-600 to-cyan-500',
    messageText: 'Welcome! How can we help you today? 👋😊',
  },
  {
    id: 'awesome',
    label: 'Awesome!',
    keywords: 'awesome great nice fire',
    emoji: '🔥💯',
    gradient: 'from-amber-500 to-orange-600',
    messageText: 'Awesome! 🔥💯',
  },
  {
    id: 'celebrate',
    label: 'Congrats!',
    keywords: 'congrats celebrate party yay',
    emoji: '🎉🥂',
    gradient: 'from-fuchsia-600 to-pink-500',
    messageText: 'Congratulations! 🎉🥂',
  },
  {
    id: 'on-it',
    label: 'On It!',
    keywords: 'on it working sure ok',
    emoji: '🫡🚀',
    gradient: 'from-indigo-600 to-sky-500',
    messageText: 'On it right away! 🫡🚀',
  },
  {
    id: 'deal',
    label: 'Deal Done',
    keywords: 'deal agreed handshake done',
    emoji: '🤝✅',
    gradient: 'from-emerald-700 to-lime-500',
    messageText: 'Deal! All confirmed 🤝✅',
  },
]

export interface CuratedStickerItem {
  id: string
  label: string
  emoji: string
  bg: string
  keywords: string
}

export const CURATED_WHATSAPP_STICKERS: CuratedStickerItem[] = [
  { id: 'stk-hi', label: 'Hello!', emoji: '👋', bg: 'bg-emerald-500/20', keywords: 'hi hello hey' },
  { id: 'stk-thx', label: 'Thanks', emoji: '🙏', bg: 'bg-amber-500/20', keywords: 'thanks please' },
  { id: 'stk-ok', label: 'Got it', emoji: '👌', bg: 'bg-sky-500/20', keywords: 'ok got it noted' },
  { id: 'stk-fire', label: 'Fire', emoji: '🔥', bg: 'bg-orange-500/20', keywords: 'fire hot nice' },
  { id: 'stk-love', label: 'Love it', emoji: '❤️', bg: 'bg-rose-500/20', keywords: 'love heart' },
  { id: 'stk-laugh', label: 'Haha', emoji: '😂', bg: 'bg-yellow-500/20', keywords: 'laugh haha lol' },
  { id: 'stk-done', label: 'Confirmed', emoji: '✅', bg: 'bg-teal-500/20', keywords: 'done confirmed' },
  { id: 'stk-home', label: 'Viewing', emoji: '🏡', bg: 'bg-indigo-500/20', keywords: 'home house viewing' },
]

export interface WhatsAppQuickReply {
  id: string
  shortcut: string
  title: string
  text: string
}

export const DEFAULT_QUICK_REPLIES: WhatsAppQuickReply[] = [
  {
    id: 'qr-thanks',
    shortcut: '/thanks',
    title: 'Thank you & follow-up',
    text: 'Thank you for reaching out! 😊 We will get back to you shortly with all the details.',
  },
  {
    id: 'qr-pricing',
    shortcut: '/pricing',
    title: 'Share pricing',
    text: 'Here is our latest pricing breakdown — let us know which option fits you best and we will tailor a quote for you. 💰',
  },
  {
    id: 'qr-hours',
    shortcut: '/hours',
    title: 'Business hours',
    text: 'Our team is available Monday – Friday, 8:30 AM – 5:30 PM EAT (and Saturdays 9:00 AM – 1:00 PM). ⏰',
  },
  {
    id: 'qr-booking',
    shortcut: '/booking',
    title: 'Book a call / viewing',
    text: 'We would love to schedule a quick call or viewing for you! 📅 What day and time works best?',
  },
  {
    id: 'qr-location',
    shortcut: '/location',
    title: 'Office directions',
    text: 'We are based in Nairobi, Kenya 📍. Let us know if you would like a live map pin or virtual meeting link!',
  },
]
