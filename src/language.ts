// RFC 5646 §2.1 syntax and duplicate-subtag checks. This does not consult
// the IANA registry to verify that each syntactically valid subtag is registered.
const GRANDFATHERED = new Set([
  'en-gb-oed', 'i-ami', 'i-bnn', 'i-default', 'i-enochian', 'i-hak', 'i-klingon',
  'i-lux', 'i-mingo', 'i-navajo', 'i-pwn', 'i-tao', 'i-tay', 'i-tsu',
  'sgn-be-fr', 'sgn-be-nl', 'sgn-ch-de',
])

export function isLanguageTag(value: string): boolean {
  if (!value || /[^A-Za-z0-9-]/.test(value)) return false
  const tag = value.toLowerCase()
  if (GRANDFATHERED.has(tag)) return true
  const parts = tag.split('-')
  if (parts.some((part) => part.length < 1 || part.length > 8)) return false
  if (parts[0] === 'x') return parts.length > 1
  if (!/^[a-z]{2,8}$/.test(parts[0])) return false

  let i = 1
  if (parts[0].length <= 3) {
    for (let count = 0; count < 3 && /^[a-z]{3}$/.test(parts[i] ?? ''); count++) i++
  }
  if (/^[a-z]{4}$/.test(parts[i] ?? '')) i++
  if (/^(?:[a-z]{2}|[0-9]{3})$/.test(parts[i] ?? '')) i++
  const variants = new Set<string>()
  while (/^(?:[a-z0-9]{5,8}|[0-9][a-z0-9]{3})$/.test(parts[i] ?? '')) {
    if (variants.has(parts[i])) return false
    variants.add(parts[i++])
  }
  const extensions = new Set<string>()
  while (/^[a-wy-z0-9]$/.test(parts[i] ?? '')) {
    if (extensions.has(parts[i])) return false
    extensions.add(parts[i++])
    const start = i
    while (/^[a-z0-9]{2,8}$/.test(parts[i] ?? '')) i++
    if (start === i) return false
  }
  if (parts[i] === 'x') return i + 1 < parts.length
  return i === parts.length
}
