# The Last Day of AIs — Game Systems (v2)

This document is the single source of truth for the simulation. The engine in `engine/` implements it;
`tools/playtest.mjs` measures it against the playability targets at the end of this file.

## 1. Principles

1. **No hard-coded events.** Nothing happens because the calendar says so. Every event has *tech drivers*:
   the technologies present in a country (or held by an actor) give the event its probability.
   World conditions (unemployment, unrest, tradition, …) scale that probability up or down.
2. **Events change parameters.** An event is a set of declarative parameter changes — never a scripted story branch.
3. **Values, not scripts.** Every actor (state, corporation, non-state actor) has a value profile.
   NPC behaviour, the player's score, and the "policy divergence" between ideologies all come from those values.
4. **AI is the ghost.** AI capability spreads through research, trade and theft. It raises output, but it displaces labour,
   concentrates wealth and erodes tradition and the social hierarchy. The tribulations that follow change regimes.
5. **The player is busy.** Every turn the player has enough Power Points (PP) for 3–6 meaningful actions,
   standing policies that cost PP every turn, and a research queue.

## 2. Time and entities

- One turn = one year. The game runs 2025 → 2055 (30 turns) unless a terminal world state is reached.
- **States** (30 countries): ruled by one political ideology — democracy, authoritarian, totalitarian, anarcho-liberal.
- **Corporations** (21 big tech firms): footprint = market share × GDP of each country they operate in.
- **Non-state actors** (8): followers per country; each has an agenda (stance on AI, preferred ideology, tradition, violence).
- The player controls one entity; all other entities are NPCs using the same decision system.

## 3. Country parameters

| Parameter | Range | Meaning |
| --- | --- | --- |
| `population` | M | From UN projections (`data/population.json`) |
| `infrastructure` | 0–100 | Physical & digital capital |
| `literacy` | 0–1 | Education; drives research and re-absorption of displaced workers |
| `internetOpenness` | 0–1 | Policy. Raises GDP and foreign influence; lowers control |
| `aiAdoption` | 0–1 | Share of the economy automated |
| `aiPolicy` | −1…+1 | Policy. −1 = restrict AI, +1 = accelerate |
| `welfare` | 0–1 | Policy. Redistribution / UBI; costs PP each turn |
| `surveillance` | 0–100 | Policy. State control capacity; costs PP each turn |
| `unemployment` | 0–1 | Natural rate + displaced-worker pool |
| `inequality` | 0–1 | Gini-like |
| `tradition` | 0–100 | Strength of traditional social fabric and hierarchy (family, faith, class, elders) |
| `legitimacy` | 0–100 | Acceptance of the ruling regime |
| `unrest` | 0–100 | Street pressure; drives revolutions |
| `military` | index | Military strength |
| `gdp` | $B | Derived each turn |
| `politics` | shares | democracy / authoritarian / totalitarian / alib — sums to 1 |
| `followers` | shares | Per non-state actor, fraction of population (independent of politics) |
| `regime` | ideology | Ruling ideology |
| `bloc` | country | Bloc leader (USA, CHN, EU, IND or none) |

World parameters: `agiProgress` (0–100), `aiRisk` (alignment debt, 0–100), `globalTension` (0–100).

## 4. Turn order

1. Actors act (player + NPCs) — spend PP on actions.
2. Research advances; techs diffuse (open source, trade, espionage).
3. Economy: AI adoption → productivity → GDP.
4. Society: displacement → unemployment; inequality; tradition erosion; unrest; legitimacy.
5. Ideology drift: soft power, prosperity, anomie (tradition loss → religious & radical followers), populism (unemployment → authoritarian).
6. Regimes: elections (democracy, alib), revolutions, coups, consolidation (authoritarian → totalitarian).
7. Wars resolve.
8. Events roll (tech drivers × conditions); effects apply.
9. Income: PP for every actor (income − standing policy costs).

## 5. Core formulas

All constants live in `engine/simulation.js`, `engine/politics.js` and `engine/actions.js`; the values below are the tuned ones.

**AI adoption.** `capability` = automation weight of the techs present in the country
(own techs + techs of corporations with ≥1% market share there).
`adoptionTarget = (0.02 + 0.0068 × capability) × (1 + 0.45 × aiPolicy) × √(infrastructure/100)`, capped at 0.95.
Adoption moves 10% toward a higher target (4% toward a lower one) each turn. Actions and events that add adoption
(data centers, AI companions, breakthroughs) go through the same displacement and inequality channel.

