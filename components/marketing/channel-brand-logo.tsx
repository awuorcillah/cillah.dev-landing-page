'use client'

/**
 * Renders an official-color brand SVG logo for a marketing or unified-inbox channel.
 */
export function MarketingChannelLogo({
  channel,
  className = 'w-5 h-5',
}: {
  channel: string
  className?: string
}) {
  const key = (channel || '').trim().toLowerCase()

  switch (key) {
    case 'whatsapp':
    case 'whatsapp_status':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="20" cy="20" r="20" fill="#25D366" />
          <path
            fill="#FFFFFF"
            d="M20 9.5c-5.7 0-10.3 4.6-10.3 10.3 0 1.9.5 3.7 1.4 5.2L9.6 30.5l5.7-1.5c1.5.8 3.1 1.2 4.7 1.2 5.7 0 10.3-4.6 10.3-10.3S25.7 9.5 20 9.5Zm0 18.8c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.4.9.9-3.3-.2-.3c-.8-1.3-1.3-2.9-1.3-4.5 0-4.7 3.8-8.5 8.5-8.5s8.5 3.8 8.5 8.5-3.7 8.6-8.4 8.6Zm4.7-6.4c-.3-.1-1.5-.8-1.8-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.1.2-.3.2-.6.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.6-1.5-1.8-.1-.3 0-.4.1-.5.1-.1.3-.3.4-.5.1-.1.2-.3.3-.4.1-.2 0-.3 0-.5-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.3s1 2.7 1.1 2.9c.1.2 2 3.1 4.8 4.3.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.5-.3Z"
          />
        </svg>
      )

    case 'instagram':
      return (
        <span
          className={`inline-flex items-center justify-center rounded-[25%] shrink-0 ${className}`}
          style={{
            background:
              'linear-gradient(45deg, #FCAF45 0%, #F77737 32%, #E1306C 64%, #833AB4 100%)',
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
            <rect
              x="9.5"
              y="9.5"
              width="21"
              height="21"
              rx="6"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.3"
            />
            <circle
              cx="20"
              cy="20"
              r="4.8"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.3"
            />
            <circle cx="26.1" cy="13.9" r="1.4" fill="#FFFFFF" />
          </svg>
        </span>
      )

    case 'facebook':
    case 'meta':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="20" cy="20" r="20" fill="#1877F2" />
          <path
            fill="#FFFFFF"
            d="M22.4 31.8V21.3h3.5l.6-4.1h-4.1v-2.6c0-1.2.3-2 2-2h2.2V9c-.4-.1-1.7-.2-3.2-.2-3.2 0-5.3 1.9-5.3 5.5v3h-3.6v4.1h3.6v10.4h4.3Z"
          />
        </svg>
      )

    case 'linkedin':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <rect width="40" height="40" rx="9" fill="#0A66C2" />
          <path
            fill="#FFFFFF"
            d="M12.5 16.5h3.8v12.2h-3.8V16.5Zm1.9-6.1c1.2 0 2.2 1 2.2 2.2s-1 2.2-2.2 2.2a2.2 2.2 0 1 1 0-4.4Zm4.7 6.1h3.6v1.7h.1c.5-1 1.7-2 3.6-2 3.8 0 4.5 2.5 4.5 5.8v6.7h-3.8v-5.9c0-1.4 0-3.2-2-3.2s-2.3 1.5-2.3 3.1v6h-3.7V16.5Z"
          />
        </svg>
      )

    case 'tiktok':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <rect
            width="40"
            height="40"
            rx="10"
            fill="#0F0F12"
            stroke="#FFFFFF"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <path
            fill="#25F4EE"
            d="M21.2 10.2h2.9c.3 2.4 1.8 4.2 4.3 4.6v2.9c-1.6 0-3.1-.5-4.3-1.4v6.7a5.8 5.8 0 1 1-5-5.7v3a2.9 2.9 0 1 0 2.1 2.8V10.2Z"
            transform="translate(-1.1 -0.9)"
          />
          <path
            fill="#FE2C55"
            d="M21.2 10.2h2.9c.3 2.4 1.8 4.2 4.3 4.6v2.9c-1.6 0-3.1-.5-4.3-1.4v6.7a5.8 5.8 0 1 1-5-5.7v3a2.9 2.9 0 1 0 2.1 2.8V10.2Z"
            transform="translate(1.1 0.9)"
          />
          <path
            fill="#FFFFFF"
            d="M21.2 10.2h2.9c.3 2.4 1.8 4.2 4.3 4.6v2.9c-1.6 0-3.1-.5-4.3-1.4v6.7a5.8 5.8 0 1 1-5-5.7v3a2.9 2.9 0 1 0 2.1 2.8V10.2Z"
          />
        </svg>
      )

    case 'youtube':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <rect width="40" height="40" rx="9" fill="#FF0000" />
          <polygon points="16.5,13.5 16.5,26.5 27.5,20" fill="#FFFFFF" />
        </svg>
      )

    case 'gmail':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <rect width="40" height="40" rx="9" fill="#FFFFFF" />
          <path fill="#4285F4" d="M8.5 29.5h4.8V18.8l-6.8-5.1v13.8a2 2 0 0 0 2 2Z" />
          <path fill="#34A853" d="M26.7 29.5h4.8a2 2 0 0 0 2-2V13.7l-6.8 5.1v10.7Z" />
          <path fill="#FBBC05" d="M26.7 10.5v8.3l6.8-5.1v-2.7a2.5 2.5 0 0 0-4-2l-2.8 1.5Z" />
          <path fill="#EA4335" d="M13.3 18.8v-8.3L20 15.5l6.7-5v8.3L20 23.8l-6.7-5Z" />
          <path fill="#C5221F" d="M6.5 11v2.7l6.8 5.1v-8.3l-2.8-1.5a2.5 2.5 0 0 0-4 2Z" />
        </svg>
      )

    case 'outlook':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <rect width="40" height="40" rx="9" fill="#0078D4" />
          <path fill="#28A8EA" d="M18 11h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H18V11Z" />
          <path fill="#1490DF" d="M18 19.5 33 13v14a2 2 0 0 1-2 2H18v-9.5Z" />
          <rect x="6" y="10" width="18" height="20" rx="3" fill="#0364B8" />
          <path
            fill="#FFFFFF"
            d="M15 14.5c-3 0-5 2.3-5 5.5s2 5.5 5 5.5 5-2.3 5-5.5-2-5.5-5-5.5Zm0 8.8c-1.6 0-2.6-1.3-2.6-3.3s1-3.3 2.6-3.3 2.6 1.3 2.6 3.3-1 3.3-2.6 3.3Z"
          />
        </svg>
      )

    case 'outreach':
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="20" cy="20" r="20" fill="#F59E0B" />
          <path
            fill="#FFFFFF"
            d="M27.6 12.4 10.8 18.9c-.9.4-.9 1.7.1 2l4.4 1.4 1.6 4.9c.3.9 1.5 1.1 2.1.3l2.4-3.1 4.4 3.2c.8.6 1.9.1 2.1-.9l2.4-12.9c.2-1.1-.8-2-1.7-1.4Zm-3.1 3.7-7.7 6.8-.6 2.5-.9-2.8 9.2-6.5Z"
          />
        </svg>
      )

    default:
      return (
        <svg viewBox="0 0 40 40" className={`${className} shrink-0`} aria-hidden="true">
          <circle cx="20" cy="20" r="18" fill="#C9A66B" />
        </svg>
      )
  }
}
