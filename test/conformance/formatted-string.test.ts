import { describe, expect, it } from 'vitest'
import { ANY, NA, ATTRIBUTES, encode, parse, unbindFormattedString, validateString } from '../../src/index.js'
import { formatted } from './helpers.js'

// NISTIR 7695 §6.2, Figure 6-3. Leniency below is an application extension.
// https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7695.pdf
const parsers = { parse, unbindFormattedString }

describe.each(Object.entries(parsers))('%s: strict formatted-string syntax', (_name, read) => {
  it('keeps explicit lenient=false strict', () => {
    const options = { lenient: false, preserveCase: true }
    expect(() => read('cpe:2.3:a:vendor:product', options)).toThrow()
  })

  it.each(Array.from({ length: 11 }, (_, length) => length))('rejects %i fields', (length) => {
    const input = `cpe:2.3:${Array(length).fill('*').join(':')}`
    expect(() => read(input)).toThrow()
  })

  it.each([12, 13])('rejects %i fields, including empty extras', (length) => {
    expect(() => read(`cpe:2.3:${Array(length).fill('*').join(':')}`)).toThrow()
    expect(() => read(formatted() + ':'.repeat(length - 11))).toThrow()
  })

  it.each(ATTRIBUTES)('rejects an empty %s field', (attribute) => {
    expect(() => read(formatted({ [attribute]: '' }))).toThrow()
  })

  it.each(['a', 'o', 'h', 'A', '*', '-'])('accepts part %s', (part) => {
    const expected = part === '*' ? ANY : part === '-' ? NA : part.toLowerCase()
    expect(read(formatted({ part })).part).toBe(expected)
  })

  it.each(['x', 'application', '?', '\\a'])('rejects part %s', (part) => {
    expect(() => read(formatted({ part }))).toThrow()
  })

  it.each(['en', 'eng', 'en-US', 'es-419', '*', '-'])('accepts language %s', (language) => {
    expect(() => read(formatted({ language }))).not.toThrow()
  })

  it.each(['e', 'english', 'en_US', 'en-', 'en-1234', 'zh-Hant', String.raw`en\-US`])(
    'rejects language outside Figure 6-3: %s', (language) => {
      expect(() => read(formatted({ language }))).toThrow()
    },
  )

  it.each([
    'a b', 'a\tb', 'a\nb', 'a\0b', 'a\x7fb', 'café', 'a$b', 'a/b',
    'a*b', 'a?b', '**a', 'a**', '*?a', 'a?*', String.raw`a\q`,
    String.raw`a\.b`, String.raw`a\-b`, String.raw`a\_b`, 'a\\',
  ])('rejects invalid product %j', (product) => {
    expect(() => read(formatted({ product }))).toThrow()
  })

  it.each(['foo', 'foo-bar_1.0', '*foo', 'foo*', '?foo', 'foo??', '*foo??',
    String.raw`foo\:bar`, String.raw`foo\*bar`, String.raw`foo\?bar`, String.raw`foo\\bar`,
  ])('accepts valid product %j', (product) => {
    expect(encode(read(formatted({ product })))).toBe(formatted({ product }))
  })

  it('accepts case-insensitive ABNF literals while preserving attribute case', () => {
    const wfn = read(formatted({ vendor: 'Vendor', part: 'A' }).replace('cpe:', 'CPE:'))
    expect(wfn.part).toBe('a')
    expect(wfn.vendor).toBe('Vendor')
  })

  it.each([' ', '\n', '\t'])('rejects surrounding whitespace %j in strict mode', (space) => {
    expect(() => read(space + formatted())).toThrow()
    expect(() => read(formatted() + space)).toThrow()
  })
})

describe('formatted-string validator agrees with the binding grammar', () => {
  it.each(['a', 'A', '*', '-'])('accepts part %s and case-insensitive prefix', (part) => {
    expect(validateString(formatted({ part }).replace('cpe:', 'CPE:'))).toEqual([])
  })
  it.each(ATTRIBUTES)('rejects an empty %s', (attribute) => {
    expect(validateString(formatted({ [attribute]: '' })).length).toBeGreaterThan(0)
  })
  it.each(['a*b', 'a?b', '**a', 'a**', '*?a', 'a?*', String.raw`a\q`, 'café', 'a b']) (
    'rejects invalid product %j', (product) => {
      expect(validateString(formatted({ product })).length).toBeGreaterThan(0)
    },
  )
  it('rejects a final newline instead of accepting a partial regex match', () => {
    expect(validateString(formatted() + '\n').length).toBeGreaterThan(0)
  })
})

describe('explicit lenient parsing extension', () => {
  // Structural typing lets these tests run before ParseOptions gains lenient.
  const options = { lenient: true, preserveCase: true }
  it.each(Object.entries(parsers))('%s pads only missing trailing fields', (_name, read) => {
    const wfn = read('cpe:2.3:a:Vendor:product:1.0:-', options)
    expect(wfn.vendor).toBe('Vendor')
    expect(wfn.version).toBe(String.raw`1\.0`)
    expect(wfn.update).toBe(NA)
    for (const attribute of ATTRIBUTES.slice(5)) expect(wfn[attribute]).toBe(ANY)
    expect(encode(wfn)).toBe('cpe:2.3:a:Vendor:product:1.0:-:*:*:*:*:*:*')
  })
  it('can combine leniency with case normalization', () => {
    expect(parse('cpe:2.3:A:Vendor:Product', { ...options, preserveCase: false }).vendor).toBe('vendor')
  })
  it.each(['cpe:2.3:', 'cpe:2.3:a::product', 'cpe:2.3:x:vendor:product',
    'cpe:2.3:a:vendor:a*b', 'cpe:2.3:a:vendor:product\\', formatted() + ':extra',
  ])('still rejects malformed input %j', (input) => {
    expect(() => parse(input, options)).toThrow()
  })
  it('does not make a truncated input valid strict syntax', () => {
    expect(validateString('cpe:2.3:a:vendor:product').length).toBeGreaterThan(0)
  })
})
