/** Player skills, switched with the number keys. */
export type SkillId = 'slice' | 'gun' | 'hole' | 'lift' | 'push'

export const SKILLS: { id: SkillId; key: string; label: string }[] = [
  { id: 'slice', key: '1', label: 'Tebas' },
  { id: 'gun', key: '2', label: 'Tembak' },
  { id: 'hole', key: '3', label: 'Blackhole' },
  { id: 'lift', key: '4', label: 'Angkat' },
  { id: 'push', key: '5', label: 'Hentak' },
]

/** Skill bound to a keyboard code (Digit1 / Numpad1 …), or null. */
export function skillForKey(code: string): SkillId | null {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(code)
  return SKILLS.find((s) => s.key === m?.[1])?.id ?? null
}
