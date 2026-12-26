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

## 12. Playability remake: victory, doctrines, feedback, future history

### 12.1 Victory (`engine/victory.js`)
> **Superseded by section 19 (the future-history revision).** Kept as the record of the earlier design.

Every role has an objective made of conditions; each condition reports progress 0..1, a status text and whether it is met.
The game ends in VICTORY the moment all are met. Otherwise `judgeOutcome` grades the end (victory / major / minor /
stalemate / defeat) from overall progress, from being ousted or dispersed, and from which terminal ending arrived.

| Role | Objective | Conditions |
|---|---|---|
| Democracy | The Free World | stay in power · no authoritarian or totalitarian state left · world AI risk ≤ 45 |
| Authoritarian | The Sovereign Order | stay in power · sphere ≥ 35% of world GDP (8% for a non-major) · legitimacy ≥ 60 and unrest ≤ 30 |
| Totalitarian | The Puppet Master | stay in power · sphere ≥ 40% of world GDP (12% for a non-major) |
| Anarcho-liberal | The Open Frontier | stay in power · GDP ×3 · AI adoption 60% · four anarcho-liberal states |
| Corporation | Dominion | footprint 12% of world GDP · 1.5× the largest rival · captured governments rule 30% of world GDP |
| Movements | eight different ones | faith kept / heartland guarded / years of peace / open world / Mars Program / the pause / footholds and installed regimes / enemies delegitimized |

Sphere = the state itself + members of its bloc + client states. A state becomes a **client** when its dependence on a
patron reaches 100 (aid from autocracies, security pacts, loans), by sponsored coup, or by conquest; clients pay tribute
and are freed when their regime falls. A government is **captured** when a corporation's influence there reaches 60
(lobbying, media, social programs, the revolving door; large economies resist; influence decays 6 a year); a captured
government cannot regulate or expel its owner, pays rent, and drifts toward permissive AI policy.

Progress toward a world without autocracies counts every fallen regime in full and every standing one by half its
**fragility** (democracy support, missing legitimacy, unrest), so undermining a regime is visible before it falls.
Regime changes travel in **waves**: a liberation shakes every remaining autocracy; a fallen democracy makes the next
strongman thinkable.

### 12.2 Doctrines (`engine/doctrines.js`)
Three per role, chosen at the start, changeable after four years for 60 PP. A doctrine makes a family of actions
cheaper or stronger, unlocks actions nobody else has, and pays three milestones (+50 PP; +80 PP and +5% income;
+120 PP and +10% income).

- Democracy: Arsenal of Democracy · The Beacon · Aligned Abundance
- Authoritarian: Developmental State · Sphere of Influence · Fortress State
- Totalitarian: Glass Fortress · Puppet Master · War Machine
- Anarcho-liberal: Charter City · Accelerando · Neutral Broker
- Corporation: Platform Monopoly · Shadow Government · Frontier Lab
- Movement: The Multitude · Corridors of Power · Direct Action

### 12.3 Feedback (`engine/feedback.js`)
`performAction` returns, for the player, the chance it had, every before → after change it caused (toned good / bad
for that player), milestones reached and the change in objective progress. `endTurn` leaves `world.turnReport`: what the
season changed for the player, the income breakdown (base, tribute or rent, milestone bonus, standing costs), milestones
and objective progress. The browser shows a preview on hover, a result card after each action and a season report.

### 12.4 AI risk
Risk = the alignment debt of the ten riskiest actors, reduced by their own safety technologies and, in part, by the best
safety work anywhere (alignment research is published), scaled by how permissive the world's AI policy is, and reduced by
the standing treaty level that every signed AI treaty adds to.

### 12.5 Future history (`data/future_history.json`)
A second event pack loaded with `world_events.json`. Each event carries a `basis` line naming the real finding or
precedent it extrapolates, shown to the player. `follows: { event, withinYears, anywhere, otherwise }` chains events:
a follow-up is likely only after its precursor has fired. The CHRONICLE tab replays the history of the current world.

### 12.6 Testing
`node tools/victorytest.mjs [--seeds N] [--entities a,b] [--doctrine id] [--verbose]` plays every doctrine of the
given roles with a goal-seeking bot and prints verdict, condition progress, milestones and the actions used.

## 13. Historical asymmetry: why autocracies rot, and how the weak win

