---
last_updated: 2026-12-01T10-05
description: Short answers to Gilad: Neon's price against Opus 5.5, and Hydrogen against Sonnet 5.5 per thinking level
based_on:
  - ../docs/data.csv
  - ../sources/backfill-2026-11-29/aa/records.json
  - 2026-12-01-gemini-agy-map.md
confidence: API list prices and Artificial Analysis measurements (29 Nov 2026); not Antigravity quota
---

# Neon is 25% cheaper per token than Opus; Hydrogen beats Sonnet by about one thinking level

All prices are API list prices in US$ per million input/output tokens. "Per task" costs are what Artificial Analysis measured for a full run, so they include how many tokens each model burns. Neither one tells you how fast the Antigravity quota drains.

## 1. Neon against Opus 5.5

**Per token, Neon is 25% cheaper: $3/$15 against Opus's $4/$20.**

Neon thinks longer, so per task the gap varies. On the coding tests, at the same level:

| Test | Neon high | Opus high | Opus xhigh |
|---|---|---|---|
| Terminal-Bench 4.1 | 63.6 · $4.92 | 56.1 · $5.12 | 59.6 · $8.78 |
| AA coding category | 51.4 · $4.92 | 44.0 · $3.54 | 50.4 · $7.41 |
| FrontierCode 2.0 | 43.3 · $4.91 | 35.9 · $2.49 | 44.2 · $6.49 |

**Short answer:** per task, Neon high costs about the same as Opus high, up to 2× on FrontierCode. It scores like Opus xhigh at about two thirds of Opus xhigh's cost. By your rule, "if it's cheaper, then maybe it is on high-xhigh", **Neon high qualifies as a coding candidate. Neon xhigh does not:** it costs $6.70–8.65 per task, as much as Opus xhigh, for a small gain over Neon high.

## 2. Hydrogen against Sonnet 5.5

**Per token, Hydrogen is 25% cheaper: $1.50/$7.50 against Sonnet's $2/$10.**

Score · cost per level. Index cost is for the whole index, and coding costs are per task.

| Level | AA Intelligence Index | Terminal-Bench 4.1 | FrontierCode 2.0 |
|---|---|---|---|
| low | H 26.9 · $390 · S 25.6 · $499 | H 6.6 · S 20.2 | H 9.3 · S 7.1 |
| medium | H 41.1 · $804 · S 30.9 · $679 | H 28.3 · $1.58 · S 30.3 · $1.58 | H 31.5 · $0.96 · S 11.0 · $0.32 |
| high | **H 51.0 · $1,770** · S 41.5 · $1,270 | **H 56.1 · $2.80** · S 43.9 · $2.19 | **H 36.3 · $2.58** · S 25.5 · $0.76 |
| xhigh | H 54.1 · $4,090 · S 49.9 · $2,900 | H 55.1 · $3.66 · S 56.6 · $6.08 | H 39.0 · $4.47 · S 35.6 · $2.71 |
| max | H none · S 54.7 · $7,980 | S 65.2 · $12.60 | S 41.9 · $11.60 |

**Short answer:** Hydrogen at one level scores like Sonnet one level higher, and usually costs less. Hydrogen high (51.0) ≈ Sonnet xhigh (49.9) at 61% of the cost. Hydrogen xhigh (54.1) ≈ Sonnet max (54.7) at half the cost. Low is useless for both. At max, Sonnet has the coding edge (Terminal-Bench 65.2, coding agents 56.3 against Hydrogen's 52.3), but at $11–13 per task.

**Both lose to Sol:** Sol medium scores 52.4 on the index at $405, and Sol high scores 58.1 on Terminal-Bench at $0.77 per task. That supports your call that Hydrogen for coding is a last resort. If you need it, use high: it gives most of Hydrogen's score at less than half of xhigh's index cost.
