# @toe/rules

Canonical ESM rule source for local solo and authoritative multiplayer. There is no browser, storage or network dependency in `src`. Host adapters supply a random function (online) or serializable deterministic cursor (offline), current time and resolution namespace through `executeRuleResolution`; they never replace global `Math.random`. Online initialization requires an explicit host random function.

`authority/command.js` validates semantic intents and commits canonical rules atomically. Failed offline transactions discard their cloned RNG cursor. External online entropy is consumed without retaining or rewinding it; failure still commits no state, receipt or event. `authority/coverage.js` derives legal action/phase accounting from the registry. `authority/view.js` builds recipient projections with opaque card handles and explicit private grants. `authority/automatic.js` owns mandatory continuations independently of animation. `authority/time.js` owns domain clock consequences.

The offline host composes `offlineRecord.js` with the projected-view bot in `offline.js`, preserving the `toe.offline.v2` save envelope. The server prepares a generated, SHA-256-verified copy for standalone distribution. Edit the canonical package, refresh the server source lock and run `npm run prepare:rules`.

Keep rule imports independent of controllers. The host selects a policy from `authority/policies.js`, then submits its intent through the normal command path. Legacy synchronous simulations supply decisions through the `game/ai*.js` adapters. The package root is a compatibility barrel, so import individual rule modules inside the package. See the [boundary tests](test/ruleBoundary.test.js) and [strategy notes](../../src/game/AI_STRATEGY.md) before changing automatic discard ordering.

Validation: `npm run test:rules` from the client root, the existing client rule tests, and `npm test` in the server. A coverage entry describes implemented decisions, not exhaustive parity proof.