### 13.1 The weaknesses of autocracy (`engine/factions.js`)
An autocracy has no creed but survival, and rules through four interest groups: army, security services, oligarchs,
party apparatus (Praetorians, Janissaries, the nomenklatura, the 2023 Wagner mutiny).
- Every successful action feeds the group that carries it out (+4 strength). Groups skim income (0.11% per point of
  total strength) and blunt the actions they carry out (−0.4% effect per point of strength).
- A group above strength 60 with loyalty under 40 moves: mutiny, palace coup (clients lost), capital flight, paralysis.
- *Purge the Strongest Faction* cuts it down at the cost of competence (research penalty, a weaker army);
  *Share the Spoils* buys loyalty and feeds appetites.
- A succession crisis every 10–15 years: all loyalties −20, legitimacy −10.
- Performance legitimacy: growth under 3% pulls the legitimacy target down by up to 12; fast growth adds at most 4.
- Transactional clients: a patron with legitimacy under 40, or beaten in war within three years, loses clients (40%/yr each).
- Information problem: surveillance and repression make reports flatter; the ruler sees reported, not true, unrest and legitimacy.
- Research dilemma: copying a technology known elsewhere ×1.15; inventing at the frontier ×(0.55 + 0.5 × internet openness);
  each sanctioning state ×0.88; under sanctions 10% of each season's research leaves for the richest free sanctioner.

### 13.2 Dominoes
- The fall of an autocratic great power dissolves its bloc, frees its clients and shocks every remaining autocracy
  (legitimacy −15, unrest +12, democracy support +8 points).
- A great power beaten in war loses its bloc.
- Democratic great powers now win when no great power is an autocracy, autocracies are down to half their starting number
  and AI risk is at or below 45.

### 13.3 The weak
| Role | Victory | Doctrines |
|---|---|---|
| Small democracy | The Indispensable Ally: no autocratic great power · 80 contribution points · economy +50% | Indispensable Node · Frontline State · Sanctuary and Broker · The Spark |
| Small autocracy | The Second Chair: second (or first) by weight in its bloc · legitimacy ≥ 55 | Between Two Patrons · The Hermit's Bomb · Soldiers for Hire |
| Movement | its own objective, **or** a great power holds its creed for three years | (as before) plus Seek Sanctuary, Convert the Ruler, Volunteer Brigades for all |

Weight = military + 3% of GDP, own and clients'. Contribution comes from sanctions, export controls, aid, dissidents,
treaties, hosting bases, doctrine actions, joining wars and sitting at the victors' table.
- **Low profile**: a small state with two years without war, sanctions or hostile acts grows 0.6% a year faster.
- **Crisis windows**: a movement's actions in a country are multiplied (up to ×2.2) by unrest, war, mass unemployment
  and a regime change in the last two years.
- **Peace settlement**: states that joined the winning side get 40 PP, 12 contribution, legitimacy and growth; movements
  that sent volunteer brigades to the winner enter the defeated country (followers, legality, 50 PP).

## 14. The three ages: breach, world war, machine states

The vision is in `design/ESSENCE.md`. This section is how it is implemented.

### 14.1 Ages (`engine/conflict.js`, `epochOf`)
> **Superseded by section 19 (the future-history revision).** Kept as the record of the earlier design.


| Age | Begins when |
|---|---|
| I · The Long Boom | the game starts |
| II · The Breach | the first war a crisis opens, the first nuclear weapon used, or a world war |
| III · The Third Pole | the first state passes to machine rule |

### 14.2 Wars (`engine/conflict.js`)
> **How a war is fought and ended is now in section 19.3.** What starts a war is still as written here, with a reason recorded for each.


