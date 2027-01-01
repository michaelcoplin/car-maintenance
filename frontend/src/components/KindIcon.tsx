import { ICON_IDS } from '../lib/icons'

// A small picture for each maintenance type, in a colored tile:
//   oil change        oil can with a drop
//   tire rotation     two arrows circling a wheel
//   tire tread        a tire with tread marks around it
//   transmission      a gear with a fluid drop
//   rear differential an axle with the differential housing between two wheels
//   engine air filter a pleated filter panel
//   cabin air filter  a pleated panel under wind lines
//   battery           a battery with + and - marks
//   wiper blades      a wiper sweeping a windshield arc
//   brakes            a rotor disc with a caliper
//   repair            a wrench
//   custom types      a clipboard
//   extras you can pick: tire, spark plug, lightning bolt, thermometer, light bulb, car
// Decorative only: the type name is always written next to it.
const DROP = 'M0 -6 C0 -6 -5 0 -5 3.500 a5 5 0 0 0 10 0 C5 0 0 -6 0 -6 Z'

function Art({ kind }: { kind: string }) {
  switch (kind) {
    case 'tire':
      return (
        <>
          <circle cx="16" cy="16" r="13" strokeWidth="3" fill="currentColor" fillOpacity="0.25" />
          <circle cx="16" cy="16" r="7" fill="#fff" fillOpacity="0.75" />
          <circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" />
          <path d="M16 9 V12 M16 20 V23 M9 16 H12 M20 16 H23" strokeWidth="1.800" />
        </>
      )
    case 'spark_plug':
      return (
        <>
          <path d="M16 2 V5.500" strokeWidth="2.500" />
          <rect x="12.500" y="5.500" width="7" height="8.500" rx="1.500" fill="currentColor" fillOpacity="0.2" />
          <rect x="10.500" y="14" width="11" height="5" rx="1" fill="currentColor" fillOpacity="0.35" />
          <path d="M13 19 H19 V26 H13 Z M13 21.500 H19 M13 24 H19" />
          <path d="M16 26 V28.500 M13 26.500 V30 H16" />
        </>
      )
    case 'bolt':
      return <path d="M18.500 3 L7 18 H15 L13 29 L25 13 H17 Z" fill="currentColor" fillOpacity="0.25" />
    case 'thermometer':
      return (
        <>
          <path d="M12.500 19 V6 a3.500 3.500 0 0 1 7 0 V19 a6 6 0 1 1 -7 0 Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M16 12 V22" />
          <circle cx="16" cy="23" r="2.300" fill="currentColor" stroke="none" />
          <path d="M22 8 H25 M22 12 H25" />
        </>
      )
    case 'bulb':
      return (
        <>
          <path d="M16 3 a8 8 0 0 0 -4.500 14.600 V21 H20.500 V17.600 A8 8 0 0 0 16 3 Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 24.500 H20 M13.500 28 H18.500" />
        </>
      )
    case 'car':
      return (
        <>
          <path d="M3 21 l2.200 -6.500 a3 3 0 0 1 2.800 -2 H24 a3 3 0 0 1 2.800 2 L29 21 V25 H3 Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M8.500 15 H23.500" />
          <circle cx="9" cy="25" r="3" fill="#fff" />
          <circle cx="23" cy="25" r="3" fill="#fff" />
        </>
      )
    case 'oil_change':
      return (
        <>
          <path d="M5 14 H19 V24 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M19 17 L27 12 V8 M5 17 H2.500" />
          <path transform="translate(27 19)" d={DROP} fill="currentColor" fillOpacity="0.3" />
        </>
      )
    case 'tire_rotation':
      return (
        <>
          <circle cx="16" cy="16" r="4" fill="currentColor" fillOpacity="0.25" />
          <path d="M6 16 A10 10 0 0 1 23 8.500 M26 16 A10 10 0 0 1 9 23.500" />
          <path d="M24 3 V9.500 H17.500 M8 29 V22.500 H14.500" />
        </>
      )
    case 'tire_tread':
      return (
        <>
          <circle cx="16" cy="16" r="12" fill="currentColor" fillOpacity="0.15" />
          <circle cx="16" cy="16" r="7.500" />
          <circle cx="16" cy="16" r="1.800" fill="currentColor" stroke="none" />
          <path d="M16 4 V8.500 M16 23.500 V28 M4 16 H8.500 M23.500 16 H28 M7.500 7.500 L10.700 10.700 M21.300 21.300 L24.500 24.500 M24.500 7.500 L21.300 10.700 M10.700 21.300 L7.500 24.500" />
        </>
      )
    case 'atf':
      return (
        <>
          <circle cx="13" cy="13" r="5" fill="currentColor" fillOpacity="0.2" />
          <circle cx="13" cy="13" r="1.500" />
          <path d="M13 4 V7 M13 19 V22 M4 13 H7 M19 13 H22 M6.600 6.600 L8.700 8.700 M17.300 17.300 L19.400 19.400 M19.400 6.600 L17.300 8.700 M8.700 17.300 L6.600 19.400" />
          <path transform="translate(25 24)" d={DROP} fill="currentColor" fillOpacity="0.3" />
        </>
      )
    case 'rear_diff':
      return (
        <>
          <path d="M9 16 H23" />
          <circle cx="16" cy="16" r="6" fill="currentColor" fillOpacity="0.2" />
          <circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" />
          <rect x="3" y="9" width="5" height="14" rx="2" />
          <rect x="24" y="9" width="5" height="14" rx="2" />
        </>
      )
    case 'air_filter':
      return (
        <>
          <rect x="4" y="7" width="24" height="18" rx="2.500" fill="currentColor" fillOpacity="0.15" />
          <path d="M10 11 V21 M14 11 V21 M18 11 V21 M22 11 V21" />
        </>
      )
    case 'cabin_air_filter':
      return (
        <>
          <path d="M4 5 H16 a2.500 2.500 0 1 0 -2.500 -2.500 M4 9.500 H21 a2.500 2.500 0 1 1 -2.500 2.500" />
          <rect x="4" y="16" width="24" height="12" rx="2.500" fill="currentColor" fillOpacity="0.15" />
          <path d="M10 19.500 V24.500 M14 19.500 V24.500 M18 19.500 V24.500 M22 19.500 V24.500" />
        </>
      )
    case 'battery':
      return (
        <>
          <rect x="3" y="10" width="26" height="17" rx="2.500" fill="currentColor" fillOpacity="0.15" />
          <path d="M7.500 10 V6.500 H11.500 V10 M20.500 10 V6.500 H24.500 V10" />
          <path d="M8 18.500 H14 M11 15.500 V21.500 M19 18.500 H25" />
        </>
      )
    case 'wipers':
      return (
        <>
          <path d="M3 26 L7 7 H25 L29 26 Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M6 26 L15 16" />
          <path d="M8 10 L22 21" strokeWidth="3.500" />
          <circle cx="6" cy="26" r="1.500" fill="currentColor" stroke="none" />
        </>
      )
    case 'brakes':
      return (
        <>
          <circle cx="16" cy="16" r="12" fill="currentColor" fillOpacity="0.15" />
          <circle cx="16" cy="16" r="3" />
          <circle cx="16" cy="9" r="1" fill="currentColor" /><circle cx="16" cy="23" r="1" fill="currentColor" />
          <circle cx="9" cy="16" r="1" fill="currentColor" /><circle cx="23" cy="16" r="1" fill="currentColor" />
          <path d="M22 5.500 A12 12 0 0 1 28.500 13" strokeWidth="5" />
        </>
      )
    case 'repair':
      return (
        <g transform="scale(1.3333)" strokeWidth="1.600">
          <path d="M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.770-3.770a6 6 0 0 1-7.940 7.940l-6.910 6.910a2.120 2.120 0 0 1-3-3l6.910-6.910a6 6 0 0 1 7.940-7.940l-3.760 3.760z" />
        </g>
      )
    case 'clipboard':
    default:
      return (
        <>
          <rect x="6" y="6" width="20" height="22" rx="2.500" fill="currentColor" fillOpacity="0.15" />
          <rect x="11.500" y="3" width="9" height="5" rx="1.500" fill="currentColor" fillOpacity="0.3" />
          <path d="M11 15 H21 M11 20 H21 M11 25 H16" />
        </>
      )
  }
}

export function KindIcon({ icon, size = 36 }: { icon: string; size?: number }) {
  const tone = ICON_IDS.has(icon) ? icon : 'clipboard'
  return (
    <span className={`kind-icon ${tone}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32" width={size * 0.78} height={size * 0.78} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <Art kind={tone} />
      </svg>
    </span>
  )
}
