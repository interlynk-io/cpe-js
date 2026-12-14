import { describe, expect, it } from 'vitest'
import { ANY, encode, encodeURI, isEqual, parse, unbindFormattedString, validateString } from '../../src/index.js'
import { fixtureWFN, formatted, stringAttributes } from './helpers.js'

// Ported/adapted from lynk_cpe/test/escaped_attributes_test.rb.
// NISTIR 7695 §6.2.3: split on unescaped delimiters. Unlike Ruby's permissive
// cases, do not put arbitrary strings in restricted part/language fields.
const slash = String.fromCharCode(92)

describe('escaped delimiters preserve attributes', () => {
  it.each([
    ['yaml', 'syck'], ['harfbuzz', 'shaper'], ['xml', 'sig'],
  ])('keeps NVD module %s::%s in one product field', (namespace, name) => {
    const product = `${namespace}${slash}:${slash}:${name}`
    const input = formatted({ product, targetSw: 'perl' })
    const expected = fixtureWFN({
      part: 'a', vendor: 'vendor', product, version: String.raw`1\.0`,
      language: String.raw`en\-US`, targetSw: 'perl',
    })
    expect(parse(input)).toEqual(expected)
    expect(encode(expected)).toBe(input)
    expect(validateString(input)).toEqual([])
  })

  it.each(stringAttributes)('preserves an escaped colon in %s', (attribute) => {
    const value = String.raw`value\:suffix`
    const input = formatted({ [attribute]: value })
    const expected = fixtureWFN({
      part: 'a', vendor: 'vendor', product: 'product', version: String.raw`1\.0`,
      language: String.raw`en\-US`, [attribute]: value,
    })
    expect(parse(input)).toEqual(expected)
    expect(unbindFormattedString(input)).toEqual(expected)
    expect(encode(expected)).toBe(input)
    expect(parse(encodeURI(expected))).toEqual(expected)
  })

  it('preserves simultaneous escaped colons in vendor and product', () => {
    const input = formatted({ vendor: String.raw`xml\:\:sig_project`, product: String.raw`xml\:\:sig` })
    const wfn = parse(input)
    expect(wfn.vendor).toBe(String.raw`xml\:\:sig_project`)
    expect(wfn.product).toBe(String.raw`xml\:\:sig`)
    expect(encode(wfn)).toBe(input)
  })

  it.each([2, 4, 6])('%i backslashes leave the next colon as a delimiter', (count) => {
    const product = 'name' + slash.repeat(count)
    const input = formatted({ product, targetSw: 'perl' })
    const wfn = parse(input)
    expect(wfn.product).toBe(product)
    expect(wfn.version).toBe(String.raw`1\.0`)
    expect(wfn.targetSw).toBe('perl')
    expect(encode(wfn)).toBe(input)
  })

  it.each([1, 3, 5])('%i backslashes quote the next colon', (count) => {
    const product = `name${slash.repeat(count)}:suffix`
    const input = formatted({ product })
    const wfn = parse(input)
    expect(wfn.product).toBe(product)
    expect(wfn.version).toBe(String.raw`1\.0`)
    expect(encode(wfn)).toBe(input)
  })

  it.each([2, 4])('round-trips %i trailing backslashes in the last field', (count) => {
    const other = 'path' + slash.repeat(count)
    const input = formatted({ other })
    expect(parse(input).other).toBe(other)
    expect(encode(parse(input))).toBe(input)
  })

  it.each([1, 3, 5])('rejects %i dangling trailing backslashes', (count) => {
    expect(() => parse(formatted({ other: 'path' + slash.repeat(count) }))).toThrow()
  })

  it('requires explicit leniency for a truncated escaped name', () => {
    const input = String.raw`cpe:2.3:a:vendor:name\:suffix:1.0`
    expect(() => parse(input)).toThrow()
    const options = { lenient: true, preserveCase: true }
    const wfn = parse(input, options)
    expect(wfn.product).toBe(String.raw`name\:suffix`)
    expect(wfn.version).toBe(String.raw`1\.0`)
    expect(wfn.update).toBe(ANY)
  })

  it('rejects an unescaped extra delimiter', () => {
    expect(() => parse(formatted({ product: 'name:suffix' }))).toThrow()
  })

  it('matches the complete escaped product', () => {
    const first = parse(formatted({ product: String.raw`name\:one` }))
    const second = parse(formatted({ product: String.raw`name\:two` }))
    expect(isEqual(first, parse(encode(first)))).toBe(true)
    expect(isEqual(first, second)).toBe(false)
  })

  it.each([String.raw`\*`, String.raw`\?`])('preserves literal %s rather than interpreting it', (product) => {
    const input = formatted({ product })
    expect(parse(input).product).toBe(product)
    expect(encode(parse(input))).toBe(input)
    expect(isEqual(parse(input), parse(formatted({ product: 'different' })))).toBe(false)
  })
})
