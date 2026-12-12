/** Design tokens. One place so the screens stay consistent. */

export const C = {
  bg: '#07080B',
  surface: '#101218',
  surfaceAlt: '#151A23',
  border: '#20242F',
  borderStrong: '#2C323F',
  text: '#F2F5FA',
  muted: '#8C96A8',
  faint: '#596274',
  real: '#5EEAD4',
  realDim: '#1D3B39',
  paper: '#7A8296',
  danger: '#FF6B6B',
  dangerDim: '#3A1D22',
  warn: '#F5B759',
  warnDim: '#3A2E17',
  violet: '#A78BFA',
} as const

export const S = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

export const R = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const

export const tabular = { fontVariant: ['tabular-nums'] as const }

export function severityColor(severity: 'low' | 'medium' | 'high') {
  if (severity === 'high') return { fg: C.danger, bg: C.dangerDim }
  if (severity === 'medium') return { fg: C.warn, bg: C.warnDim }
  return { fg: C.real, bg: C.realDim }
}
