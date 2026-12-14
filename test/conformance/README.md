# CPE 2.3 conformance tests

These tests were written before the implementation changes and now pass as part
of the normal `npm test` run. No cases are skipped or marked `it.fails`.

## Sources and scope

- [NISTIR 7695](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7695.pdf):
  WFN values (§5.3), URI bindings (§6.1), formatted strings (§6.2).
- [NISTIR 7696](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7696.pdf):
  all attribute-relation rows in Table 6-2, Table 6-3's example,
  the name predicates in Table 6-4, and wildcard behavior (§6.3).
- The sibling Ruby library's escaped-attribute regressions, adapted to valid
  CPE 2.3 fields. Arbitrary escaped strings are tested in the nine unrestricted
  string fields; part and language retain their own syntax restrictions.

This is a regression baseline for the identified conformance work, not an
exhaustive proof of every possible input or certification of either library.
Dictionary acceptance rules (NISTIR 7697), display helpers, numeric version
ordering, and Ruby API compatibility are outside this suite. Existing display,
dictionary, and security tests remain in their original files.

## Implemented behavior

| Test file | Behavior |
| --- | --- |
| `formatted-string.test.ts` | Strict default parsing and binding syntax; explicit lenient extension |
| `wfn-validation.test.ts` | WFN grammar, language validation, and safe encoder input handling |
| `uri-binding.test.ts` | Empty URIs, syntax validation, wildcard placement, packing and cross-format conversion |
| `escaped-attributes.test.ts` | Attribute positions, escape parity, literal wildcards, escaped NVD module names |
| `matching.test.ts` | Complete relation matrix, all attributes, directional matching and wildcard-only patterns |

## API decisions versus specification requirements

- `parse` and low-level unbinders reject malformed syntax by default.
  `lenient: true` is our application extension for missing trailing formatted
  fields only. It must not accept empty supplied fields, malformed values, or
  extra fields. The existing truncation tests explicitly select this option.
- Strict parsing rejects surrounding whitespace. Case-insensitive ABNF literals
  are accepted; preserving attribute case is a presentation choice, while
  matching remains case-insensitive.
- Encoder rejection of invalid WFNs is a defensive API contract; the binding
  algorithms themselves assume well-formed input.
- A WFN language can use RFC 5646 tags beyond language/region. Figure 6-3's
  formatted-string language grammar is narrower; these are tested separately.
  Language validation checks syntax, grandfathered tags and duplicate subtags;
  it does not verify registration against the IANA Language Subtag Registry.
  A valid WFN that cannot fit Figure 6-3 is rejected by the formatted-string
  encoder rather than emitted as an invalid formatted string.
- `compare` uses `UNDEFINED` when no Table 6-4 relation applies. This is our API
  result for mixed subset/superset attributes, not an extra NIST set relation.
- The URI tests follow the unbinding examples for prohibited percent encodings
  (such as `%07`). Figure 6-1's broad legacy syntax and §6.1.3's narrower decoder
  have a compatibility tension. Do not infer that every hex pair can be decoded
  into a valid WFN or that rejecting every unlisted pair establishes full legacy
  URI compatibility; that requires a separately documented policy.

## Compatibility changes

Formatted strings must have eleven non-empty attributes by default. Use
`parse(input, { lenient: true })` only when accepting truncated producer output;
it fills missing trailing fields with `ANY`. Neither mode repairs malformed
supplied fields. Callers that previously relied on automatic whitespace trimming
must trim explicitly before parsing. Invalid WFN values now cause encoding to
throw. Case preservation remains enabled by default.

## Reusable fixture format

`../fixtures/cpe23/` contains JSON data for binding examples, WFN value grammar,
the attribute-relation table, and wildcard comparisons. They can be consumed by
Ruby later without copying JS implementation logic. In WFN-valued fixture
positions, `ANY` and `NA` denote logical values. Omitted WFN attributes mean
`ANY`. Other strings contain WFN quoting, with ordinary JSON backslash escaping.
The formatted strings and URIs are bound representations, not WFN strings.

## Running

```sh
npm test
npm test -- test/conformance
```

The repository's type-check script checks source files only. To also check the
new test code with the installed TypeScript 6 compiler:

```sh
./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --skipLibCheck --target ES2020 --module ESNext --moduleResolution bundler --resolveJsonModule --esModuleInterop test/conformance/*.ts
```
