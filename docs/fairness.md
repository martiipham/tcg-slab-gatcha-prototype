# Commit-reveal draws: what can be checked

This explains the [commit-reveal reference](../src/fairness.mjs) and its [tests](../tests/test_fairness.mjs). Every seed in this repository is public and synthetic. The demo creates its server seed in your own browser, so it shows how verification works; it cannot show that any operator behaved honestly.

## 1. The protocol in four steps

1. **Commit.** The operator generates a secret 32-byte server seed and publishes `commitment = SHA-256(serverSeed)`.
2. **Contribute.** After seeing the commitment, the customer chooses a client seed. The operator assigns a nonce, which increases by one for each draw under the same server seed.
3. **Draw.** The outcome comes from `HMAC-SHA256(key = serverSeed, message = "clientSeed:nonce")`. Its first eight bytes, read as an unsigned big-endian 64-bit word, are mapped to an index with rejection sampling.
4. **Reveal and verify.** Later, the operator reveals the server seed. Anyone can hash it, compare it with the commitment, and recompute the index.

The client seed may contain only letters, digits, underscores and hyphens. Because a colon separates the fields, this rule stops two different (client seed, nonce) pairs from producing the same message.

The reference uses WebCrypto (`crypto.subtle`), so the same file runs in Node.js 24 and in a browser. Test vectors were calculated independently with Python's `hashlib` and `hmac` modules.

## 2. Mapping a word to an index without modulo bias

For a pool of `N` entries and a 64-bit word `x`:

```text
L = floor(2^64 / N) × N
if x < L: index = x mod N
otherwise reject x and use the next word
```

Every remainder has exactly `L / N` preimages below `L`, so accepted words map uniformly. This is the same rule as [draw.mjs](../src/draw.mjs), and a test compares the two functions directly. One digest supplies four words. If all four are rejected, the next digest uses message `clientSeed:nonce:1`, then `:2`, and so on. For a pool of 12, the chance of rejecting a single word is below 1 in 10^18, so the extra blocks exist only for completeness.

The tests make the bias visible on a smaller scale. Over all 256 eight-bit words, `word mod 12` gives four outcomes 22 times and eight outcomes 21 times. Rejection discards the top four words and gives every outcome exactly 21 times.

A separate test draws 100,000 indices from a fixed public seed. For 12 outcomes, the chi-square statistic is 14.38 with 11 degrees of freedom, below the 0.001 critical value of 31.26. The seed is fixed, so this is a deterministic regression check rather than fresh statistical evidence. It would catch a broken mapping; it does not prove HMAC-SHA256 is a good pseudorandom function. That rests on standard cryptographic assumptions.

## 3. What commit-reveal establishes

If verification passes, and the commitment was genuinely published before the client seed was chosen:

- The operator could not change the server seed after seeing the client seed. A different seed would not match the published hash, unless SHA-256 is broken.
- The operator could not have computed outcomes in advance, because the client seed was not yet known.
- Anyone holding the revealed seed, client seed and nonce can recompute the result with standard tools.

## 4. What it does not establish

- **Inventory composition.** Index 7 is meaningless unless everyone agrees which item is entry 7. Verification needs a pool manifest: an ordered list of items and values, hashed with `manifestHash` and published alongside the commitment. The demo shows the manifest hash of the twelve sample studies. Even then, the hash proves only that the list did not change. It does not prove that the listed items physically exist, are authentic or are valued fairly.
- **Odds.** The draw is uniform over manifest entries. Tiered odds require a published mapping from index ranges to tiers, which must also be in the manifest.
- **Timing.** A commitment proves nothing if it can be issued after the client seed is known. Publication needs a timestamp that the operator cannot backdate, such as a public log.
- **Seed quality and custody.** A guessable seed, or a seed leaked before reveal, defeats the scheme. The demo uses `crypto.getRandomValues`; a production system would also need key management, access control and audit.
- **Selective aborts.** An operator who sees an unwanted result could claim an error and redraw. Every nonce under a commitment must be accounted for after reveal.
- **Depletion.** In a finite pool, a sold item leaves the manifest. Each draw must state which manifest version it used.

## 5. Seed rotation

Once revealed, a server seed predicts every future draw that uses it. Typical practice:

1. Keep one committed seed for a bounded series of nonces.
2. When the customer asks to rotate, or the series ends, reveal the old seed and publish a new commitment immediately.
3. Let the customer change the client seed at rotation, before any draw under the new commitment.

The demo follows this pattern. A draw reveals the seed and disables further draws until you request a new commitment.

## 6. Threats and responses

| Threat | Commit-reveal helps? | Further control needed |
| --- | --- | --- |
| Operator changes seed after seeing client seed | Yes | Commitment published before client seed |
| Operator chooses a client seed for the customer | No | Customer sets or can edit the client seed |
| Operator alters inventory after commitment | No | Published, timestamped pool manifest hash |
| Operator discards unfavourable draws | No | Every nonce accounted for after reveal |
| Seed leaked before reveal | No | Secret custody, rotation and access logging |
| Weak or reused seeds | No | CSPRNG generation and a rule never to reuse a seed |
| Customer predicts outcome | Only while the seed stays secret | Reveal the seed only after the draws it covers |

## Reproduce

```sh
node --test tests/test_fairness.mjs
```

To verify a draw in the browser, open the demo and use the **Verify a draw** panel. You can edit any field to see which check fails.
