import { ANY, NA, createWFN, type AttributeValue, type WFN } from '../../src/index.js'

// Fixture strings ANY/NA describe logical values, not literal attribute strings.
export function fixtureValue(value: string): AttributeValue {
  return value === 'ANY' ? ANY : value === 'NA' ? NA : value
}

export function fixtureWFN(values: Partial<Record<keyof WFN, string>>): WFN {
  return Object.assign(createWFN(), Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, fixtureValue(value)]),
  ))
}

export function formatted(overrides: Record<string, string> = {}): string {
  const fields = {
    part: 'a', vendor: 'vendor', product: 'product', version: '1.0',
    update: '*', edition: '*', language: 'en-US', swEdition: '*',
    targetSw: '*', targetHw: '*', other: '*', ...overrides,
  }
  return `cpe:2.3:${Object.values(fields).join(':')}`
}

export const stringAttributes = [
  'vendor', 'product', 'version', 'update', 'edition',
  'swEdition', 'targetSw', 'targetHw', 'other',
] as const