- **Flashpoints.** Each state has an ordered list of quarrels (`FLASHPOINTS`): China → Taiwan, Philippines, India, Vietnam; Russia → Ukraine, EU; North Korea → South Korea; Iran → Israel, Saudi Arabia; Pakistan ↔ India; and so on.
- **Internal crisis opens them.** `internalCrisisOf(country)` runs from 0 to 1 with low legitimacy (below 50) and high unrest (above 40). The yearly chance that a state opens its next quarrel is `era × (0.02 + 0.5 × crisis + 0.12 × tension/100)`. `era` is near zero for the first three years and reaches 1 by year eight.
- **Crisis, then decision.** A crisis is announced two seasons before the decision. War follows with chance `0.3 + 0.5 × crisis` (more with good odds, less with bad odds or a calm world); otherwise the state stands down, loses 4 legitimacy and rests that quarrel for four years.
- **Backers and belligerents.** A defender's bloc leader sends arms (6% of its army counts). A state that *enters* the war commits 30%. Great powers enter when their side is losing or a rival great power already has.
- **World war.** Great powers fighting on both sides of one war. Tension +20, world economy −3%, bloc members are pulled in. When it ends, the losers lose 12 legitimacy and shift 10 points toward the victor's ideology; every country shifts 3 points; regimes of the losing kind lose 5 legitimacy everywhere.
- **Nuclear use.** A nuclear belligerent whose morale is below 25 may strike (12% a year, more with Transparent Oceans or Launch on Inference, half under a treaty). The struck side, or a great power beside it, answers 60% of the time. A strike: −7% population, −20% economy, −15 infrastructure, +20 unrest for the victim; −15 legitimacy for the striker; tension +20. The eighth strike brings nuclear winter (−8% population and −22% economy everywhere).
- **Proliferation.** Threshold states (Iran, South Korea, Japan, Taiwan, Saudi Arabia, Ukraine, Turkey, Brazil, Egypt, Vietnam) break out at 1.5% a year, 12% when threatened, ×4 with Automated Weapons Design.
- **Drone warfare.** Once the drone age opens (AGI progress 55, or Open-Source Weapons / Garage Arsenals anywhere), a country with unrest of 60 or more suffers drone insurgency at 20% a year (not with Swarm Shield). In war, the weaker side with drone technology drains the stronger side's morale.
- **War and AI risk.** Each war adds 2.5 to the world's AI risk target, a world war 8 more: armies hand the decision loop to machines.

### 14.3 Machine states (`engine/machines.js`)

- **Emergence.** Possible once AGI progress is 70 and AI risk 30. The yearly chance for a country rises with AGI progress, risk, its AI adoption, an accelerating AI policy and low legitimacy; it falls with its safety technologies (÷ (1 + 0.12 × safety)), with the Off-Switch Grid (×0.3) and with every machine state that already exists.
- **Warning first.** A LOSS OF CONTROL WARNING comes four seasons before the takeover. The country can pull back: restraint, safety work, a calmer world, or the action *Restore Human Control*.
- **Dispositions.** *Guardian* (never attacks people, fights Sovereigns, grows 3% a year), *Sovereign* (attacks whoever it can beat, army +8% a year, population −3% a year), *Recluse* (fights only other machines). What a machine becomes depends on what it was built in: safety work and welfare favour a Guardian; surveillance, totalitarian rule and war favour a Sovereign.
- **War.** A machine that wins a war it started takes the country (same government, same name). A human state that defeats a machine state liberates it under the liberator's kind of government. Great powers go to war against Sovereigns on their own (30% a year when they can win).
- **Dominion.** Machine states holding 66% of the world economy end the game: *The Last Day* (Sovereigns lead), *The Garden* (Guardians lead), *The Silence* (Recluses lead).
- **The player's own state** passing to machine rule ends the game in defeat.

### 14.4 Victory after the reckoning (`engine/victory.js`)
> **Superseded by section 19 (the future-history revision).** Kept as the record of the earlier design.


- Holding every condition of the objective is `objectiveHeld`. Victory also needs the **reckoning**: machine states have existed for four years, or the year 2045 has come without one — and Sovereign machines hold less than 10% of the world economy. The same rule binds rivals.
- **Democracies share one objective** (`freePopulationShareOf`): 70% of humanity under elected government (62% for the lesser democracies, which also need 60 contribution points and 30% growth), AI risk at or below 45. Democratic great powers are allies, never rivals.
- **Turning points** (the five former world endings) each happen once and change the world instead of ending it: three states delegate to machines; a worldwide ban rolls the frontier back; the economy collapses by a fifth; three states are bought by their corporations; total surveillance secures the autocracies.

### 14.5 Three rules of scale (`engine/actions.js`)

- **Diminishing returns.** Each recent use of the same action on the same target lowers its effect: `1 / (1 + 0.35 × Σ 0.8^seasons_ago)`. One use last season leaves 78%; three recent uses leave about 59%. Research and regime transformation are exempt.
- **Size.** Changes to a society (legitimacy, unrest, politics, followers, dependence and the like) are scaled by `(mean GDP / country GDP)^0.2`, between 0.6 and 1.25. Money, armies and research are not scaled.
- **Leverage.** A lesser state using a covert, diplomatic or political action on a country at least three times its size gets ×1.6 effect on that target and +15 points of success chance.

