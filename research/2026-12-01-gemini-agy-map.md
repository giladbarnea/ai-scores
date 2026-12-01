---
last_updated: 2026-12-01T09-10
description: Where Gemini 4 Neon, Hydrogen and Carbon sit against Sol 6.2, Astra 6.2, Opus 5.5 and Fable 5.2, by domain and thinking level, with relative cost
based_on:
  - ../docs/data.csv
  - ../sources/backfill-2026-11-29/
  - 2026-11-17-effort-equivalence.md
confidence: Descriptive reading of published benchmarks (scores checked 29 Nov 2026), not a controlled run in Pi or Antigravity
---

# Neon is top tier at xhigh, Hydrogen is a Sol-class worker, and Carbon is not worth it

## Bottom line

Gilad reviewed this note on Dec 1. His working rules take priority over the benchmark reading below. Experience with real tasks and cost come first. The benchmark rows for reasoning, coding and hardest code were rejected.

| If you are doing… | Good choices (pick by quota) |
|---|---|
| Hard reasoning, research, reviews, design decisions | Gilad's map: Fable high–max is clearly ahead of Neon and of Astra. |
| Coding | Sol xhigh+ · Opus high (medium+) · Astra medium–high. Never Fable. No max, which costs too much and sometimes does worse than xhigh. Neon only at high, and only if it is cheaper than Opus: see `2026-12-01-neon-opus-hydrogen-sonnet.md`. |
| The hardest code | Sol max · Opus high–xhigh · Astra high–xhigh |
| Planned worker tasks with a clear spec | Sol high–xhigh · **Hydrogen xhigh** · Neon medium (accepted). Hydrogen for coding is a last resort, because it costs 5–6× Sol per task. |
| Anything | Skip **Carbon** (accepted). |

Never run Neon or Hydrogen at low. Their scores drop sharply below medium. The Gemini models have no max level. Carbon stops at high.

## Gilad's prior, checked

| Model | Prior | Verdict |
|---|---|---|
| Neon | Top tier, like Opus, Astra or Fable depending on the benchmark. High at minimum. | **Confirmed.** At xhigh it matches Astra xhigh on general intelligence and ties Fable and Opus as a coding agent. Use high or xhigh. Fable and Astra still lead on the hardest code and on physics. |
| Hydrogen | A worker, a bit below Sol. Fine at xhigh for planned work. | **Confirmed on capability.** At xhigh it scores like Sol high on general intelligence and slightly above Sol as a coding agent. **But** at list prices it costs 5–6× what Sol costs for the same result (see cost). It is a good choice only when the Antigravity quota is spare. |
| Carbon | Weaker than Neon in every way, better than Hydrogen. "Don't use" unless its price sits between them. | **Corrected on capability, confirmed on the decision.** At the same thinking level, Carbon equals or beats Neon up to high (general intelligence, HLE, CritPt, Terminal-Bench). It is weaker only on agentic coding indexes and long physics tasks, and it has no xhigh. Its price does not sit between them. It is the most expensive of the three, about 2× Neon at high. So: don't use it. |

## Performance by domain

Scores are from the site's data (`docs/data.csv`). "≈" means within about 1 point.

### General intelligence (AA Intelligence Index v5.0.2, HLE-Diamond, AA-Omniscience)

| Bin | Gemini | Peers |
|---|---|---|
| low/medium | Carbon 54–58 · Neon 44–55 · Hydrogen 27–41 | Carbon medium ≈ Astra medium (57.0) and Fable medium (56.3). Neon medium ≈ Sol high. Hydrogen is weak. |
| high | Neon 59.8 · Carbon 60.1 · Hydrogen 51.0 | Neon and Carbon ≈ Astra high (60.3), above Sol high (54.8) and Opus high (51.8), below Fable high (61.9). Hydrogen ≈ Opus high. |
| xhigh | Neon 61.5 · Hydrogen 54.1 | Neon ≈ Astra xhigh (61.8) and Fable xhigh (62.2). Hydrogen is just below Sol xhigh (55.6). |
| max | none | Fable 64.8 · Astra 62.2 · Opus 59.1 · Sol 57.3 |

Knowledge recall (AA-Omniscience): Neon xhigh (54.8) beats Astra max (50.0) and Opus max (48.1). Only Fable (66.8) is higher.

### Coding (AA Coding Agents Index v2.1, Terminal-Bench 4.1, FrontierCode 2.0, SWE-Atlas Q&A)

- **Coding agents in their own harness** (Antigravity CLI for Gemini): Neon xhigh 58.6 ties the top, Fable xhigh 58.5 and Opus max 58.2. Carbon high 55.5 beats Astra max 53.5. Hydrogen xhigh 52.3 equals Astra high and beats Sol xhigh 49.8.
- **Terminal-Bench 4.1**: Carbon high 66.2 ≈ Astra xhigh 66.2 ≈ Neon xhigh 65.2. Hydrogen high 56.1 is close to Sol high 58.1.
- **FrontierCode 2.0** (hard, novel code): Fable 49.1 and Astra 49.0 lead. Neon xhigh 44.4 equals Sol max. Carbon 40.6 and Hydrogen 39.0 trail.
- **Codebase Q&A** (SWE-Atlas): Neon xhigh 67.7 is the top score. Opus max 65.9, Fable 63.7, Carbon 63.7 and Hydrogen 60.2 follow, all above Astra (55.1) and Sol (51.3).

### Science and research (HLE-Diamond, CritPt v2, FrontierPhysics)

- **HLE-Diamond**: Fable max 80.2, then Astra max 72.2 ≈ Neon xhigh 71.3, Carbon high 69.1. Hydrogen xhigh 58.8 is just below Sol xhigh 61.8.
- **CritPt** (physics problems): Fable 76.5, Astra 71.5, Carbon 69.0, Opus 68.0, Hydrogen xhigh 66.0. Neon is flat at about 59–62 at every level, oddly below Sol.
- **FrontierPhysics** (long research tasks): Fable 32.9, Astra 26.3, Neon xhigh 24.6, Opus 23.9, Sol 21.8. Hydrogen 14.8 and Carbon 12.7 are far behind.

## Cost effectiveness

These are API list-price costs measured by Artificial Analysis. They show how many tokens a run burns, not what an Antigravity subscription charges. As the Nov 17 note says, do not infer subscription drain from API prices. If the Antigravity quota is separate from the Codex and Claude quotas, Gemini runs spare those quotas, and cost matters less than quota.

Cost to run the whole AA Intelligence Index, by score band:

| Score band | Cheapest | Gemini |
|---|---|---|
| ≈ 55 | Sol xhigh $698 | Neon medium $1,870 · Hydrogen xhigh $4,090 |
| ≈ 60 | Astra high $2,010 | Neon high $3,690 · Carbon high $8,240 |
| ≈ 62 | Astra xhigh $2,480 | Neon xhigh $7,790 (Fable xhigh $11,700) |

Coding Agents Index, US$ per task: Sol xhigh $0.90 (49.8) · Astra xhigh $3.20 (53.1) · Hydrogen xhigh $4.45 (52.3) · Neon xhigh $6.86 (58.6) · Fable high $7.51 (58.2) · Carbon high $9.75 (55.5) · Opus max $12.60 (58.2).

So:
1. **Neon** is the cheapest way to reach top coding-agent scores, level with Fable high. For general intelligence, Astra reaches the same score at about half of Neon's cost.
2. **Hydrogen** costs about 5× Sol per coding task for about 2.5 more points, and 6× Sol on the index for a slightly lower score.
3. **Carbon** costs the most of all three Geminis in every bin. Its low setting ($5,730) costs more than Neon high.
