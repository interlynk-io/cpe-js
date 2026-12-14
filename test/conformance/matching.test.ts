import { describe, expect, it } from 'vitest'
import {
  ATTRIBUTES, Relation, compare, compareWFNs, isDisjoint, isEqual, isSubset,
  isSuperset, matchesAny, parse,
} from '../../src/index.js'
import relations from '../fixtures/cpe23/attribute-relations.json'
import wildcards from '../fixtures/cpe23/wildcard-relations.json'
import { fixtureWFN, formatted, stringAttributes } from './helpers.js'

// NISTIR 7696 Tables 6-2/6-4 and §§6.3, 7.2.
// https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7696.pdf
describe('all 17 rows of attribute comparison Table 6-2', () => {
  it.each(relations)('row $row: $source → $target = $relation', (fixture) => {
    const source = fixtureWFN({ product: fixture.source })
    const target = fixtureWFN({ product: fixture.target })
    expect(compareWFNs(source, target)).toEqual(Object.fromEntries(
      ATTRIBUTES.map((attribute) => [attribute, attribute === 'product' ? fixture.relation : Relation.EQUAL]),
    ))
    expect(compare(source, target)).toBe(fixture.relation)
    expect(isEqual(source, target)).toBe(fixture.relation === Relation.EQUAL)
    expect(isDisjoint(source, target)).toBe(fixture.relation === Relation.DISJOINT)
    expect(isSubset(source, target)).toBe(['EQUAL', 'SUBSET'].includes(fixture.relation))
    expect(isSuperset(source, target)).toBe(['EQUAL', 'SUPERSET'].includes(fixture.relation))
  })
})

describe('wildcards are directional and respect escaped characters', () => {
  it.each(wildcards)('$source → $target = $relation', (fixture) => {
    expect(compare(
      fixtureWFN({ product: fixture.source }), fixtureWFN({ product: fixture.target }),
    )).toBe(fixture.relation)
  })
  it('treats ANY differently from a target string containing wildcards', () => {
    expect(compare(fixtureWFN({ product: 'foo' }), fixtureWFN({ product: 'ANY' }))).toBe(Relation.SUBSET)
    expect(compare(fixtureWFN({ product: 'foo' }), fixtureWFN({ product: 'foo*' }))).toBe(Relation.UNDEFINED)
  })
})

describe('name relations consider every attribute', () => {
  it.each(ATTRIBUTES)('detects a disjoint %s even when everything else is equal', (attribute) => {
    const [left, right] = attribute === 'part' ? ['a', 'o'] : attribute === 'language' ? ['en', 'fr'] : ['one', 'two']
    const source = fixtureWFN({ [attribute]: left })
    const target = fixtureWFN({ [attribute]: right })
    expect(compareWFNs(source, target)[attribute]).toBe(Relation.DISJOINT)
    expect(compare(source, target)).toBe(Relation.DISJOINT)
    expect(isEqual(source, target)).toBe(false)
  })

  it.each([...stringAttributes, 'language'] as const)('compares %s case-insensitively', (attribute) => {
    const lower = attribute === 'language' ? String.raw`en\-us` : 'mixed_case'
    expect(isEqual(fixtureWFN({ [attribute]: lower }), fixtureWFN({ [attribute]: lower.toUpperCase() }))).toBe(true)
  })

  it('reproduces the attribute relations in Table 6-3', () => {
    const source = fixtureWFN({ part: 'a', vendor: 'Adobe', version: String.raw`9\.*`, edition: 'PalmOS' })
    const target = fixtureWFN({ part: 'a', product: 'Reader', version: String.raw`9\.3\.2`, update: 'NA', edition: 'NA' })
    expect(compareWFNs(source, target)).toEqual({
      part: Relation.EQUAL, vendor: Relation.SUBSET, product: Relation.SUPERSET,
      version: Relation.SUPERSET, update: Relation.SUPERSET, edition: Relation.DISJOINT,
      language: Relation.EQUAL, swEdition: Relation.EQUAL, targetSw: Relation.EQUAL,
      targetHw: Relation.EQUAL, other: Relation.EQUAL,
    })
    expect(compare(source, target)).toBe(Relation.DISJOINT)
  })

  it('returns EQUAL, SUBSET and SUPERSET predicates for identical concrete names', () => {
    const wfn = parse(formatted())
    expect(compare(wfn, wfn)).toBe(Relation.EQUAL)
    expect(isEqual(wfn, wfn)).toBe(true)
    expect(isSubset(wfn, wfn)).toBe(true)
    expect(isSuperset(wfn, wfn)).toBe(true)
    expect(isDisjoint(wfn, wfn)).toBe(false)
  })

  it('does not call mixed subset/superset attributes equal or disjoint', () => {
    const source = fixtureWFN({ vendor: 'vendor' })
    const target = fixtureWFN({ product: 'product' })
    // UNDEFINED is this API's fallback when none of Table 6-4's predicates holds.
    expect(compare(source, target)).toBe(Relation.UNDEFINED)
    expect(isEqual(source, target)).toBe(false)
    expect(isDisjoint(source, target)).toBe(false)
    expect(isSubset(source, target)).toBe(false)
    expect(isSuperset(source, target)).toBe(false)
  })

  it('gives a disjoint attribute precedence over an undefined attribute', () => {
    const source = fixtureWFN({ vendor: 'one', product: 'foo' })
    const target = fixtureWFN({ vendor: 'two', product: 'foo*' })
    expect(compareWFNs(source, target).product).toBe(Relation.UNDEFINED)
    expect(compare(source, target)).toBe(Relation.DISJOINT)
  })

  it.each([
    ['1.0', '1.0.1'], ['1.0', '1.0.0'], ['1.01', '1.1'],
    ['1.0-rc1', '1.0-rc2'], ['1.9', '1.10'],
  ])('compares versions %s and %s as distinct strings', (left, right) => {
    const source = parse(formatted({ version: left }))
    const target = parse(formatted({ version: right }))
    expect(compare(source, target)).toBe(Relation.DISJOINT)
    expect(compare(target, source)).toBe(Relation.DISJOINT)
  })

  it('matchesAny uses source-to-target superset semantics', () => {
    const source = parse(formatted({ version: '1.*' }))
    const target = parse(formatted({ version: '1.2' }))
    expect(matchesAny(source, [target])).toBe(true)
    expect(matchesAny(target, [source])).toBe(false)
    expect(matchesAny(source, [])).toBe(false)
    expect(matchesAny(source, [parse(formatted({ version: '2.0' })), target])).toBe(true)
  })
})