### 14.6 Rivals (`engine/ai.js`, `engine/simulation.js`)

- A rival tries its five best options on a copy of the world and prefers the one that advances its own objective and sets the player's back (spoiling counts 1.5×).
- **Containment.** When the player has covered half the distance from the starting position to the objective (and at least 60%), the rivals are announced to close ranks and move every season instead of twice a year.

## 15. Decisions: the world addresses the player

Four agent playtests (USA, Singapore, OpenAI, Greenpeace; 44 seasons each) found the same thing: about one action
a season, a third to two thirds of seasons with nothing to react to, and everything hostile reported after the fact
with no reply. The answer is `engine/decisions.js`: the world puts questions to the player, each with two to four
priced answers. A question is answered during the season; left alone, it takes its default when the season ends.

| Kind | When | Answers |
|---|---|---|
| Hostile act | someone sanctions, hacks, subverts, regulates or bans you | absorb · answer in kind (25 PP) · take it to the world (12 PP, 55%, 75% for the smaller party against a great power) · settle quietly (20 PP, a three-year truce, sanctions lifted) |
| Crisis | a regime masses forces at a flashpoint | states: mediate, arm the target, encourage the aggressor · corporations: sell to both, lobby for restraint · movements: peace marches, relief · the target itself: mobilise, appeal, give ground. Each answer moves the odds of war, and the news says by how much when the crisis ends |
| Election | your free state votes in 4 or 2 seasons and the lead is under 8 points | campaign · deliver · discredit the challengers |
| Offer | about 40% of seasons without another question, and at the latest every third season | states: a corporation's tax holiday, a great power asking which side you are on, exiles asking asylum, mutual AI inspections · corporations: antitrust inquiry, defence contract, price war · movements: a quiet donor, a joint campaign, a ministry's warning |
| Threshold | once, when AGI progress reaches 100 | call for a pause · seize the moment · watch |

Rules that go with it:

- Hostility is continuous: an attacker pauses only when answered in kind (two seasons) or bound by a truce (years).
- Rival moves abroad are reported every season as one news line per rival.
- Income: every actor earns 10% more than before, and 30% more again for each doubling of its size since the start
  (economy, footprint or following), between ×0.7 and ×1.7.
- Free states (democracies and open havens) are rivals only of autocracies, unless openly hostile.
- The Revolving Door is open to every corporate doctrine; Shadow Government keeps its discount.
- The Beacon's milestone "a regime falls to a movement you backed" also counts an autocracy that turns democratic
  after three or more of your soft-power or dissident actions there.
- Balance after the playtests: cash in offers was cut by about 40%; the Revolving Door costs 60 PP (42 for Shadow
  Government) and succeeds about half as often in a great power; for the corporate objective captured governments
  must rule 16% of the world economy and no single one counts for more than 15%; Wagner needs three installed
  regimes; a governing party loses an election only when it trails by 3 to 8 points, the more the better its legitimacy.

## 16. Business climate, rivals and solidarity

**Business climate** (0–100, shown in DOMESTIC) is how a state treats private enterprise. It is what makes the
regimes differ in political economy:

| Regime | Starting point | What moves it |
|---|---|---|
| Anarcho-liberal | 85 | No tariffs, low taxes, light rules: the state lives by being open |
| Democracy | 62 | Voters push the government against business when unrest, inequality or unemployment are high (populism, up to −25) |
| Authoritarian | 50 | Business on a leash; state firms crowd it out |
| Totalitarian | 20 | Hardly any private business left |

Light AI rules and an open internet raise it; welfare (the tax burden), a large state sector, disorder and
sanctions lower it. Capital compares each country with the world average, weighted by economy: each point
above it adds 0.07% a year to the country's capital, each point below removes as much. An open climate also
raises inequality. Welfare above about half is ever harder to extend.

**Rivals** come from a table of real standing disputes (`REAL_WORLD_RIVALS` in `engine/rivalry.js`); a rival
drops out when it has fallen, is ruled by a machine, or has become a fellow free state. Camp and size are only
the fallback. Free states are never each other's rivals and do not strike each other.

