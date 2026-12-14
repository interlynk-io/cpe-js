import { describe, expect, it } from 'vitest'
import { ANY, NA, ATTRIBUTES, createWFN, encode, encodeURI, validate } from '../../src/index.js'
import values from '../fixtures/cpe23/wfn-values.json'
import { fixtureWFN, stringAttributes } from './helpers.js'

// NISTIR 7695 §5.3 and Figure 5-1; WFN grammar differs from binding grammar.
describe('WFN attribute-value grammar', () => {
  it.each(values.valid)('accepts %j', (product) => {
    expect(validate(fixtureWFN({ product }))).toEqual([])
  })
  it.each(values.invalid)('rejects %j', (product) => {
    expect(validate(fixtureWFN({ product }))).toEqual(expect.arrayContaining([
      expect.objectContaining({ attribute: 'product' }),
    ]))
  })
  it.each(stringAttributes)('enforces the same grammar on %s', (attribute) => {
    expect(validate(fixtureWFN({ [attribute]: String.raw`a\ b` })))
      .toEqual(expect.arrayContaining([expect.objectContaining({ attribute })]))
  })
  it.each(ATTRIBUTES)('distinguishes ANY and NA from strings in %s', (attribute) => {
    for (const value of [ANY, NA] as const) {
      const wfn = createWFN()
      wfn[attribute] = value
      expect(validate(wfn)).toEqual([])
    }
  })
  it.each(['a', 'o', 'h'])('accepts WFN part %s', (part) => {
    expect(validate(fixtureWFN({ part }))).toEqual([])
  })
  it.each(['', 'x', 'application'])('rejects WFN part %j', (part) => {
    expect(validate(fixtureWFN({ part }))).toEqual(expect.arrayContaining([
      expect.objectContaining({ attribute: 'part' }),
    ]))
  })
  it.each(['en', String.raw`en\-US`, String.raw`es\-419`, String.raw`zh\-Hant`,
    String.raw`de\-CH\-1996`, String.raw`en\-US\-x\-test`,
    String.raw`x\-private`, String.raw`i\-klingon`, String.raw`sgn\-BE\-FR`,
    String.raw`zh\-cmn\-Hans\-CN`, String.raw`en\-US\-u\-ca\-gregory`,
  ])('accepts RFC 5646 language %s in the WFN (§5.3.3.10)', (language) => {
    // Figure 6-3 restricts formatted-string languages more narrowly.
    expect(validate(fixtureWFN({ language }))).toEqual([])
  })
  it.each(['e', 'en_US', String.raw`en\-`, String.raw`en\-12`, String.raw`e\n`])(
    'rejects malformed WFN language %j', (language) => {
      expect(validate(fixtureWFN({ language }))).toEqual(expect.arrayContaining([
        expect.objectContaining({ attribute: 'language' }),
      ]))
    },
  )
  it.each(['en-u', 'en-x', 'en-a-foo-a-bar', 'sl-rozaj-rozaj', 'x', 'en--US',
    'en-abcdefghi', 'en-US-GB',
  ])('rejects malformed or repeated subtags: %s', (tag) => {
    expect(validate(fixtureWFN({ language: tag.replace(/-/g, String.raw`\-`) })))
      .toEqual(expect.arrayContaining([expect.objectContaining({ attribute: 'language' })]))
  })
  it('reports every invalid attribute, not just the first', () => {
    const errors = validate(fixtureWFN({ part: 'x', vendor: '', product: 'a*b' }))
    expect(errors.map(({ attribute }) => attribute)).toEqual(['part', 'vendor', 'product'])
  })
})

describe('encoders reject invalid WFN input instead of corrupting it', () => {
  it('rejects WFNs not representable in Figure 6-3 while allowing their URI binding', () => {
    for (const values of [{ product: '?' }, { language: String.raw`zh\-Hant` }]) {
      const wfn = fixtureWFN(values)
      expect(validate(wfn)).toEqual([])
      expect(() => encode(wfn)).toThrow()
      expect(() => encodeURI(wfn)).not.toThrow()
    }
  })
  // Public API safety contract: a successful encoding must not silently drop
  // invalid characters or emit a malformed name. Valid WFNs remain unchanged.
  it.each(Object.entries({ encode, encodeURI }))('%s rejects invalid WFNs', (_name, write) => {
    for (const product of ['', '*', 'foo bar', 'foo*bar', 'foo\\', 'café']) {
      expect(() => write(fixtureWFN({ part: 'a', product })), product).toThrow()
    }
    expect(() => write(fixtureWFN({ part: 'x' }))).toThrow()
  })
})