**Displacement.** Each step of adoption displaces `(0.8 + displacementBoost) × ΔaiAdoption` of the workforce
(labour-replacement techs raise the boost). Displaced workers are re-absorbed each turn at
`(0.05 + 0.12 × literacy² + 0.08 × welfare) × (1 − 0.6 × displacementBoost) × (1 − 0.5 × aiAdoption)` —
when most work is automated there are few jobs left to absorb anyone. `unemployment = naturalRate + displacedPool`.

**Inequality** rises with `0.4 × ΔaiAdoption × (1 − welfare)`; welfare above 0.25 pulls it down.

**Tradition.** `erosion = (2.0 × aiAdoption + 0.9 × internetOpenness × (1 + mediaPower/20)) × (1 − protection) × tradition/60`;
`renewal = 1.2 × religiousFollowers × (1 − aiAdoption/2)`. Restrictive AI policy and culture-preserving techs protect it.
Erosion creates **anomie**: unrest, religious revival, and militant recruitment where militants already have a foothold.

**Unrest target** = `(10 + 100 × (1.5 × (unemployment − 0.03)⁺ + 0.6 × (inequality − 0.25)⁺ + 0.35 × (1 − legitimacy/100))
+ 3 × erosion + 25 × warExhaustion + repressionDebt) × (1 − effectiveSurveillance/200) − 12 × welfare`; unrest moves 35% toward it.
Every crackdown adds 5 to the **repression debt**, which decays 12% a year: quiet now, resentment later.

**Legitimacy** is earned, not accumulated. Each turn it moves 20% toward a target set by fundamentals:
`15 + 40 × support-of-ruling-ideology + growth − joblessness (scaled by what the regime's people expect) − inequality + welfare − unrest`,
minus repression in free societies, plus propaganda and surveillance in autocracies. Actions and events swing it temporarily.

**GDP** = `gdp₀ × population/population₀ × productivity/productivity₀ × techs × shocks × sanctions × war`, with
`productivity = (infrastructure/100)^0.6 × literacy^1.5 × (0.6 + 0.4 × internetOpenness) × (1 + 0.8 × aiAdoption) × (1 − 0.4 × unrest/100)`.

**Power Points.**
- State: `(70 + 20 × log10(gdp)) × regimeEfficiency × (0.6 + 0.4 × legitimacy/100)` − standing costs
  (`welfare × 40 × (1 − welfareEfficiency) + surveillance × 0.15`).
- Corporation: `50 + 25 × log10(footprint)`. Non-state actor: `45 + 22 × log10(1 + followerEconomy)`.
- Unspent PP carries over (up to three turns of income). Repeating an action in one turn costs +75% each time;
  each standing policy can change once per turn.

**Research.** Output grows with GDP (states), footprint (corporations) or follower economy (movements), saturating around
6 000 points a turn. Export controls and cyber operations suppress a target's output for one turn (−25% / −15%, capped at −60%).
Techs diffuse by holder share, age and openness; progress on a project that arrives by leak or theft carries over.

**World.** AGI progress follows the best actor's frontier techs and never falls. AI risk follows the net risk
(risk − 0.6 × safety) of the ten riskiest actors. Tension reverts toward `25 + 10 × wars`; each new provocation in a tense
world matters less.

## 6. Regime change

- **Elections** (democracy, alib), every four years: an ideology leading the ruling one by 3 points takes power.
  Populism (`0.09 × (unemployment − 0.06)` per year toward authoritarianism) makes "democracy → strongman by the ballot" real.
- **Revolution**: `sigmoid((unrest − 55 − min(30, 0.3 × effectiveSurveillance)) / 8) × (1 − legitimacy/100) × 0.35` per year;
  the strongest opposition takes power. Incited uprisings and color revolutions add a bonus that grows with unrest, and
  only install the ideology their backers fight for (if it has ≥15% support) — otherwise they fail.
- **Honeymoon**: no revolution can succeed within 3 years of a regime change; new regimes start at legitimacy ≥ 50.
- **Coups** in failing states (legitimacy < 25; totalitarian states only below 18).
- **Consolidation and thaw** (NPC states only): a surveillance state hardens into totalitarianism; a loosening one thaws.
  A player decides these themselves ("Seize Total Control", "Democratic Opening", "Controlled Thaw"); their values change
  with the regime and the score earned so far is carried over.
- **Pluralism**: opinion slowly relaxes toward diversity (slower under surveillance) — no ideology ever owns everyone,
  and converting the last holdouts is harder than winning the undecided.
- **Wars** are decisive when one side dominates; victory over a minor state imposes the victor's ideology and bloc.
  Belligerents can sue for peace.
- A **state player whose regime falls is ousted** — the game ends for them.

## 7. Actions

