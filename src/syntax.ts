/** Shared lexical checks for NISTIR 7695 Figures 5-1 and 6-3. */
import { ATTRIBUTES } from './types.js'

export function isValueString(s: string, binding: 'wfn' | 'formatted'): boolean {
  if (!s) return false
  if (binding === 'formatted' && (s === '*' || s === '-')) return true
  if (binding === 'wfn' && (s === '*' || s === '\\-')) return false

  let i = 0
  if (s[i] === '*') i++
  else while (s[i] === '?') i++
  // A sequence of question marks is a valid WFN string, but Figure 6-3
  // requires a body in a non-logical formatted-string component.
  if (i === s.length) return binding === 'wfn' && s[0] === '?'

  const bodyStart = i
  while (i < s.length && s[i] !== '*' && s[i] !== '?') {
    const c = s[i++]
    if (/[A-Za-z0-9_]/.test(c)) continue
    if (binding === 'formatted' && (c === '.' || c === '-')) continue
    if (c !== '\\' || i === s.length) return false
    const quoted = s[i++]
    const code = quoted.charCodeAt(0)
    if (code < 33 || code > 126 || /[A-Za-z0-9_]/.test(quoted)) return false
    if (binding === 'formatted' && (quoted === '.' || quoted === '-')) return false
  }
  if (i === bodyStart) return false
  if (s[i] === '*') i++
  else while (s[i] === '?') i++
  return i === s.length
}

export function isFormattedLanguage(s: string): boolean {
  return /^[A-Za-z]{2,3}(?:-(?:[A-Za-z]{2}|[0-9]{3}))?$/.test(s) && !/\s/.test(s)
}

/** Validate and split once, respecting backslash parity at delimiters. */
export function formattedComponents(s: string, lenient = false): string[] {
  if (!/^cpe:2\.3:/i.test(s) || /[^\x21-\x7e]/.test(s)) {
    throw new Error('Invalid CPE 2.3 formatted string')
  }
  const fields: string[] = []
  let start = 8
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') i++
    else if (s[i] === ':') {
      fields.push(s.slice(start, i))
      start = i + 1
    }
  }
  fields.push(s.slice(start))
  if (fields.length > 11 || (!lenient && fields.length !== 11)) {
    throw new Error(`Invalid formatted string: expected ${lenient ? '1-11' : '11'} attributes, got ${fields.length}`)
  }
  for (let i = 0; i < fields.length; i++) {
    const value = fields[i]
    const valid = i === 0 ? /^[aho*\-]$/i.test(value)
      : i === 6 ? value === '*' || value === '-' || isFormattedLanguage(value)
        : isValueString(value, 'formatted')
    if (!valid) throw new Error(`Invalid formatted string attribute: ${ATTRIBUTES[i]}`)
  }
  while (fields.length < 11) fields.push('*')
  return fields
}
