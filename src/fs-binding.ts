/**
 * Formatted String Binding per NISTIR 7695 Section 6.2.
 * Handles cpe:2.3:part:vendor:product:version:update:edition:language:sw_edition:target_sw:target_hw:other
 */

import { ANY, NA, type AttributeValue, type WFN } from './types.js'
import { createWFN } from './wfn.js'
import { formattedComponents } from './syntax.js'
import { assertValidWFN } from './validate.js'

// Attribute order in formatted string binding
const FS_ATTR_ORDER = [
  'part',
  'vendor',
  'product',
  'version',
  'update',
  'edition',
  'language',
  'swEdition',
  'targetSw',
  'targetHw',
  'other',
] as const

/**
 * Bind a WFN to a CPE 2.3 formatted string.
 * Per NISTIR 7695 Section 6.2.2.
 */
export function bindToFormattedString(wfn: WFN): string {
  assertValidWFN(wfn)
  let fs = 'cpe:2.3:'
  for (let i = 0; i < FS_ATTR_ORDER.length; i++) {
    const attr = FS_ATTR_ORDER[i]
    fs += bindValueForFS(wfn[attr])
    if (i < FS_ATTR_ORDER.length - 1) fs += ':'
  }
  // Some valid WFNs (e.g. extended language tags) cannot use Figure 6-3.
  formattedComponents(fs)
  return fs
}

/**
 * Convert a WFN attribute value to its formatted string representation.
 */
function bindValueForFS(v: AttributeValue): string {
  if (v === ANY) return '*'
  if (v === NA) return '-'
  return processQuotedChars(v)
}

/**
 * Inspect each character in WFN string s. In the FS binding:
 * - Period, hyphen, underscore pass through unescaped
 * - All other quoted non-alphanumerics retain their escaping
 * - Unquoted characters pass through as-is
 */
function processQuotedChars(s: string): string {
  let result = ''
  let idx = 0
  while (idx < s.length) {
    const c = s[idx]
    if (c !== '\\') {
      // unquoted character passes through
      result += c
      idx++
    } else {
      // escaped character
      if (idx + 1 >= s.length) {
        throw new Error('Invalid WFN value: trailing backslash')
      }
      const nextchr = s[idx + 1]
      if (nextchr === '.' || nextchr === '-' || nextchr === '_') {
        // period, hyphen and underscore pass through unharmed
        result += nextchr
        idx += 2
      } else {
        // all others retain escaping
        result += '\\' + nextchr
        idx += 2
      }
    }
  }
  return result
}

/**
 * Options for unbinding a CPE.
 *
 * preserveCase (default: true) — keep the case of attribute values as they
 * appear in the input. When false, all values are lowercased (legacy
 * behavior). The `part` attribute is always normalized to lowercase
 * regardless of this flag, since the spec defines it as the enum
 * 'a' | 'o' | 'h'. Matching remains case-insensitive either way: see
 * compareAttribute in match.ts.
 */
export interface UnbindOptions {
  preserveCase?: boolean
  /** Allow missing trailing formatted-string fields; supplied fields remain strict. */
  lenient?: boolean
}

/**
 * Unbind a CPE 2.3 formatted string to a WFN.
 * Per NISTIR 7695 Section 6.2.3.
 */
export function unbindFormattedString(fs: string, opts: UnbindOptions = {}): WFN {
  const preserveCase = opts.preserveCase !== false
  const components = formattedComponents(fs, opts.lenient === true)
  if (!preserveCase) {
    for (let i = 0; i < components.length; i++) components[i] = components[i].toLowerCase()
  }

  const wfn = createWFN()
  const attrs = FS_ATTR_ORDER
  for (let i = 0; i < 11; i++) {
    let value = unbindValueForFS(components[i])
    if (attrs[i] === 'part' && typeof value === 'string') {
      value = value.toLowerCase()
    }
    ;(wfn as unknown as Record<string, AttributeValue>)[attrs[i]] = value
  }
  return wfn
}

/**
 * Convert a formatted string component value to a WFN attribute value.
 */
function unbindValueForFS(s: string): AttributeValue {
  if (s === '*') return ANY
  if (s === '-') return NA

  // Convert to WFN internal form: add quoting as needed
  return addQuoting(s)
}

/**
 * Add quoting to convert a formatted string value to WFN internal form.
 * In the FS binding, unescaped non-alphanumeric characters (except
 * wildcards * and ?) need to be quoted with backslash in the WFN.
 * Characters that are already escaped stay escaped.
 */
function addQuoting(s: string): string {
  let result = ''
  let idx = 0
  while (idx < s.length) {
    const c = s[idx]
    if (c === '\\') {
      // already escaped - keep it
      if (idx + 1 >= s.length) {
        throw new Error('Invalid WFN value: trailing backslash')
      }
      result += c + s[idx + 1]
      idx += 2
    } else if (c === '*' || c === '?') {
      // unquoted special characters stay unquoted in WFN
      result += c
      idx++
    } else if (/^[A-Za-z0-9_]$/.test(c)) {
      // alphanumerics and underscore pass through
      result += c
      idx++
    } else {
      // non-alphanumeric characters need quoting in WFN
      result += '\\' + c
      idx++
    }
  }
  return result
}
