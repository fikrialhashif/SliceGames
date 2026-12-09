/** Player skills, switched with the number keys. */
export type SkillId = 'slice' | 'gun' | 'hole' | 'lift' | 'push' | 'grieta'

export const SKILLS: { id: SkillId; key: string; label: string }[] = [
  { id: 'slice', key: '1', label: 'Corte Arcano' },
  { id: 'gun', key: '2', label: 'Bala Ígnea' },
  { id: 'hole', key: '3', label: 'Vacío Eterno' },
  { id: 'lift', key: '4', label: 'Alzar Lumen' },
  { id: 'push', key: '5', label: 'Golpe Ventis' },
  { id: 'grieta', key: '6', label: 'Grieta Abisal' },
]

/** Skill bound to a keyboard code (Digit1 / Numpad1 …), or null. */
export function skillForKey(code: string): SkillId | null {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(code)
  return SKILLS.find((s) => s.key === m?.[1])?.id ?? null
}