**Solidarity**: a free state punishes whoever strikes a fellow free state, sends aid to one whose legitimacy
is below 50, and an attacker under a great democracy's sanctions is half as inclined to strike again.

**Corporate influence** diminishes with the level already held (gain × the share not yet held) and with the
size of the economy; large states shed it faster.

## 17. Focus trees: the course of one player

Doctrines were the same three choices for every state of a kind. A **focus tree** is written for one player — its
own problems in 2027, its own answers — and replaces the choice of a doctrine at the start (`engine/focuses.js`,
trees in `engine/focusTrees.js`). Every one of the 60 roles has a tree. The first nine (the United States, China,
Russia, Ukraine, Taiwan, Japan, Singapore, OpenAI and the Catholic Church) are written out in full in `focusTrees.js`;
the other 51 use the short form of `engine/focusTreeParts.js` (three problems, two answers each, three directions, one
long goal) and live in `focusTreesStates.js`, `focusTreesCorporations.js` and `focusTreesMovements.js`. Only the first
nine have been through a balance pass. Bots still play by doctrine.

| Row | What it holds | Time |
|---|---|---|
| 0 · Your problems | three situations the player really starts with | 2 seasons, free |
| 1 · Two answers to each | pairs that close each other for good | 5 seasons, 10–25 PP |
| 2 · Your direction | three courses that close each other; each adopts a doctrine | 6 seasons, 20 PP |
| 3 · The long goal | open once a direction is taken | 8 seasons, 30 PP |

(The first row, the problems, takes 3 seasons each.)

Rules:

- One focus of each tree is under way at a time (see 17.1 for the second tree). Starting another in the same tree
  abandons it: its seasons and its price are lost.
- The numbers in the tree files are written modestly and enlarged once when the trees are loaded
  (`strengthened` in `focusTreeParts.js`): one-time changes ×2, changes per season ×1.5, growth ×1.5, the share of
  power points ×2, the distance of a cost or effect factor from 1 ×1.5, chances ×2. The card and the engine use the
  enlarged numbers.
- A focus needs its parent (row 1), or any one of several parents (rows 2 and 3).
- What a completed focus leaves behind is applied by the engine exactly as the card says: one-time changes
  (legitimacy, army, welfare, research, tension …), lasting changes (growth per year, army per year, legitimacy or
  unrest per season, income), and cheaper, stronger or likelier actions. The card text is generated from the same numbers.
- A player with a tree has no doctrine until row 2, cannot change doctrine in STRATEGY, and has no doctrine
  milestones: the focuses stand in for them (+5% income per direction, +10% and 80 PP for the long goal).
- Only the player walks a tree. Other powers do not have focuses yet.
- `createGame(…, { withFocusTree: true })` starts a game with the tree; with `doctrineId` and no flag the game is
  the classic one, which is what the command-line playtests still use.
- `node tools/validate-focuses.mjs` checks every tree (unknown actions or doctrines, one-sided exclusions, effects
  an actor cannot have, focuses that do nothing) and plays each for twelve years with a simple bot.

The texts of the trees are a reading of each country, not a forecast, and are meant to be argued with and rewritten.

**Nuclear weapons and bots.** A state the player does not lead no longer chooses *Nuclear Strike* as a calculated
action (rivals used it in the second season against a player at war). Their nuclear use follows the rule of
desperation in `engine/conflict.js` only.

**Icons.** Every focus has an icon (`icon` on the focus, drawn by `focusIconSvg` in `art.js`): orange for a problem,
blue for an answer, gold for the long goal. A direction wears the icon of the doctrine it adopts.

**Balance.** `node tools/victorytest.mjs --focus --entities RUS,UKR` plays each direction of a tree with the
goal-seeking bot; without `--focus` the same roles play the classic doctrine, for comparison. First pass (three games
each): a tree adds roughly 10–20 points of objective progress. Three answers were retuned after it: Russia's
*War Economy* (was a sure win with the Nuclear Veto), Ukraine's *Land for Time* (cheap peace and growth; it now costs
legitimacy enough to bring a government down), Singapore's *Smart Nation* (cheap automation ousted the government).

### 17.1 The second tree: AI policy (`engine/focusTreesAiPolicy.js`)

Every player walks a second tree beside the tree of their own course, with its own focus under way. It asks what the
player does about AI itself. There is one tree for states, one for corporations and one for movements.

