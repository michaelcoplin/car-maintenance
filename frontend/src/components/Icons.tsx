import type { ReactNode } from 'react'

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

export const CarLogo = () => (
  <Icon>
    <path d="M3 15l1.7-4.6A2 2 0 0 1 6.6 9h10.8a2 2 0 0 1 1.9 1.4L21 15v4h-2.5v-1.5h-13V19H3z" />
    <circle cx="7.5" cy="14" r="1" />
    <circle cx="16.5" cy="14" r="1" />
  </Icon>
)

export const IconSettings = () => (
  <Icon>
    <circle cx="12" cy="8" r="3.2" />
    <path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6" />
  </Icon>
)

export const IconSignOut = () => (
  <Icon>
    <path d="M10 4H5v16h5" />
    <path d="M15 8l4 4-4 4M19 12H9" />
  </Icon>
)

export const IconBack = () => (
  <Icon>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
)

export const IconChevron = () => (
  <Icon>
    <path d="M9 5l7 7-7 7" />
  </Icon>
)

export const IconPaperclip = () => (
  <Icon>
    <path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.6 17a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4" />
  </Icon>
)
