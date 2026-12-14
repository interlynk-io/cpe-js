/**
 * CPE validation per NISTIR 7695 Section 5 and NISTIR 7697 dictionary criteria.
 */

import { ANY, NA, ATTRIBUTES, type Attribute, type ValidationError, type WFN } from './types.js'
import { isLogical, isString, containsWildcards } from './utils.js'
import { formattedComponents, isValueString } from './syntax.js'
import { isLanguageTag } from './language.js'

/**
 * Validate a WFN is well-formed per NISTIR 7695 Section 5.
 * Returns empty array if valid.
 */
export function validate(wfn: WFN): ValidationError[] {
  const errors: ValidationError[] = []

  for (const attr of ATTRIBUTES) {
    const v = wfn[attr]
    if (isLogical(v)) continue

    if (typeof v !== 'string') {
      errors.push({ attribute: attr, value: String(v), message: 'Expected a string or logical value' })
      continue
    }

    // Part must be "a", "o", or "h"
    if (attr === 'part') {
      if (v !== 'a' && v !== 'o' && v !== 'h') {
        errors.push({
          attribute: attr,
          value: v,
          message: 'Part must be "a" (application), "o" (operating system), or "h" (hardware)',
        })
      }
      continue
    }

    // Language has special validation (unescape WFN backslash-quoting first)
    if (attr === 'language') {
      const unescaped = v.replace(/\\(.)/g, '$1')
      if (!isValueString(v, 'wfn') || !isLanguageTag(unescaped)) {
        errors.push({
          attribute: attr,
          value: v,
          message: 'Language must have valid WFN quoting and RFC 5646 syntax',
        })
      }
      continue
    }

    // All other string attributes must match the avstring ABNF
    if (!isValueString(v, 'wfn')) {
      errors.push({
        attribute: attr,
        value: v,
        message: 'Invalid attribute-value string',
      })
    }
  }

  return errors
}

/** Binding entry points must reject malformed WFN values before encoding. */
export function assertValidWFN(wfn: WFN): void {
  const error = validate(wfn)[0]
  if (!error) return
  let trailing = 0
  for (let i = error.value.length - 1; i >= 0 && error.value[i] === '\\'; i--) trailing++
  const reason = trailing % 2 ? 'trailing backslash' : error.message
  throw new Error(`Invalid WFN ${error.attribute}: ${reason}`)
}

/**
 * Validate a WFN against CPE Dictionary acceptance criteria (NISTIR 7697).
 * Stricter than validate(): part, vendor, product must not be ANY or NA.
 */
export function validateAsDict(wfn: WFN): ValidationError[] {
  const errors = validate(wfn)

  const requiredAttrs: Attribute[] = ['part', 'vendor', 'product']
  for (const attr of requiredAttrs) {
    const v = wfn[attr]
    if (v === ANY) {
      errors.push({
        attribute: attr,
        value: '*',
        message: `${attr} must not be ANY for dictionary entries`,
      })
    }
    if (v === NA) {
      errors.push({
        attribute: attr,
        value: '-',
        message: `${attr} must not be NA for dictionary entries`,
      })
    }
  }

  // Dictionary entries should not contain wildcards
  for (const attr of ATTRIBUTES) {
    const v = wfn[attr]
    if (isString(v) && containsWildcards(v)) {
      errors.push({
        attribute: attr,
        value: v,
        message: `${attr} must not contain wildcards for dictionary entries`,
      })
    }
  }

  return errors
}

/** Validate the formatted-string grammar without creating a WFN. */
export function validateString(s: string): ValidationError[] {
  try {
    formattedComponents(s)
    return []
  } catch {
    return [{ attribute: 'format', value: s, message: 'Invalid CPE 2.3 formatted string' }]
  }
}