| Row | Question (states) | Opens with |
|---|---|---|
| 0 · The stance | who builds the machines: the state, the market, or nobody | the start |
| 1 · The compute | build it, license it, or borrow it | a technology (advanced semiconductors or scaling laws) |
| 2 · The work | automate everything, pay a dividend, or keep work a right | a technology (autonomous agents, code generation or long-horizon agents) |
| 3 · The switch | hold it, race, or put machines in the ministries | the Upheaval |
| 4 · The settlement | human primacy, partnership, or hand over the keys | the Threshold |

- Each row has three answers that close each other; a row needs any answer of the row above and its gate. So the
  tree lasts the whole game and research decides when it moves. Focuses take 5 to 8 seasons and cost 15 to 50 PP.
- Besides the effects of the first tree, an answer can leave a lasting factor (`lastingFactors`, read through
  `lastingFactorOf` in `world.js`): on research output, on growth from AI, on the risk of a machine takeover of the
  country, on the level alienation tends to. Corporations and movements have the research factor only.
- State: `actor.focus.aiPolicy = { currentId, seasonsDone, completed }`; what both trees leave behind is kept
  together in `actor.focus.modifiers`. A game saved before the second tree existed gets an empty one.
- `listFocuses`, `currentFocusOf` and `abandonFocus` take the track (`'course'` or `'aiPolicy'`); `advanceFocus`
  returns the list of focuses completed in the season.

## 18. What the numbers mean

Every number the player sees has one definition, in `engine/terms.js`: what it stands for, its scale, what raises it,
what lowers it, and what the simulation does with it. The texts are written from the code of the simulation, so a rule
that changes there has to be followed in that file.

The interface reads the same table: the hover text on a number (top line, DOMESTIC board, column titles of the LEDGER)
and the page WHAT THE NUMBERS MEAN in the ledger. The ledger ranks by any column on a click on its title.

Defined so far: world AI risk, world tension, leading capability, AI capability present in a country, compute access,
trade dependence, alienation, tradition, legitimacy, unrest, AI policy, surveillance,
AI adoption, unemployment, GDP, power points, footprint, followers.

## 19. The future-history revision

The plan and its reasons are in `design/REVISION_PLAN.md`. This section is what the engine does now. Where it differs
from an earlier section, this one holds. Checked by `node tools/historytest.mjs --seeds 20`.

### 19.1 Nothing is won; the world ends in a finale (`engine/history.js`)

- The game runs from 2027 to 2055 at the latest (112 seasons). It can end earlier in ruin or under machines.
- **Three ages.** I The Long Boom; II The Upheaval; III The Reckoning. The Upheaval begins with the first of its three
  events; the Reckoning begins when the first state passes to machine rule.
- **Three events inside the Upheaval**, each begun by the state of the world, not by the calendar:
  the *Displacement* (machines do a fifth of the work of the great economies, or their unemployment reaches 9%),
  the *Breach* (the first war from a crisis, a nuclear weapon used, or a world war),
  the *Threshold* (somebody builds a system that improves itself: capability 100).
- **The Threshold is the mark at which AI starts to be uncontrollable.** No state is taken over before it. World AI risk
  counts for half before it, and for more each year after it (up to +50% after five years).
- **Seven forks** (`forksOf`): race or restraint; the chip strait; what governments do when work disappears; whether
  the great powers fight; who holds the threshold; how much states hand to their machines; what people do about the
  machine states. Each has a leaning while open and a branch once decided.
- **Nine finales** (`finaleIdOf`, `concludeWorld`): The Last Day, The Garden, The Silence (machines hold most of the
  world: Sovereigns, Guardians, Recluses), The Ruin, The Accord, The Company World, The Glass World, The Free World,
  The Divided World. The world ends early in ruin (8 nuclear strikes, population under 75%, or the world economy under
  55% of its peak) or when machine states have held 66% of the world economy for five years.
- **Objectives are motives.** The objective of a role (`engine/victory.js`) drives the computer-played actors and is
  shown to the player as "what your side wants". It does not end the game and is not scored. The player's game ends
  only when the role is destroyed (government fallen, movement scattered, country taken by machines); the player can
  then watch the world to its finale (`continueWithoutPlayer`).
- **The player's part** (`playerPartOf`): at the end, for each fork, the way the player's own acts pushed most, set
  beside the way the world went, and the player's gravest acts by year.

