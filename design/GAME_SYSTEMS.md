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

**AI adoption.** `capability` = weighted count of economic/automation techs present in the country
(own techs + techs of corporations with ≥1% market share there).
`adoptionTarget = clamp(0.04 + 0.035 × capability) × (1 + 0.5 × aiPolicy) × (infrastructure/100)^0.5`.
`aiAdoption` moves 20% of the way to its target each turn.

**Displacement.** Each increase in adoption displaces `displacementFactor × ΔaiAdoption` of the workforce
(0.5, rising when labour-replacement techs are present). Displaced workers are re-absorbed at
`absorption = 0.08 + 0.22 × literacy² + 0.15 × welfare` per turn. `unemployment = naturalRate + displacedPool`.

**Inequality** rises with `ΔaiAdoption × (1 − welfare)` and corporate concentration; welfare pulls it down.

**Tradition erosion.** `Δtradition = −(2.0 × aiAdoption + 1.0 × internetOpenness × mediaFactor) × (1 − protection)
+ 0.5 × religiousFollowers × 10`. Fast erosion produces **anomie**: unrest, religious revival, cults and radicals.

**Unrest target** = `100 × (1.3 × unemployment + 0.5 × inequality + 0.03 × erosionRate + 0.4 × (1 − legitimacy/100) + 0.3 × warExhaustion)
× (1 − surveillance/160) − 15 × welfare`. Unrest moves 40% toward the target each turn.

**Legitimacy** gains from GDP growth, propaganda (authoritarian/totalitarian), welfare and victories; loses from unrest,
ideology mismatch (`1 − politics[regime]`), repression in democracies, and defeats.

**GDP** = `gdp₀ × population/population₀ × productivity/productivity₀`, where
`productivity = (infrastructure/100)^0.6 × literacy^1.5 × (0.6 + 0.4 × internetOpenness) × (1 + 1.2 × aiAdoption) × (1 − 0.4 × unrest/100) × warFactor × sanctionFactor`.

**Power Points.**
- State: `40 + 25 × log10(gdp) × regimeEfficiency × (0.6 + 0.4 × legitimacy/100)` − standing costs
  (`welfare × 45 + surveillance × 0.3`).
- Corporation: `35 + 28 × log10(footprint)`.
- Non-state actor: `30 + 22 × log10(1 + followerEconomy)`.

## 6. Regime change

- **Elections** (democracy, alib): if another ideology's share exceeds the ruling share by 5 points, power transfers.
  Populism makes "democracy → authoritarian by the ballot" possible when unemployment is high.
- **Revolution** (any regime): probability per turn = `sigmoid((unrest − 55 − surveillance × 0.35) / 8) × (1 − legitimacy/100) × 0.5`.
  The winner is the strongest opposition ideology.
- **Consolidation**: an authoritarian state with surveillance > 70 and a totalitarian share above its authoritarian share becomes totalitarian.
- **Coups** and **color revolutions** come only through actions and events.
- **War defeat** pushes the loser's politics toward the victor's ideology.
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
| Largest regime share of countries at end | ≤ 70% |
| World mean AI adoption at end | ≥ 0.40 |
| Peak world mean unemployment | 8–25% |
| Tribulation events per game | 8–35 |
| Distinct events per game | ≥ 20; top event ≤ 12% of fired |
| Policy divergence (between-ideology / within-ideology distance) | ≥ 1.5 |
| Smart bot beats random bot (paired seeds) | ≥ 70% |
| State player survival (smart bot) | 50–90% |
| Role "success" rate (score > 0) per role (smart bot) | 35–80% |
| Sanity | no NaN, all parameters in bounds |
