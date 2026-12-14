import { describe, expect, it } from 'vitest'
import { ANY, NA, ATTRIBUTES, createWFN, encode, encodeURI, parse, unbindURI } from '../../src/index.js'
import bindings from '../fixtures/cpe23/bindings.json'
import { fixtureWFN } from './helpers.js'

// NISTIR 7695 §6.1, Figures 6-1/6-2, binding/unbinding examples.
describe('URI and formatted-string bindings of the same WFN', () => {
  it.each(bindings)('$id: decodes both bindings to the expected attributes', (fixture) => {
    const expected = fixtureWFN(fixture.wfn)
    expect(parse(fixture.uri)).toEqual(expected)
    expect(unbindURI(fixture.uri)).toEqual(expected)
    expect(parse(fixture.formatted)).toEqual(expected)
  })
  it.each(bindings)('$id: encodes both bindings from an independent WFN', (fixture) => {
    const wfn = fixtureWFN(fixture.wfn)
    expect(encodeURI(wfn)).toBe(fixture.uri)
    expect(encode(wfn)).toBe(fixture.formatted)
  })
  it.each(bindings)('$id: conversions preserve all eleven attributes', (fixture) => {
    expect(parse(encode(parse(fixture.uri)))).toEqual(fixtureWFN(fixture.wfn))
    expect(parse(encodeURI(parse(fixture.formatted)))).toEqual(fixtureWFN(fixture.wfn))
  })
})

describe.each(Object.entries({ parse, unbindURI }))('%s: URI syntax and logical values', (_name, read) => {
  it.each(['cpe:/', 'cpe:/::::::'])('reads %s as eleven ANY values', (input) => {
    const wfn = read(input)
    for (const attribute of ATTRIBUTES) expect(wfn[attribute]).toBe(ANY)
    expect(encodeURI(wfn)).toBe('cpe:/')
  })
  it('preserves empty interior fields and NA', () => {
    const wfn = read('cpe:/a::product::-::en')
    expect(wfn.vendor).toBe(ANY)
    expect(wfn.product).toBe('product')
    expect(wfn.version).toBe(ANY)
    expect(wfn.update).toBe(NA)
    expect(wfn.edition).toBe(ANY)
    expect(wfn.language).toBe('en')
    expect(encodeURI(wfn)).toBe('cpe:/a::product::-::en')
  })
  it('normalizes part and accepts case-insensitive prefix', () => {
    const wfn = read('CPE:/A:Vendor:Product')
    expect(wfn.part).toBe('a')
    expect(wfn.vendor).toBe('Vendor')
  })
  it.each(['cpe:/x:v:p', 'cpe:/a:v:p:1:u:e:en:extra', 'cpe:/a:v:p:1:u:e:en:',
    'cpe:/a:v:p:1:u:e:en_US', 'cpe:/a:v:p:1:u:e:e',
    'cpe:/a:v:a b', 'cpe:/a:v:a$b', 'cpe:/a:v:a/b', 'cpe:/a:v:a\\b',
    'cpe:/a:v:café', 'cpe:/a:v:a*b', 'cpe:/a:v:a?b',
    'cpe:/a:v:p%', 'cpe:/a:v:p%2', 'cpe:/a:v:p%gg', 'cpe:/a:v:p%07',
    'cpe:/a:v:ab%02cd', 'cpe:/a:v:ab%01cd', 'cpe:/a:v:%02%02ab',
    'cpe:/a:v:ab%02%02', 'cpe:/a:v:%02%01ab', 'cpe:/a:v:ab%01%02',
    'cpe:/a:v:p:::~one', 'cpe:/a:v:p:::~a~b~c~d', 'cpe:/a:v:p:::~a~b~c~d~e~f',
  ])('rejects malformed URI %j', (input) => {
    expect(() => read(input)).toThrow()
  })
  it.each([
    ['%02ab', '*ab'], ['ab%02', 'ab*'], ['%02ab%02', '*ab*'],
    ['%01ab', '?ab'], ['ab%01%01', 'ab??'], ['%01%01ab%02', '??ab*'],
    ['%02ab%01%01', '*ab??'],
  ])('decodes and re-encodes legal edge wildcards %s', (bound, value) => {
    const input = `cpe:/a:v:${bound}`
    expect(read(input).product).toBe(value)
    expect(encodeURI(read(input))).toBe(input)
  })
})

describe('URI quoting and packed-edition boundaries', () => {
  it.each([
    ['%21', '!'], ['%22', '"'], ['%23', '#'], ['%24', '$'], ['%25', '%'],
    ['%26', '&'], ['%27', "'"], ['%28', '('], ['%29', ')'], ['%2a', '*'],
    ['%2b', '+'], ['%2c', ','], ['%2f', '/'], ['%3a', ':'], ['%3b', ';'],
    ['%3c', '<'], ['%3d', '='], ['%3e', '>'], ['%3f', '?'], ['%40', '@'],
    ['%5b', '['], ['%5c', '\\'], ['%5d', ']'], ['%5e', '^'], ['%60', '`'],
    ['%7b', '{'], ['%7c', '|'], ['%7d', '}'], ['%7e', '~'],
  ])('round-trips %s as quoted %s, including uppercase hex', (pct, character) => {
    const expected = fixtureWFN({ part: 'a', vendor: 'v', product: `Pre\\${character}Post` })
    expect(parse(`cpe:/a:v:Pre${pct}Post`)).toEqual(expected)
    expect(parse(`cpe:/a:v:Pre${pct.toUpperCase()}Post`)).toEqual(expected)
    expect(encodeURI(expected)).toBe(`cpe:/a:v:Pre${pct}Post`)
  })
  it('accepts legacy unencoded tildes outside a packed edition', () => {
    expect(parse('cpe:/a:foo~bar:big%7emoney').vendor).toBe(String.raw`foo\~bar`)
    expect(parse('cpe:/a:foo~bar:big%7emoney').product).toBe(String.raw`big\~money`)
  })
  it('does not interpret an encoded leading tilde as a packing delimiter', () => {
    const wfn = parse('cpe:/a:v:p:::%7elegacy')
    expect(wfn.edition).toBe(String.raw`\~legacy`)
    expect(wfn.swEdition).toBe(ANY)
    expect(encodeURI(wfn)).toBe('cpe:/a:v:p:::%7elegacy')
  })
  it('keeps encoded tildes and colons inside packed values', () => {
    const input = 'cpe:/a:v:p:::~ed%7eition~pro%3aone~linux~x64~'
    const wfn = parse(input)
    expect(wfn.edition).toBe(String.raw`ed\~ition`)
    expect(wfn.swEdition).toBe(String.raw`pro\:one`)
    expect(wfn.targetSw).toBe('linux')
    expect(encodeURI(wfn)).toBe(input)
  })
  it('does not double-decode a percent-encoded percent sign', () => {
    const wfn = parse('cpe:/a:v:p%252a')
    expect(wfn.product).toBe(String.raw`p\%2a`)
    expect(encodeURI(wfn)).toBe('cpe:/a:v:p%252a')
  })
  it('encodes an empty WFN as a parseable URI', () => {
    expect(parse(encodeURI(createWFN()))).toEqual(createWFN())
  })
})