### 19.2 Capability is local (`engine/capability.js`)

- There is no world AGI progress that acts on everyone. Each actor has a capability 0–100 from its own technologies;
  100 only with a self-improving system.
- The capability **present in a country** is the best of: its own, that of corporations at work there, its patron's
  (×0.8), its bloc's (×0.75), and what has been published.
- Frontier research is slowed on the cost side: the cost of a frontier technology is divided by the frontier pace
  (0.42 at rest, faster in an open race). Research actions and overflow obey the same cost.
- A state is taken over by its machines (`engine/machines.js`) according to the capability at work **in it** (from 70),
  how much of the state runs on AI, how hard AI is pushed, the weakness of its government, world AI risk, and
  alienation; safety research protects. Each takeover makes the next less likely (lessons learned).

### 19.3 War (`engine/politics.js`, `engine/conflict.js`, `engine/actions.js`)

- **Every war has a reason**, recorded when it starts. Computer-played states declare war only where a quarrel exists.
- **Morale decides.** Each side has morale 0–100. What moves it is named and kept on the war (`war.moraleCauses`,
  points a year): the length of the war, how the fighting goes (strength compared), embargo, unrest at home, loans,
  a people that no longer cares.
- **Below 30 a side is at the breaking edge**: each year it may collapse, the more likely the lower its morale; it may
  sue for peace; the player is asked (fight on / sue for peace / mobilise).
- **Three ways for a third party to take part** (states, corporations and movements alike; the target is one of the two
  belligerents): *embargo* (20 PP), *lend-lease* (40 PP; the lender is repaid first, 1.5-fold, from reparations),
  *direct support* (60 PP; entering the war).
- **Three endings**: *unconditional capitulation* (reparations of 30% of income for 8 years, and the regime is
  changed); *reparations* (20% for 5 years, and the regime loses legitimacy); *ceasefire* (nothing is paid; only when
  both sides are between 30 and 60 morale after three years, or by agreement).
- At most two world wars in a history, twelve years apart. A maker of a tenth of the world's chips is a prize.

### 19.4 Economy and society (`engine/economy.js`, `engine/simulation.js`)

- **AI use** of a country = adoption × capability present / 100. It adds to **growth** every year (up to 9% a year at
  full use, on 1.5% ordinary growth), so the effect is persistent and compounds.
- **The cap is compute.** Chips are made in few places (Taiwan 55%, South Korea 17%, United States 12%, China 8%,
  Japan 5%, Europe 3%). War, blockade or embargo on a maker cuts the supply of everyone it serves; adoption and growth
  from AI are scaled by compute access.
- **Trade.** A country that uses AI less than the world loses its comparative advantage: its income from trade falls
  with the gap and with its dependence on trade.
- **Refusal.** A country may make itself self-sufficient: it loses the trade it had, runs a full-spectrum economy at a
  cost that fades over twelve years, and no longer depends on the chip makers. It grows more slowly for good.
- **Alienation** grows where machines do the work and decide, and falls with tradition, shared income and restraint.
  It makes people indifferent in war and makes a machine takeover easier. Refusal avoids it.
- Capital is a level: it follows the business climate relative to where the country started, within 0.6–1.6.

### 19.5 The cost of an action follows the size of its target (`engine/actions.js`)

For an action on another country the listed cost is multiplied by `clamp(0.5 + 3 × sqrt(target GDP / world GDP), 0.5, 2)`:
half for the smallest countries, twice for the largest. The country panel shows the factor.

### 19.6 Why (`engine/simulation.js`, `engine/terms.js`)

The simulation records what moved each number in the last season: for each country growth, unrest and legitimacy
(`country.causes`), for the world AI risk and tension (`world.globals.causes`), for each war the morale of both sides.
The interface shows them: "why:" on a change in the season report, the hover text of a number on the DOMESTIC board
and of the top line, the war strip and ACTIVE CONFLICTS.

### 19.7 Interface (`main.js`)

Six tags, each with its own actions (`placeOfAction`). The tags sit under a strip that holds nothing to click, so that
the pointer does not bring down the menu bar of macOS.