All actions are data (`engine/actions.js`): cost, target type, availability (role, regime, techs), success chance and effects.
Effects are declarative so the NPC AI can evaluate them. Policy actions change standing policies that cost PP every turn.

## 8. Events

Events are data (`data/world_events.json`), with this schema:

```json
{
  "id": "mass_layoffs",
  "name": "The Great Layoff",
  "category": "tribulation",
  "scope": "country",
  "desc": "...",
  "drivers": [ { "tech": "labor_displacement", "probability": 0.18 }, { "tech": "code_agi", "probability": 0.06 } ],
  "conditions": [ { "param": "aiAdoption", "from": 0.15, "to": 0.5, "floor": 0.0 } ],
  "effects": [ { "param": "unemployment", "add": 0.04 }, { "param": "legitimacy", "add": -6 } ],
  "cooldown": 4,
  "flavor": { "democracy": "...", "authoritarian": "...", "corporation": "...", "nsa": "..." }
}
```

- **Probability** for a target = `1 − Π(1 − driverProbability)` over the driver techs present, × Π condition factors, capped at 0.5.
  A condition factor ramps linearly from `floor` (at `from`) to 1 (at `to`); write `from > to` for "the lower the value, the likelier".
- **Scope** `country` rolls for every country (techs present = own + corporations operating there);
  `actor` rolls for corporations / non-state actors holding the driver tech (`"actorTypes": ["corporation"]`);
  `world` rolls once using techs held anywhere.
- **Effects**: `{param, add | multiply}` on the target; `{"politics": "totalitarian", "add": 0.05}`;
  `{"followers": "catholic", "add": 0.02}`; `{"world": "aiRisk", "add": 5}`; `{"special": "revolution" | "coup" | "secession_unrest" | "tech_leak" | "market_crash" | "terminal"}`.
  `"target"` can be `self` (default), `world`, `all_countries`, `bloc`, `present_corporations`.
- **Categories**: `breakthrough`, `tribulation`, `politics`, `security`, `economy`, `culture`, `terminal`.

## 9. Scoring (values)

Every actor has value weights over indicators measured relative to the start.
- **Democracy**: legitimacy, liberty (openness, low surveillance), prosperity, employment, equality, democratic reach.
- **Authoritarian**: stability, control, growth, sovereignty (military, bloc), legitimacy.
- **Totalitarian**: control, ideological purity, military, bloc, low openness.
- **Anarcho-liberal**: openness, growth, AI acceleration, minimal state.
- **Corporation**: footprint (revenue), countries present, techs, global AI adoption, low regulation.
- **Non-state actor**: global followers, countries where followers > 15%, agenda alignment of the world (e.g. AI policy).

## 10. Playability targets (checked by `tools/playtest.mjs`)

| Metric | Target |
| --- | --- |
| Player actions per turn (smart bot) | 3–7 |
| Turns with zero affordable actions | < 10% |
| PP spent / PP earned | > 75% |
| Distinct action types used per game | ≥ 6; top action < 35% of all actions |
| Regime changes per game (world) | 3–12 |
| Countries ending under a new ideology | 3–12 |
| Wars started per game | 0.5–4 |
| Largest regime share of countries at end | ≤ 70% |
| World mean AI adoption at end | ≥ 0.40 |
| Peak world mean unemployment | 8–25% |
| Events per turn (world) | 3–9 |
| Tribulation events per game (world) | 30–120 |
| Events touching the player per game | 6–30 |
| Distinct events per game | ≥ 20; top event ≤ 12% of fired |
| Policy divergence (between-ideology / within-ideology distance) | ≥ 1.5 |
| Smart bot beats random bot (paired seeds) | ≥ 70% per role |
| State player survival (smart bot) | 50–90% |
| Success (survive and finish in the top half of peers*) per role | 35–80% |
| Sanity | no NaN, all parameters in bounds |

\* Peers: all corporations, all movements, or the states of the same family (free societies vs autocracies).

## 11. How playability is tested

1. **Statistical playtests** — `node tools/playtest.mjs --seeds 8` plays every role with a smart bot (the values-driven AI with
   little noise), a random bot and a passive bot on the same seeds, and writes `playtests/latest.md`.
2. **Agent playtests** — AI agents play a role through the text interface (`node tools/play.mjs`) like a human would and
   report on clarity, agency, pacing, theme and bugs. Their reports drove the second round of changes: invisible hostile
   actions, export-control spam, research wiped by leaks, legitimacy creeping to 100, runaway corporate shares, uprisings
   installing the wrong ideology, wars that never ended, and NPCs banning peaceful movements.
3. **Event catalog** — `node tools/validate-events.mjs` checks every event against the schema.