| Tag | Shows | Actions done there |
|---|---|---|
| EARTH | The globe; WHERE THE WORLD STANDS (the age, the three events, how the world would end today, the seven forks) | On another country (click it), in a war, and on the world stage (treaties, summits) |
| STRATEGY | Two pages: the two focus trees side by side with the card of the selected focus; what your side wants, reach, turning points, standing, doctrine | Focuses, doctrine |
| DOMESTIC | The player's own country or organisation. Clicking one's own country on the globe opens it | The buttons sit under the numbers they change: the regime, society, economy, army, standing policies |
| TECH | The technology tree, from left to right, and a panel with the technology in view | Research, and the actions on research and AI |
| LEDGER | Every country, corporation and movement | A row opens the entry with what can be done to it (a corporation or movement at home is regulated, nationalized or banned from here) |
| CHRONICLE | The history; a second page lists every act of the last seasons | — |

- A greyed action stands in the place where it will appear; its hover text says what would unlock it.
- **Each tag fits one screen** on a desktop window. DOMESTIC and the second page of STRATEGY are packed into
  blocks that stand side by side (`packIntoBlocks`), with every number on one line. The LEDGER scrolls its table under
  a fixed header. The CHRONICLE is a log and grows.
- **The technology tree runs from left to right** (`techTree.js`): a column for each tier, a row for each line of
  work. The tree is read from one technology, the one clicked, else the one in research, else the cheapest that can be
  begun. The view is centred on it; the way to it is drawn in gold (walked parts in green), what it opens in blue.
  Other lines are drawn faintly, and only from one tier to the next. The panel beside the tree shows that technology:
  the research button first, then the technologies still to be researched on the way, in order, then what it leads to.
  The wheel moves along the tree; Ctrl and the wheel zoom; a double click begins a technology that can be begun.
- "Income" is called what it is: power points every season.
- **A technology says what it leads to** (`engine/techLeads.js`): the technologies it opens, the player's AI capability
  with it, and each rule of the simulation that names it (actions it opens, what it does in war, to the risk of a
  takeover, to nuclear use). The season report repeats it when the technology is acquired.
- In the guided first game the few actions there are stay together on the globe; the boards take over when it ends.
- Ending: the finale and the seven forks first, then the player's part.

### 19.8 Targets (`tools/historytest.mjs`, 20 worlds without a player)

| Check | Needs | Last run |
|---|---|---|
| Threshold in 2036–2044 | 16 of 20 | 18 |
| First machine state within 6 years of the Threshold | 14 of 20 | 16 |
| Ends in a named finale by 2055 | 20 of 20 | 20 |
| A strait war breaks out | 12 of 20 | 14 |
| At most two world wars | 20 of 20 | 20 (mean 0.8) |
| No war without a reason | 20 of 20 | 20 |
| World economy under 12-fold | 20 of 20 | 20 (mean 3.5-fold) |
| No finale in more than 40% of worlds | — | the most common in 7 |
| At least 4 different finales | 4 | 6 |
| World growth in the first five years | 4–9% a year | 4.4% |

## 20. The open game: causes (`engine/causes.js`)

A role has a tradition: its objective (`evaluateObjective`). The computer follows it when it plays a role. The player is
not bound to it. On the second page of STRATEGY the player declares a **cause**, whatever their role, and may change it
at any time; it costs nothing and the chronicle keeps it.

| Cause | Read from |
|---|---|
| Human hands | economy under machine rule, world AI risk, strength of the AI treaties |
| A free world | people under governments they can remove |
| Stop at the threshold | how far the world pushes AI, treaties, AI risk |
| The machine age, for everyone | work done by AI, unemployment, alienation |
| Keep the old ways | tradition, alienation |
| No great war | tension, world wars, nuclear strikes |
| Order | people under governments they cannot remove, surveillance there |
| The company world | economy under governments held by corporations |
| Hand it over | economy under machines that care for people |
| The tradition of your role | the objective of the role |

- A cause has no finish line. Each number is shown as it is now and as it was in 2027 (`world.causeStartNumbers`), green
  when it has moved the cause's way; `holds` says whether the world, as it stands, is the world the cause wants.
- The ending tells the finale of the world, then the player's cause, whether it holds, and its numbers.
- The change of the role's objective after an action is reported only to a player who took the tradition as their cause.
- The long goal of a focus tree opens once a direction is taken; it no longer waits for the objective of the role.
- So that a corporation can work against the risk of its own trade: the action **Bind Your Own Models** (30 PP, world
  AI risk −2).
