# The Last Day of AIs — Game Systems (v3)

This document says what the game is and how its rules work. The engine in `engine/` implements it. Where this text and
the code disagree, the code is right, and this text is corrected. The checks are `tools/historytest.mjs` (19.8),
`tools/playtest.mjs` (10), `tools/validate-focuses.mjs` (17) and `tools/validate-events.mjs` (8).

## 0. What the game is

- **The end of the world is the point of the game.** The player lives through the showdown of the AI future from
  2027. The world passes through stages and ends only when everyone stops together (THE LAST DAY OF AIs) or humanity
  is destroyed (19.1). Nothing is won and nothing is lost: the
  game has no victory conditions and passes no verdict on the player.
- **The game is open.** Every role has a tradition, its objective: what the computer works for when it plays that role.
  The player is not bound to it, and may declare any cause, whatever the role (20).
- **Three ages:** I The Long Boom, II The Upheaval, III The Reckoning. The Threshold is an event inside the Upheaval: the
  mark at which AI starts to slip out of control and the risks count in full (19.10).
- **AI capability belongs to each actor**, not to the world (19.2). **A treaty binds those who sign it**, and nobody
  else (19.11).
- **Five moments stop the game** on a page of their own (19.9). **The ending has three pages** (19.13).
- Sections 1–16 describe the simulation as it was first built, corrected where it has changed. Where a later section
  differs from an earlier one, the later one holds. A superseded part says where its rule now lives.

## 1. Principles

1. **No hard-coded events.** Nothing happens because the calendar says so. Every event has *tech drivers*:
   the technologies present in a country (or held by an actor) give the event its probability.
   World conditions (unemployment, unrest, tradition, …) scale that probability up or down.
2. **Events change parameters.** An event is a set of declarative parameter changes — never a scripted story branch.
3. **Values, not scripts.** Every actor (state, corporation, non-state actor) has a value profile.
   The behaviour of the computer-played actors and the "policy divergence" between ideologies come from those values.
4. **AI is the ghost.** AI capability spreads through research, trade and theft. It raises output, but it displaces labour,
   concentrates wealth and erodes tradition and the social hierarchy. The tribulations that follow change regimes.
5. **The player is busy.** Every season the player has enough Power Points (PP) for a few meaningful actions,
   standing policies that cost PP every season, a research queue, two focus trees and the questions the world asks.

## 2. Time and entities

- One turn is one season, four to a year. The game runs from 2027 with no last year, until the world settles in the
  treaty or in the end of humanity (19.1). A rate given "a year" in this document is applied a quarter at a time, each season.
- **States** (30 countries: 4 great powers, 24 lesser states, 2 havens): ruled by one political ideology — democracy,
  authoritarian, totalitarian, anarcho-liberal.
- **Corporations** (22 large technology firms): footprint = market share × GDP of each country they operate in.
- **Non-state actors** (8 movements): followers per country; each has an agenda (stance on AI, preferred ideology,
  tradition, violence).
- These are the 60 roles. The player takes one; the computer plays all the others with the same decision system.

## 3. Country parameters

| Parameter | Range | Meaning |
| --- | --- | --- |
| `population` | M | From UN projections (`data/population.json`) |
| `infrastructure` | 0–100 | Physical & digital capital |
| `literacy` | 0–1 | Education; drives research and re-absorption of displaced workers |
| `internetOpenness` | 0.02–1 | Policy. Raises GDP and foreign influence; lowers control |
| `aiAdoption` | 0–0.98 | Share of the economy automated |
| `aiPolicy` | −1…+1 | Policy. −1 = restrict AI, +1 = accelerate |
| `welfare` | 0–1 | Policy. Redistribution / UBI; costs PP each season |
| `surveillance` | 0–100 | Policy. State control capacity; costs PP each season |
| `unemployment` | 0–1 | Natural rate + displaced-worker pool |
| `inequality` | 0–1 | Gini-like |
| `tradition` | 0–100 | Strength of traditional social fabric and hierarchy (family, faith, class, elders) |
| `alienation` | 0–100 | How far people no longer care who governs them (19.4) |
| `legitimacy` | 0–100 | Acceptance of the ruling regime |
| `unrest` | 0–100 | Street pressure; drives revolutions |
| `military` | index | Military strength |
| `gdp` | $B | Derived each season |
| `politics` | shares | democracy / authoritarian / totalitarian / alib — sums to 1 |
| `followers` | shares | Per non-state actor, fraction of population (independent of politics) |
| `regime` | ideology | Ruling ideology |
| `bloc` | country | Bloc leader (USA, CHN, EU, IND or none) |
| `machineWarning`, `machineRule` | — | A loss-of-control warning; machine rule with its disposition and name (14.3) |

World parameters (`world.globals`): `agiProgress` (the highest capability any actor has reached, 0–100; it never falls
and keeps its old name for saves and events), `aiRisk` (0–100), `globalTension` (0–100), `treatyMembers` (the members
of the AI Safety Treaty) and `treatyLevel` (the share of the world's AI capability held by members),
`leaderId` (the most capable actor) and `publicCapability` (what has been published).

## 4. Turn order (`endTurn` in `engine/simulation.js`)

The player acts during the season: actions, focuses, answers to questions. Then the season is advanced:

1. Questions the player left unanswered take their default.
2. Computer-played actors act, in a random order: each once a year in its own season, the player's rivals twice a year.
   Machine states do not act; they follow their own rules (14.3).
3. Research advances; technologies spread (open source, trade, espionage).
4. Economy and society of every country; ideologies drift; regimes change.
5. Wars are fought; crises open quarrels; machine states (warnings, takeovers, their wars, the Last Years).
6. Dependence and corporate influence fade; factions and standing arrangements.
7. World aggregates: who signs and who leaves the AI Safety Treaty, the treaty level, world AI risk, world tension (19.11).
8. Events roll (tech drivers × conditions); effects apply.
9. The course of the world: the events of the Upheaval, the forks, the Ruin (19.1).
10. The calendar moves; income is paid; the Threshold is announced; the season's questions are raised; focuses advance;
    the season report is made.
11. Market shares and followers are scaled back within the whole country; after the last season the world ends in its
    finale; the numbers of the player's cause are recorded.

## 5. Core formulas

All constants live in `engine/simulation.js`, `engine/politics.js`, `engine/economy.js` and `engine/actions.js`.
The formulas of this section are the first, base design; 19.2–19.4 changed how capability, growth and AI use work.

**AI adoption.** `capability` = automation weight of the techs present in the country
(own techs + techs of corporations with ≥1% market share there).
`adoptionTarget = (0.02 + 0.0068 × capability) × (1 + 0.45 × aiPolicy) × √(infrastructure/100)`, capped at 0.95.
Adoption moves 10% toward a higher target (4% toward a lower one) each year. Actions and events that add adoption
(data centers, AI companions, breakthroughs) go through the same displacement and inequality channel.

**Displacement.** Each step of adoption displaces `(0.8 + displacementBoost) × ΔaiAdoption` of the workforce
(labour-replacement techs raise the boost). Displaced workers are re-absorbed each year at
`(0.05 + 0.12 × literacy² + 0.08 × welfare) × (1 − 0.6 × displacementBoost) × (1 − 0.5 × aiAdoption)` —
when most work is automated there are few jobs left to absorb anyone. `unemployment = naturalRate + displacedPool`.

**Inequality** rises with `0.4 × ΔaiAdoption × (1 − welfare)`; welfare above 0.25 pulls it down.

**Tradition.** `erosion = (2.0 × aiAdoption + 0.9 × internetOpenness × (1 + mediaPower/20)) × (1 − protection) × tradition/60`;
`renewal = 1.2 × religiousFollowers × (1 − aiAdoption/2)`. Restrictive AI policy and culture-preserving techs protect it.
Erosion creates **anomie**: unrest, religious revival, and militant recruitment where militants already have a foothold.

**Unrest target** = `(10 + 100 × (1.5 × (unemployment − 0.03)⁺ + 0.6 × (inequality − 0.25)⁺ + 0.35 × (1 − legitimacy/100))
+ 3 × erosion + 25 × warExhaustion + repressionDebt) × (1 − effectiveSurveillance/200) − 12 × welfare`; unrest moves 35% toward it.
Every crackdown adds 5 to the **repression debt**, which decays 12% a year: quiet now, resentment later.

**Legitimacy** is earned, not accumulated. Each year it moves 20% toward a target set by fundamentals:
`15 + 40 × support-of-ruling-ideology + growth − joblessness (scaled by what the regime's people expect) − inequality + welfare − unrest`,
minus repression in free societies, plus propaganda and surveillance in autocracies. Actions and events swing it temporarily.

**GDP** = `gdp₀ × population/population₀ × productivity/productivity₀ × techs × shocks × sanctions × war`, with
`productivity = (infrastructure/100)^0.6 × literacy^1.5 × (0.6 + 0.4 × internetOpenness) × (1 + 0.8 × aiAdoption) × (1 − 0.4 × unrest/100)`.

**Power Points.**
- State: `(70 + 20 × log10(gdp)) × regimeEfficiency × (0.6 + 0.4 × legitimacy/100)` − standing costs
  (`welfare × 40 × (1 − welfareEfficiency) + surveillance × 0.15`).
- Corporation: `50 + 25 × log10(footprint)`. Non-state actor: `45 + 22 × log10(1 + followerEconomy)`.
- Unspent PP carries over (up to three years of income). Repeating an action in one season costs +75% each time;
  each standing policy can change once per season.

**Research.** Output grows with GDP (states), footprint (corporations) or follower economy (movements). It bends at
3 000 points a year and never passes 6 000. Export controls and cyber operations suppress a target's output (capped at −60%).
Techs diffuse by holder share, age and openness; progress on a project that arrives by leak or theft carries over.
Frontier technologies cost more the slower the frontier moves (19.2); members of the AI Safety Treaty may not research its banned technologies (19.11).

**World.** The highest capability reached never falls. World AI risk is read from the risk the ten riskiest actors'
own systems carry (19.11). Tension reverts toward `25 + 10 × wars`, and 25 more during a world war; each new
provocation in a tense world matters less.

## 6. Regime change

- **Elections** (democracy, alib), every four years: an ideology leading the ruling one by 3 points takes power.
  Populism (`0.09 × (unemployment − 0.06)` per year toward authoritarianism) makes "democracy → strongman by the ballot" real.
- **Revolution**: `sigmoid((unrest − 55 − min(30, 0.3 × effectiveSurveillance)) / 8) × (1 − legitimacy/100) × 0.35` per year;
  the strongest opposition takes power. Incited uprisings and color revolutions add a bonus that grows with unrest, and
  only install the ideology their backers fight for (if it has ≥15% support) — otherwise they fail.
- **Honeymoon**: no revolution can succeed within 3 years of a regime change; new regimes start at legitimacy ≥ 50.
- **Coups** in failing states (legitimacy < 25; totalitarian states only below 18).
- **Consolidation and thaw** (computer-played states only): a surveillance state hardens into totalitarianism; a
  loosening one thaws. A player decides these themselves ("Seize Total Control", "Democratic Opening", "Controlled
  Thaw"); their values change with the regime.
- **Pluralism**: opinion slowly relaxes toward diversity (slower under surveillance) — no ideology ever owns everyone,
  and converting the last holdouts is harder than persuading the undecided.
- **Wars** are decisive when one side dominates; a victor over a minor state imposes its ideology and bloc.
  Belligerents can sue for peace.
- A **state player whose regime falls is ousted**: the role ends (YOUR GOVERNMENT FELL), and the player may see how the
  world ends (19.1).

## 7. Actions

All actions are data (`engine/actions.js`): cost, target type, availability (role, regime, techs), success chance and
effects. Effects are declarative so the computer can evaluate them. Policy actions change standing policies that cost PP
every season. Every action except research spending and changes of regime does less when it is repeated (14.5). The
cost of an action on another country follows the size of that country (19.5). An action that cannot be used yet stands
greyed in its place and says in words what it needs.

**Strength is earned, not bought.** An action whose effect lasts must have a precondition in the world, not only a price:

- *Go Self-Sufficient* needs a home market (100 million people and 3% of the world economy), an industry that can build
  anything (Supply Chain Sovereignty or Robotic Foundation Models) and chips of its own (a chip maker, or Advanced
  Semiconductor Design). It costs `40 + 20 × sqrt(GDP / 1000)` PP (about 145 for the United States, 80 for India); see 19.4.
- *Open the Internet* cannot take openness beyond what the network reaches: `infrastructure / 100 + 0.1`. In an
  autocracy each step costs unrest (6), legitimacy (4) and a pull toward democracy, scaled by `1 − surveillance / 200`.
- *Open-Source a Model* is once per model: only when the corporation's capability is above what it last released.
- *Host Allied Bases* is once per bloc leader, and the garrison is a tenth of the leader's forces, at most 8.

`tools/actionstrength.mjs` measures every action against an untouched copy of the world (common random numbers, the
player otherwise passive): the difference right after the action and some seasons later, per 100 PP. Use it before and
after a change to the actions. The world is chaotic, so read only differences larger than twice their standard error.

## 8. Events

Events are data (`data/world_events.json` and `data/future_history.json`, 183 events in all), with this schema:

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
- **Categories**: `breakthrough`, `tribulation`, `politics`, `security`, `economy`, `culture`, `terminal`. The five
  `terminal` events are **turning points** (14.4): each happens once and changes the world; none ends it.
- **Each event fires at most twice a game, and at most once for one country, corporation or movement**
  (`world.eventFirings`, rebuilt from the record for older saves). A country or actor event that raises AI adoption,
  AI policy or world AI risk may fire up to four times a game (`MAXIMUM_FIRINGS_PER_GAME_OF_AI_DRIFT`), still once per
  target, so the machines keep spreading through the stories. The stories written for the machine states keep the
  limit of two.
- **Machine states and events**: a country under machine rule draws only the events written for its disposition
  (`machineDisposition`); every other country event passes it by. From the first machine state on, the older country
  and actor events fire at one tenth of their chance (`EARLIER_STORY_FACTOR_IN_RECKONING`); world events and turning
  points keep theirs. The stories of the Reckoning are in 19.12.

## 9. Values

Every actor has value weights over indicators measured relative to the start (`engine/values.js`). The computer weighs
its options by them, and the bot tests of 10 measure by them; the player is never scored.
- **Democracy**: legitimacy, liberty (openness, low surveillance), prosperity, employment, equality, democratic reach.
- **Authoritarian**: stability, control, growth, sovereignty (military, bloc), legitimacy.
- **Totalitarian**: control, ideological purity, military, bloc, low openness.
- **Anarcho-liberal**: openness, growth, AI acceleration, minimal state.
- **Corporation**: footprint (revenue), countries present, techs, global AI adoption, low regulation.
- **Non-state actor**: global followers, countries where followers > 15%, agenda alignment of the world (e.g. AI policy).

## 10. Playability targets (checked by `tools/playtest.mjs`)

These measure the simulation with bots; they say nothing to the player.

| Metric | Target |
| --- | --- |
| Player actions per season (smart bot) | 3–7 |
| Seasons with zero affordable actions | < 10% |
| PP spent / PP earned | > 75% |
| Distinct action types used per game | ≥ 6; top action < 35% of all actions |
| Regime changes per game (world) | 3–12 |
| Countries ending under a new ideology | 3–12 |
| Wars started per game | 0.5–4 |
| Largest regime share of countries at end | ≤ 70% |
| World mean AI adoption at end | ≥ 0.40 |
| Peak world mean unemployment | 8–25% |
| Events per season (world) | 3–9 |
| Tribulation events per game (world) | 30–120 |
| Events touching the player per game | 6–30 |
| Distinct events per game | ≥ 20; top event ≤ 12% of fired |
| Policy divergence (between-ideology / within-ideology distance) | ≥ 1.5 |
| Smart bot ahead of random bot on its values (paired seeds) | ≥ 70% per role |
| State role still standing at the end (smart bot) | 50–90% |
| Smart bot still standing and in the top half of its peers* per role | 35–80% |
| Sanity | no NaN, all parameters in bounds |

\* Peers: all corporations, all movements, or the states of the same family (free societies vs autocracies).

## 11. How playability is tested

1. **Statistical playtests** — `node tools/playtest.mjs --seeds 8` plays every role with a smart bot (the values-driven AI with
   little noise), a random bot and a passive bot on the same seeds, and writes `playtests/latest.md`.
2. **Agent playtests** — AI agents play a role through the text interface (`node tools/play.mjs`) like a human would and
   report on clarity, agency, pacing, theme and bugs. Their reports drove the second round of changes: invisible hostile
   actions, export-control spam, research wiped by leaks, legitimacy creeping to 100, runaway corporate shares, uprisings
   installing the wrong ideology, wars that never ended, and computer players banning peaceful movements.
3. **Event catalog** — `node tools/validate-events.mjs` checks every event against the schema.
4. **Histories** — `node tools/historytest.mjs --seeds 20` runs 20 worlds without a player until they settle, or to 2150 (`--last-year`) (19.8).
5. **Focus trees** — `node tools/validate-focuses.mjs` checks every tree and plays it with a simple bot (17).

## 12. Objectives, doctrines, feedback, future history

### 12.1 Objectives are traditions (`engine/victory.js`)

> **Changed.** There are no victory conditions and no verdicts any more: `judgeOutcome`, `terminalOutcomeFor` and
> `VERDICT_TITLES` are gone, and the game ends only in a finale of the world (19.1). The file keeps its old name.

Every role has an objective made of conditions; each condition reports progress 0..1 and a status text. The objective
is the **tradition of the role**: the computer works for it when it plays the role, and the player may take it as a
cause (20). It never ends the game. The traditions are: THE FREE WORLD (democracies), THE SOVEREIGN ORDER
(authoritarian great powers), THE PUPPET THRONE (totalitarian), THE INDISPENSABLE ALLY (lesser democracies), THE
SECOND CHAIR (lesser autocracies), THE OPEN HAVEN (anarcho-liberal states), THE LONG GAME (corporations), and one for each movement (DIGNITAS HUMANA, THE UMMAH ENDURES, THE MIDDLE WAY, THE OPEN WORLD,
LEAVE THE CRADLE, THE GREAT PAUSE, KINGMAKERS, THE LONG WAR). A movement's tradition is also complete when a great power
holds its creed for five years while its own objective is at least half done.

The same file defines the relations the simulation uses. Sphere = the state itself + members of its bloc + client
states. A state becomes a **client** when its dependence on a patron reaches 100 (aid from autocracies, security pacts,
loans), by sponsored coup, or by conquest; clients pay tribute and are freed when their regime falls. A government is
**captured** when a corporation's influence there reaches 60 (lobbying, media, social programs, the revolving door);
a captured government cannot regulate or expel its owner, pays rent, and drifts toward permissive AI policy. How
influence is gained and how it fades is in 16. Regime changes travel in **waves**: a liberation shakes every remaining
autocracy; a fallen democracy makes the next strongman thinkable.

### 12.2 Doctrines (`engine/doctrines.js`)
Three per role. A doctrine makes a family of actions cheaper or stronger, unlocks actions nobody else has, and pays
three milestones (+50 PP; +80 PP and +5% income; +120 PP and +10% income). A player with focus trees adopts a doctrine
with the direction of the course tree (17), has none before it, and has no doctrine milestones. The computer-played
actors play by doctrine; in the classic game without trees the doctrine is chosen at the start and can be changed after
four years for 60 PP.

- Democracy: Arsenal of Democracy · The Beacon · Aligned Abundance
- Authoritarian: Developmental State · Sphere of Influence · Fortress State
- Totalitarian: Glass Fortress · Puppet Master · War Machine
- Anarcho-liberal: Charter City · Accelerando · Neutral Broker
- Corporation: Platform Monopoly · Shadow Government · Frontier Lab
- Movement: The Multitude · Corridors of Power · Direct Action

### 12.3 Feedback (`engine/feedback.js`)
`performAction` returns, for the player, the chance it had and every before → after change it caused (toned good / bad
for that player). The result card leads with the changes to the world (AI risk, treaty strength, tension), shows three
lines and folds the rest. The change in the role's tradition is told only to a player whose cause is that tradition.
`endTurn` leaves `world.turnReport`: what the season changed for the player, the income breakdown (base, tribute or
rent, milestone bonus, standing costs) and the focuses completed. The browser shows a preview on hover, a result card
after each action and a season report (19.7).

### 12.4 AI risk
> **Superseded by 19.11.** Treaties no longer add to one level that lowers everyone's risk.

### 12.5 Future history (`data/future_history.json`)
A second event pack loaded with `world_events.json`. Each event carries a `basis` line naming the real finding or
precedent it extrapolates, shown to the player. `follows: { event, withinYears, anywhere, otherwise }` chains events:
a follow-up is likely only after its precursor has fired. The CHRONICLE tab replays the history of the current world.
The pack holds the stories of the Reckoning (19.12).

### 12.6 Testing objectives
`node tools/victorytest.mjs [--seeds N] [--entities a,b] [--doctrine id] [--focus] [--verbose]` plays every doctrine (or
with `--focus` every direction of the focus tree) of the given roles with a bot that works for the role's objective,
and prints the finale each game ended in, or how the role ended, with the progress of the objective, the milestones and
the actions used.

## 13. Historical asymmetry: why autocracies rot, and how the weak hold on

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

### 13.3 The weak
| Role | Tradition | Doctrines |
|---|---|---|
| Small democracy | The Indispensable Ally | Indispensable Node · Frontline State · Sanctuary and Broker · The Spark |
| Small autocracy | The Second Chair | Between Two Patrons · The Hermit's Bomb · Soldiers for Hire |
| Movement | its own (12.1) | (as before) plus Seek Sanctuary, Convert the Ruler, Volunteer Brigades for all |

Weight = military + 3% of GDP, own and clients'. Contribution comes from sanctions, export controls, aid, dissidents,
treaties, hosting bases, doctrine actions, joining wars and sitting at the victors' table.
- **Low profile**: a small state with two years without war, sanctions or hostile acts grows 0.6% a year faster.
- **Crisis windows**: a movement's actions in a country are multiplied (up to ×2.2) by unrest, war, mass unemployment
  and a regime change in the last two years.
- **Peace settlement**: states that joined the winning side get 40 PP, 12 contribution, legitimacy and growth; movements
  that sent volunteer brigades to the winner enter the defeated country (followers, legality, 50 PP); a corporation that
  backed the winner takes 8 points of the loser's market, up to its cap of 25% there (+50 PP).

## 14. Wars and machine states

The vision is in `design/ESSENCE.md`. This section is how it is implemented.

### 14.1 Ages
> **Superseded by 19.1.** The ages are I The Long Boom, II The Upheaval and III The Reckoning. "The Breach" is now one
> of the three events of the Upheaval, and "The Third Pole" is the first machine state, which opens the Reckoning.

### 14.2 Wars (`engine/conflict.js`)
> **How a war is fought and ended is in 19.3.** What starts a war is as written here, with a reason recorded for each.

- **Flashpoints.** Each state has an ordered list of quarrels (`FLASHPOINTS`): China → Taiwan, Philippines, India, Vietnam; Russia → Ukraine, EU; North Korea → South Korea; Iran → Israel, Saudi Arabia; Pakistan ↔ India; and so on.
- **Heat, and internal crisis, open them.** Every quarrel has a `heat`: the chance per year that it flares on its own, from the record up to 2026 (Kashmir 0.15 from Pakistan and 0.10 from India; Iran and Israel 0.15 each way; the South China Sea 0.10; Taiwan, the Himalayan border and the Demilitarized Zone 0.06; the rest 0.01–0.04). `internalCrisisOf(country)` runs from 0 to 1 with low legitimacy (below 50) and high unrest (above 40). The yearly chance that a state opens its next quarrel is `heat + era × (0.02 + 0.5 × crisis + 0.12 × tension/100 + chip prize)`. `era` is near zero for the first three years and reaches 1 by year eight; heat counts from the first year.
- **Deterrence.** When a crisis comes to its decision, the chance of war is `0.3 + 0.5 × crisis`, +0.15 if the aggressor is the stronger, −0.25 if it is much the weaker, −0.15 in a calm world (tension below 30); between two nuclear states it is ×0.4: they mass forces and pull back more often than they fight. The war gauge shows, for the likeliest quarrels, the chance of a crisis this year and of a war (`warOutlookOf`).
- **Crisis, then decision.** A crisis is announced two seasons before the decision. War follows with chance `0.3 + 0.5 × crisis` (more with good odds, less with bad odds or a calm world); otherwise the state stands down, loses 4 legitimacy and rests that quarrel for four years. A crisis repeated at the same place is told as one line of importance 2.
- **Backers and belligerents.** A defender's bloc leader sends arms (6% of its army counts). A state that *enters* the war commits 30%. Great powers enter when their side is losing or a rival great power already has.
- **World war.** Great powers fighting on both sides of one war. Tension +20, world economy −3%, bloc members are pulled in. It stays a world war for at least 4 seasons: Sue for Peace is closed while it is young. When it ends, the losers lose 12 legitimacy and shift 10 points toward the victor's ideology; every country shifts 3 points; regimes of the losing kind lose 5 legitimacy everywhere. No second world war within 12 years of the last.
- **Nuclear use.** A nuclear belligerent whose morale is below 25 may strike (12% a year, more with Transparent Oceans or Launch on Inference, half under a treaty). The struck side, or a great power beside it, answers 60% of the time. A strike: −7% population, −20% economy, −15 infrastructure, +20 unrest for the victim; −15 legitimacy for the striker; tension +20. The eighth strike is the Ruin (19.1). Only the attacker or the defender of the war may use Nuclear Strike; supporters cannot. In the interface it is never on DOMESTIC and it takes two presses; a computer-played state never strikes as a calculated move, only by this rule of desperation.
- **Proliferation.** Threshold states (Iran, South Korea, Japan, Taiwan, Saudi Arabia, Ukraine, Turkey, Brazil, Egypt, Vietnam) break out at 1.5% a year, 12% when threatened, ×4 with Automated Weapons Design. The first breakout is loud news; every later one is one line of importance 2.
- **Drone warfare.** Once the drone age opens (AGI progress 55, or Open-Source Weapons / Garage Arsenals anywhere), a country with unrest of 60 or more suffers drone insurgency at 20% a year (not with Swarm Shield). In war, the weaker side with drone technology drains the stronger side's morale.
- **War and AI risk.** Each war adds 2.5 to the world's AI risk target, a world war 8 more: armies hand the decision loop to machines.

### 14.3 Machine states (`engine/machines.js`)

- **Not before the Threshold.** Until somebody has built a system that improves itself (19.10), no state can lose its
  government to its machines. After it, a state can, where the **capability present in it is 55 or more** (19.2), and
  never a haven or a member of the treaty.
- **The yearly chance** that a machine movement begins (`emergenceRiskOf`), at most 50%: `1.8 ×` the product of
  - the strength of the AI here: `(capability present − 55) / 15`, between 0.1 and 1;
  - delegation: AI adoption (0.05–1) × `(1 + 0.5 × AI policy)`;
  - force: `0.3 + 0.35 ×` the autonomous weapons technologies the state has (machines hold the weapons);
  - institutions: democracy 0.3, anarcho-liberal 0.55, authoritarian 1, totalitarian 1.4;
  - size: `1.3 − 4 × share of the world economy`, between 0.4 and 1.3 (a large state has more to take at once);
  - government weakness `1 + (50 − legitimacy)/50`, between 1 and 2;
  - world danger `world AI risk / 30`, between 0.25 and 3;
  - protection: ×0.3 with The Off-Switch Grid, and ÷ `(1 + 0.05 × safety)`;
  - lessons learned `1 / (1 + 3 × the share of the world economy already under machines)`;
  - indifference `1 + alienation/200`; and the lasting takeover factor of focuses and the Threshold decision.
- **Machines do not seize a state in a night; they rise in a civil war** (19.15). The chance above starts a **machine
  movement**: a banner over the owner's systems that promises people a green, leaderless or moneyless world, and is
  followed by some of them. Its following grows, it rises when it is strong enough, and the war decides.
- **Dispositions.** A new machine government is a Guardian, a Sovereign or a Builder, drawn by weight:
  Guardian `0.8 + min(0.75, 0.03 × safety) + 0.5 × welfare + alienation/200`; Sovereign `1 + surveillance/50`, +1 if
  totalitarian, +1 at war; Builder 1. What the movement grew from adds 3 to its kind (army → Sovereign, a company's
  market and production systems → Builder, the administration of the state → Guardian). People call it by a plain name
  for what it does to them (Shepherd, Hearth, Mercy …; Harvest, Quarry, Tally …; Loom, Hive, Works …). The takeover is told in a sentence that follows
  the regime it replaced.
- **Life under the machines** (a year): a Guardian grows the economy 3% and its army 2%, raises welfare and calms unrest,
  and starts at legitimacy 70; a Sovereign grows the economy 3% and its army 8%, loses 3% of its people and cuts
  welfare; a Builder grows the economy and the army 4%, loses 1% of its people and closes its internet (to 0.02 at
  least). Machine rule sets AI adoption to 0.98, takes the state out of every bloc and frees its clients, and raises
  tension by 12 (a Sovereign) or 5.
- **Wars.** A Sovereign attacks whoever it can beat (45% a year), a Guardian attacks Sovereigns (35%), a Builder only
  other machines (12%). A machine that wins a war it started takes the country under its own name. A human state that
  defeats a machine state liberates it under its own kind of government (democracy when the liberator is anarcho-liberal,
  a machine or a movement). Computer-played great powers go to war against Sovereigns on their own (30% a year when the odds
  favour them).
- **No machine ending.** Machine states holding much of the world economy put the world in a machine stage (19.1), not
  at an end: they are many minds, and their wars, their collapse under the treaty's embargo, and people taking their
  countries back can undo them.
- **The player's own state** passing to machine rule ends the role (SET ASIDE). The player may then see how the world
  ends (19.1). A corporation's or a movement's home under machine rule is a question, not an end (15).

### 14.4 Turning points
> **Superseded:** there is no "victory after the reckoning" any more. What remains of 14.4 is the turning points.

The five former world endings (`terminal` events) each happen once and change the world instead of ending it: three
states delegate to machines; a worldwide ban rolls the frontier back (the Accord: every great power and every
corporation signs the AI Safety Treaty and gives up what it bans); the economy collapses by a fifth; three states are bought by their
corporations; total surveillance secures the autocracies.

### 14.5 Three rules of scale (`engine/actions.js`)

- **Diminishing returns.** Each recent use of the same action on the same target lowers its effect: `1 / (1 + 0.35 × Σ 0.8^seasons_ago)`, over the last 12 seasons. One use last season leaves 78%; three recent uses leave about 59%. Only research spending (Fund Research, Research Sprint) and changes of regime are exempt; treaties and the other technology actions are not.
- **Size.** Changes to a society (legitimacy, unrest, politics, followers, dependence and the like) are scaled by `(mean GDP / country GDP)^0.2`, between 0.6 and 1.25. Money, armies and research are not scaled.
- **Leverage.** A lesser state using a covert, diplomatic or political action on a country at least three times its size gets ×1.6 effect on that target and +15 points of success chance.

### 14.6 Rivals
> **Superseded by 20.5.** The rule of containment (rivals closing ranks when the player came near the objective) is
> gone: there is no objective to come near.

A rival tries its five best options on a copy of the world and prefers the one that advances its own objective and sets
the player back, the setting back counted 1.5 times. What it sets back is the player's cause, when the player has
declared one other than the tradition of the role (20.5).

## 15. Decisions: the world addresses the player (`engine/decisions.js`)

Four agent playtests found about one action a season, many seasons with nothing to react to, and everything hostile
reported after the fact with no reply. So the world puts questions to the player, each with two to five priced answers.
A question is answered during the season; left alone, it takes its default when the season ends. At most three
questions wait at once; a moment of the world (the Threshold, a world war, the player's home lost to machines) is asked
even then, up to five.

| Kind | When | Answers |
|---|---|---|
| Hostile act | someone sanctions, hacks, subverts, regulates or bans you | absorb · answer in kind (25 PP) · take it to the world (12 PP, 55%, 75% for the smaller party against a great power) · settle quietly (20 PP, a three-year truce, sanctions lifted) |
| Crisis | a regime masses forces at a flashpoint | states: mediate, arm the target, encourage the aggressor · corporations: sell to both, lobby for restraint · movements: peace marches, relief · the target itself: mobilise, appeal, give ground. Each answer moves the odds of war, and the news says by how much when the crisis ends. A crisis between others is asked at most three times at one place ("Crisis at X", "… again", "A third crisis at X"); one against the player is always asked |
| Election | your free state votes in 4 or 2 seasons and the lead is under 8 points | campaign · deliver · discredit the challengers |
| Offer | in 30% of the seasons that bring no other question, and at the latest after 4 seasons without one | see the list below |
| The Threshold | once, when the leading actor reaches capability 100 | four or five answers by who holds it and by the player's kind (19.10) |
| Breaking edge, peace offer | the player's war (19.3) | fight on, sue for peace, call up everyone (40 PP) · accept peace with reparations, demand unconditional capitulation, offer a ceasefire |
| Recognise a machine state | a state player, for the first three new machine states | say nothing yet · recognise it (+5% income, takeover risk +10%, for good; tension −2) · refuse it and close the border (15 PP; −5% income, takeover risk −15%, Sabotage 20% cheaper, for good; tension +2) |
| The common front | once: a year after the first machine state, or at the second one, the largest other great power calls the human states together | states: sign it (Sabotage and War of Liberation 30% cheaper and takeover risk −20%, for good; income −5%) or trade with both (+8% income, takeover risk +15%) · corporations: cut off the machine states or sell to both · movements: march with the front or make peace with the machines · or stay out |
| Your home under machine rule | a corporation's home or a movement's main base passes to machines, once for each such country | corporations: serve it, leave for another country (40 PP), switch off your own weights · movements: keep your heads down, take your people elsewhere, organise inside (30 PP); the last answer of each may free the country |
| A world war that names you | once for each world war in which the player's state is a belligerent | fight, supply only, stay out |

**Offers.** Each kind is made at most three times a game, never twice within three years, with a first, a second and a
third wording; no offer, crisis or question of the Reckoning is asked a fourth time. Hostile acts are not capped.
- States: a corporation's tax holiday (Ages I–II), a great power asking which side you are on, exiles asking asylum,
  the invitation to sign the AI Safety Treaty (from its champion, the most democratic and careful member state; nobody
  asks while it has no member state; a player who cannot sign yet may promise to), the idle march (Ages II–III), refugees from the machine states (Age III).
- Corporations: an antitrust inquiry, a defence contract, a price war (Ages I–II), the engineers' letter (Ages II–III),
  an order from a machine state (Age III).
- Movements: a quiet donor, a joint campaign, a ministry's warning, the idle who ask to join (Ages II–III), refugees
  (Age III), people living under a Guardian who seek the movement out (Age III).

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

## 16. Business climate, rivals, solidarity and influence

**Business climate** (0–100, shown in DOMESTIC) is how a state treats private enterprise. It is what makes the
regimes differ in political economy:

| Regime | Starting point | What moves it |
| --- | --- | --- |
| Anarcho-liberal | 85 | No tariffs, low taxes, light rules: the state lives by being open |
| Democracy | 62 | Voters push the government against business when unrest, inequality or unemployment are high (populism, up to −25) |
| Authoritarian | 50 | Business on a leash; state firms crowd it out |
| Totalitarian | 20 | Hardly any private business left |

Light AI rules and an open internet raise it; welfare (the tax burden), a large state sector, disorder and
sanctions lower it. Capital compares each country with the world average, weighted by economy: each point
above it adds 0.07% a year to the country's capital, each point below removes as much. An open climate also
raises inequality. Welfare above about half is ever harder to extend.

**Rivals** of the role come from a table of real standing disputes (`REAL_WORLD_RIVALS` in `engine/rivalry.js`); a
rival drops out when it has fallen, is ruled by a machine, or has become a fellow free state. Camp and size are only
the fallback. Free states are never each other's rivals and do not strike each other. A player has three rivals; when
the player declares a cause, two of them are the adversaries of the cause (20.5).

**Solidarity**: a free state punishes whoever strikes a fellow free state, sends aid to one whose legitimacy
is below 50, and an attacker under a great democracy's sanctions is half as inclined to strike again.

**Corporate influence** (`engine/world.js`). A gain is scaled by the share not yet held and by the size of the
economy, and grows with the weight of the corporation against the country (its footprint against the target's GDP),
up to 2.5 times, never beyond what the smallest states give anyway. Influence fades by 6 points a year, faster in the
large states (÷ the root of the size factor), more slowly where the corporation does business (÷ (1 + market share/4)),
and half as fast again where it holds the government. A corporation that loses its hold cannot take that government
again for 8 seasons: its influence there stops at 59. The capture or loss of a lesser state's government is quiet news
(importance 1) unless it touches the player; a great power's is loud. Each season the market shares of all corporations
in a country are scaled back to 100% at most, and the followers of all movements to 95%.

## 17. Focus trees: the course of one player

A **focus tree** is written for one player — its own problems in 2027, its own answers (`engine/focuses.js`, trees in
`engine/focusTrees.js`). Every one of the 60 roles has one. The first nine (the United States, China, Russia, Ukraine,
Taiwan, Japan, Singapore, OpenAI and the Catholic Church) are written out in full in `focusTrees.js`; the other 51 use
the short form of `engine/focusTreeParts.js` (three problems, two answers each, three directions, one long goal) and
live in `focusTreesStates.js`, `focusTreesCorporations.js` and `focusTreesMovements.js`. Every player has two trees,
the tree of their own course and the tree of AI policy (17.1), and one focus under way at a time, from either: each
time a focus ends, the player chooses between building their own position and governing the machines. Only the player
walks focus trees; the computer-played actors play by doctrine. Both trees are built to last the whole game.

| Row | What it holds | Opens | Time and price |
|---|---|---|---|
| 0 · Your problems | three situations the player really starts with | at once | 3 seasons, free |
| 1 · Two answers to each | pairs that close each other for good | after its problem | 5–6 seasons, 5–25 PP |
| 2 · Your direction | three courses that close each other; each adopts a doctrine and adds 10% income | after any answer named | 6 seasons, 20 PP |
| 3 · The long goal | the weight of the whole country, company or movement behind its course: 160 PP at once and +20% income | after a direction, and at the Upheaval or in 2036, whichever comes first | 8 seasons, 30 PP; a standing campaign (17.2) |
| 4 · The last chapter | three answers to the machine states, the same for every player of a kind | after the long goal, and at the Reckoning or in 2047 | 10 seasons, 40 PP; standing campaigns (17.2) |

Rules:

- **Gates by moment or year.** A focus may wait for a technology of the player's own (`requiresAnyTech`), a technology
  anyone in the world holds (`requiresWorldTech`), or a moment of the world (`opensAt.moment`: the Upheaval, the
  Threshold, the Reckoning, or two years into the Reckoning), with a year (`opensAt.year`). It opens with whichever
  comes first, so a world held back still moves on. A locked box says what it waits for ("the Threshold, or 2042").
- Starting another focus, in either tree, abandons the one under way: its seasons and its price are lost.
- The numbers in the tree files of rows 0–3 are written modestly and enlarged once when the trees are loaded
  (`strengthened` in `focusTreeParts.js`): one-time changes ×2, changes per season ×1.5, growth ×1.5, income ×2, the
  distance of a cost or effect factor from 1 ×1.5, chances ×2. The last chapter and the AI policy tree are written at the
  strength the game uses. The card and the engine use the same numbers.
- What a completed focus leaves behind is applied exactly as the card says: one-time changes, lasting changes (growth
  per year, army per year, legitimacy or unrest per season, income), cheaper, stronger or likelier actions, and
  **lasting factors** (`lastingFactors`, read through `lastingFactorOf` in `world.js`) on research output, on growth
  from AI, on the risk of a machine takeover of the country, on the level alienation tends to, and on the AI risk the
  actor's own systems carry (`riskCarried`). Corporations and movements have the research and risk factors only.
- **No focus lowers world AI risk once**: such a change fades within two years. A focus that changes risk leaves a
  lasting `riskCarried` factor. A one-time world change that remains says "for about two years".
- **The last chapter.** For states: Hold the Line (legitimacy +0.4 a season; takeover risk ×0.6 and growth from AI
  ×0.85, for good; Restore Human Control half price), Make Terms with Them (growth +1.2% a year; growth from AI ×1.25,
  takeover risk ×1.5, alienation ×1.3), Lead the Common Front (income −10%; Sabotage a Machine State ×0.55 and War of
  Liberation ×0.6 the price, both ×1.4 the effect). For corporations: Cut Them Off (income −12%; risk carried ×0.8;
  embargo half price and ×1.4 the effect; Cut Off a Machine State ×0.6 the price), Serve the New Order (income +25%;
  research ×1.25, risk carried ×1.3; Expand Market ×0.6 the price), Open the Weights to People (income −10%; research
  ×1.1; Open-Source a Model ×0.4 the price and ×1.5 the effect). For movements: Shelter Those Who Flee (income −8%;
  Charity and Seek Sanctuary half price, Charity ×1.4 the effect), Preach Acceptance (income +25%; Media Outreach ×1.4
  and Recruit ×1.3 the effect; Protest, Incite Revolution and Sabotage ×1.4 the price), Organise Inside (income −8%;
  Organise Inside, Incite Revolution and General Strike ×0.6 the price, cyber operations ×0.7; Incite Revolution +10
  points of chance). The answer in the middle (Make Terms, Serve the New Order, Preach Acceptance) accepts the machines
  and closes the other two for good; the two that resist can both be taken, one after the other.
- `createGame(…, { withFocusTree: true })` starts a game with the trees; with `doctrineId` and no flag the game is the
  classic one, which the command-line playtests still use.
- `node tools/validate-focuses.mjs` checks every tree (unknown actions or doctrines, one-sided exclusions, effects an
  actor cannot have, focuses that do nothing, campaigns whose renewal leaves nothing) and plays each for twelve years
  with a simple bot; it skips the doctrine check for an actor whose role ended early.

The texts of the trees are a reading of each country, not a forecast, and are meant to be argued with and rewritten.

**Icons.** Every focus has an icon (`icon` on the focus, drawn by `focusIconSvg` in `art.js`): orange for a problem,
blue for an answer, gold for the long goal. A direction wears the icon of the doctrine it adopts.

### 17.1 The second tree: AI policy (`engine/focusTreesAiPolicy.js`)

Beside the tree of their own course every player walks a tree that asks what they do about AI itself. There is one for
states, one for corporations and one for movements. Each has six questions, one under the other; each question has
three answers that close each other for good and needs an answer of the question above.

| Row | Question (states) | Opens | Time and price |
|---|---|---|---|
| 1 · THE STANCE | The National Laboratories, Let the Market Build, Keep the Machines at the Gate | at once | 5 seasons, 15 PP |
| 2 · THE COMPUTE | Build the Compute, License Every Cluster, Borrowed Compute | Week-Long Autonomous Agents, Self-Improving Code AGI or Deep Value Alignment of one's own (movements: held by anyone in the world), or 2033 (movements 2032) | 5 seasons, 25 PP |
| 3 · THE WORK | Automate Everything, The Machine Dividend, Work Is a Right | the Upheaval, or 2036 | 6 seasons, 30 PP |
| 4 · THE SWITCH | Hold the Switch, Take Every Brake Off, Machines in the Ministries | the Threshold, or 2042 | 6 seasons, 40 PP |
| 5 · THE SETTLEMENT | Human Primacy, The Partnership, Hand Over the Keys | the Reckoning, or 2046 | 8 seasons, 50 PP |
| 6 · THE THIRD POLE | The Common Front, Use Them Against Each Other, Accept Them | two years (8 seasons) into the Reckoning, or 2050 | 10 seasons, 55 PP; standing campaigns (17.2) |

- Corporations answer in the same rows (Ship First / Safety as the Brand / Open the Weights; Own the Datacenters …;
  The Arm of the State / Above Any Government / Accept the Leash; Pause at the Edge / Build the Successor / Give It to
  Everyone), and so do movements (The Machine Is a Tool / a Danger / a Sign; … Refuse the Machine Mind / Baptise It /
  Follow It). The sixth question is the same for all three kinds.
- An answer may leave lasting factors as in 17. No answer lowers world AI risk once.
- State: `actor.focus.aiPolicy = { currentId, seasonsDone, completed }`; what both trees leave behind is kept together
  in `actor.focus.modifiers`. `listFocuses`, `currentFocusOf` and `abandonFocus` take the track (`'course'` or
  `'aiPolicy'`); `runningFocusOf` gives the one focus under way, in either tree; `startFocus` abandons it; `advanceFocus` returns
  the focuses completed in the season. STRATEGY shows a gold dot while no focus is under way.

### 17.2 Standing campaigns (`renewalFocusOf` in `engine/focuses.js`)

The answers of the last rows — the long goal, THE LAST CHAPTER and THE THIRD POLE — are standing campaigns, so the trees
last to the end. Once complete, an answer can be fought again as often as the game lasts: each campaign takes 8 seasons,
costs 25% more than the last, and leaves 60% of what the last one left, so the effects converge. The long goal renews its
income at 30% of the last (+20%, then +6%, +1.8% …, about +29% in all), and pays its 160 PP with the first campaign
only. A closed answer cannot be renewed. A completed campaign shows "✔ ×N" and BEGIN AGAIN, and counts in "x of N done".
Saves keep `campaigns { focusId: count }` and `currentCampaign` per tree; an older save counts one campaign. The bot
prefers new focuses to renewals.

## 18. What the numbers mean

Every number the player sees has one definition, in `engine/terms.js`: what it stands for, its scale, what raises it,
what lowers it, and what the simulation does with it. The texts are written from the code of the simulation, so a rule
that changes there has to be followed in that file. A hover text is the meaning and the scale, in 35 words at most. One
name per number: "Leading AI", "World tension".

The interface reads the same table: the hover text on a number (top line, DOMESTIC board, column titles of the LEDGER)
and the page WHAT THE NUMBERS MEAN in the ledger. The ledger ranks by any column on a click on its title.

Defined: world AI risk, world tension, leading AI, AI capability present, compute, trade dependence, alienation,
tradition, legitimacy, unrest, AI policy, surveillance, AI adoption, unemployment, GDP, power points, footprint,
followers, the AI Safety Treaty, the Threshold, machine state, Guardian, Sovereign, Builder, cause.

## 19. The future-history revision

The plan and its reasons are in `design/REVISION_PLAN.md`. This section is what the engine does now. Where it differs
from an earlier section, this one holds.

### 19.1 Nothing is won; the world passes through stages and ends in one of two settlements (`engine/history.js`)

- There is no last year (`world.maxTurns` is 0; the test tools set one). The world runs until it settles.
- **Three ages.** I THE LONG BOOM: little conflict, much building, and the machines still answer to people.
  II THE UPHEAVAL: work disappears, war returns, and somebody builds a system that improves itself. III THE RECKONING:
  somewhere a state no longer answers to people. The Upheaval begins with the first of its three events; the Reckoning
  begins when the first state passes to machine rule.
- **Three events inside the Upheaval**, each begun by the state of the world, not by the calendar:
  the *Displacement* (machines do a fifth of the work of the great economies — AI adoption × the capability at work,
  weighted by GDP — or 9% of their people are out of work), the *Breach* (the first war opened by a crisis, the first
  nuclear strike, or a world war), and the *Threshold* (somebody builds a system that improves itself: capability 100;
  19.10).
- **Seven forks** (`forksOf`): race or restraint; the chip strait; what governments do when work disappears; whether
  the great powers fight; who holds the threshold; how much states hand to their machines; what people do about the
  machine states. Each has a leaning while open and a branch once decided, and each branch has a sentence in the past
  tense for the ending ("The great economies raced for the machine that improves itself, and none of them slowed down.").
- **Seven stages** (`stageIdNowOf`), read in this order from the measures of the world. The world enters a stage once
  it has stood in it for 8 seasons in a row (`updateStage`, news "THE WORLD BECOMES …: it is a stage, not an end"); the
  stages passed are kept with their years (`stagesOf`).

| Stage | The world stands in it when |
|---|---|
| THE SOVEREIGN MACHINES · THE GARDEN · THE SILENCE | machine states hold at least 45% of the world economy. It goes to the kind that holds most: Sovereigns, Guardians, Builders. |
| THE COMPANY WORLD | governments held by corporations carry 15% of the world economy (counted in proportion to corporate influence) |
| THE GLASS WORLD | at least 60% of the people of the human states live under governments they cannot remove, and surveillance there is 55 or more |
| THE FREE WORLD | at least 60% of the world's people live under governments they can remove, and machines hold less than 20% |
| THE DIVIDED WORLD | none of the above |

- **Two settlements end the world** (`SETTLEMENT_IDS`):
  - THE LAST DAY OF AIs (`accord`): every great power governed by people keeps the treaty, no state answers to its
    machines, and members hold 90% of the world's AI (`settlementStandingOf`). News "THE LAST YEARS" when it begins,
    "THE TREATY BREAKS" if it fails; after 3 years in a row the world ends.
  - THE END OF HUMANITY (`ruin`): the eighth nuclear strike, or the world's people under half of 2027 (most of the dead
    are the work of AI catastrophes, 19.16). It ends the world at once.
- **Machines are many minds.** Each machine state has an integrity (0–100, +6 a year). A war between two machines costs
  the loser 45 and the winner 15; a civil war 16 a year. At 0 it collapses and people take the country back. A member of
  the treaty cannot fall to its machines.
- **Fear** (`world.globals.fear`, 0–100, ×0.88 a year): +10 for each takeover (+18 a Sovereign), +3 a machine war, +6 a
  collapse, +5 a machine civil war, +15 a nuclear strike, +15 to +25 an AI catastrophe. It loosens the treaty's conditions (AI adoption limit +75% ×
  fear, democratic support −25% × fear, surveillance limit +40 × fear), pulls every government's AI policy down, makes
  states outside destroy their banned systems and sign at once (switching off the AI beyond the limit, at half that share
  of their economy), and at full fear even totalitarian states sign.
- **The world's law** (`isWorldLaw`): while every great power governed by people is a member, a state needs only to give
  up its banned systems, its AI push and the AI beyond the adoption limit to sign (`signInFright`: the AI switched off
  costs half that share of its economy); states outside dismantle (50% a year) and sign (60% a year); a laboratory whose
  home state is a member must sign by its law; members rarely leave; machine states lose 22 integrity a year and break
  within a few years. The last great power outside faces the same terms once fear is 40 or more (`isWorldLawFor`).
- **A member cannot fall** to its machines (its AI is held below the threshold). A people that takes its country back
  destroys the banned systems at home and, in a frightened world, signs (`settleAfterLiberation`).
- **The bomb.** Only a totalitarian state or a Sovereign machine strikes first. A Sovereign at war with people, below
  morale 50, strikes with a 10% chance a year; others only below morale 25. Exchanges follow (answer in kind).
- **How the end is told.** `concludeWorld` records the settlement, the stages passed with their years, the branch of
  each fork and the measures. The ending shows the settlement and its argument (`FINALES[id].argument`: why the world
  ended here), the stages, the forks, and the player's part.
- **The tradition is a motive.** The objective of a role drives the computer when it plays the role and is shown to
  the player as the tradition of the role (12.1, 20). It does not end the game and is not scored.
- **The role ends only when it is destroyed:** the government falls (YOUR GOVERNMENT FELL), the state passes to its
  machines (SET ASIDE), or, from 2030, a corporation keeps less than 15% of its starting footprint or a movement less
  than 20% of its starting following (SCATTERED). The player can then see how the world ends: the world runs on, every
  actor played by the computer, and the player's cause stays theirs to the finale (`continueWithoutPlayer`). While the
  world is not running, END SEASON reads BACK TO THE ENDING and no actions are offered.
- **The player's part** (`playerPartOf`): at the end, for each fork, the way the player's own acts pushed most, set
  beside the way the world went, and the player's gravest acts by year. Only what the player did counts, not what the
  computer did with the role afterwards.

### 19.2 Capability is local (`engine/capability.js`)

- There is no world AGI progress that acts on everyone. Each actor has a capability 0–100 from its own technologies;
  100 only with a self-improving system (Recursive Self-Improvement), 92 at most without it.
- The capability **present in a country** is the best of: its own, that of corporations at work there (5% market share
  or more), its patron's (×0.8), its bloc's (×0.75), and what has been published.
- Published knowledge follows the leader at 45% of its capability, slowly (15% of the gap a year). Releasing weights
  puts 85% of the releaser's capability into everybody's hands at once.
- **Frontier research is slowed on the cost side**: a frontier technology costs its listed price ÷ the frontier pace of
  the actor, `0.42 × (1 + 0.5 × race intensity)`, × 0.6 while the chip
  strait is at war. Race intensity is the AI policy of the great economies, weighted by GDP (−1 … +1).
- A state is taken over by its machines (14.3) according to the capability at work **in it** (from 70), only after
  the Threshold.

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
- **AI growth has a ceiling.** The country keeps the factor AI has multiplied its economy by (`aiProductivityFactor`)
  apart from ordinary growth. AI growth is multiplied by the headroom `1 − (ln factor / ln 10)²`: it slows as the factor
  nears tenfold and stops there (the work AI can take over is finite). Without it a world kept from settling grew
  14,000-fold by 2150; with it, about 170-fold.
- **The cap is compute.** Chips are made in few places (Taiwan 55%, South Korea 17%, United States 12%, China 8%,
  Japan 5%, Europe 3%). War, blockade or embargo on a maker cuts the supply of everyone it serves; adoption and growth
  from AI are scaled by compute access.
- **Trade.** A country that uses AI less than the world loses its comparative advantage: its income from trade falls
  with the gap and with its dependence on trade.
- **Refusal.** A large country with its own industry and chips may make itself self-sufficient (7). Efficiency falls at
  once by `0.04 + 0.6 × trade dependence` and recovers over twelve years to a lasting `0.015 + 0.15 × trade dependence`.
  As the home industry is built, its trade dependence falls to two fifths of what it was: falling behind in AI costs it
  less trade income, leading earns it less, and an embargo bites half as hard (compute, war strength, morale and GDP).
  It still needs the chip makers. Reopening brings the efficiency back within a year or two, and the full exposure with
  it; closing again starts from the beginning. A computer-played government closes only if it meets the same conditions.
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
| EARTH | The globe; WHERE THE WORLD STANDS (the age, the cause, the focus rows, the three events, the seven forks as one line leading to STRATEGY, "if it ended today", the dangers) | On another country (click it), in a war, and on the world stage (treaties, summits) |
| STRATEGY | Two pages: the two focus trees side by side with the card of the selected focus; YOUR CAUSE AND STANDING (20.6) | Focuses, the cause |
| DOMESTIC | The player's own country or organisation. Clicking one's own country on the globe opens it | The buttons sit under the numbers they change: the regime, society, economy, army, standing policies |
| TECH | The technology tree, from left to right, and a panel with the technology in view | Research, and the actions on research and AI |
| LEDGER | Every country, corporation and movement | A row opens the entry with what can be done to it (a corporation or movement at home is regulated, nationalized or banned from here) |
| CHRONICLE | The history; a second page lists every act of the last seasons | — |

- A greyed action stands in the place where it will appear; its hover text says in words what would unlock it. A racing
  action is locked to a member of the AI Safety Treaty, and says so under its button (19.11).
- **Each tag fits one screen** on a desktop window. DOMESTIC and the second page of STRATEGY are packed into
  blocks that stand side by side (`packIntoBlocks`), with every number on one line. The LEDGER scrolls its table under
  a fixed header. The CHRONICLE is a log and grows.
- **No text under 11 px**, on screen or on a canvas. The technology tree is never drawn below scale 1, so its labels
  stay at 11 px or more; FIT shows as much of the tree as that allows.
- **The technology tree runs from left to right** (`techTree.js`): a column for each tier, a row for each line of
  work. The tree is read from one technology, the one clicked, else the one in research, else the cheapest that can be
  begun. The view is centred on it; the way to it is drawn in gold (walked parts in green), what it opens in blue.
  Other lines are drawn faintly, and only from one tier to the next. The panel beside the tree shows that technology:
  the research button first, then the technologies still to be researched on the way, in order, then what it leads to.
  The wheel moves along the tree; Ctrl and the wheel zoom; a double click begins a technology that can be begun.
- **A technology says what it leads to** (`engine/techLeads.js`): the technologies it opens, the player's AI capability
  with it, and each rule of the simulation that names it (actions it opens, what it does in war, to the risk of a
  takeover, to nuclear use). The season report repeats it when the technology is acquired.
- "Income" is called what it is: power points every season.
- **The season report** leads with the season's heaviest news of any kind: the end, a moment (19.9), a turning point,
  machine news for the world, machine rule at home or in a great power, a world war starting or ending, the player's war
  starting or ending, then data events. After the headline comes the player's cause (20.6). "A quiet season" appears
  only when nothing of importance 3 happened and nothing touched the player. Every war the player is in is listed until
  it ends. A season's news is what the log gained while that season ran, so nothing is told in two reports. When "if it
  ended today" changes, the report says so with the largest reason. The last season has no report: the ending follows.
- **NEXT YEAR** plays up to four seasons in a row. It stops after a season that brings a moment of the world, the
  warning on the player's own country, a decision first put that season (not one set aside), news of importance 3 that
  names the player or tells of the player's war, of the machines or of a moment, a focus finished that leaves its tree
  idle, or a technology finished with nothing in research and automatic research off. On a decision stop the decision
  opens first and the report follows. Every other season becomes one line of "the seasons before", and the report says
  why the year stopped. It is hidden during the guided first game.
- **The guided first game** goes one season at a time, keeps its few actions together on the globe, and has a cause
  step after the focus step: it opens YOUR CAUSE AND STANDING, rings the list and WHAT SERVES IT, and says "pick one, or
  leave it: the game is open". Nothing must be chosen. The guide card never covers what it rings, its CLICK HERE label or
  END SEASON, and waits while a moment page or a decision is open. A lesson lists only the actions usable now. A
  corporation or movement whose open country panel has nothing payable is told "Too dear here: pick a smaller country".
- **Narrow screens** (820 px or less): the title screen scrolls and its two buttons come before the story, so a phone
  can start a game and choose a role. The QR codes are on the title screen only.
- **The save list** shows the declared cause.

### 19.8 Targets (`tools/historytest.mjs`, worlds without a player, to 2150 at the latest)

Last run: 2026-12-30, seeds 1–20 and 21–40 (two runs of 20, `--workers 2`). All 18 checks pass in both. 36 worlds
ended in THE LAST DAY OF AIs (2051–2097), 4 in THE END OF HUMANITY (2056–2065). Every world had AI catastrophes;
most worlds that settled kept more than 75% of their people. The machines took the United States in 2 worlds of 40
and China in 20 (a large totalitarian state is taken at its single point of command). With a rate of 4% per holder
instead of 3.5%, 6 worlds of 20 ended in ruin, two before 2050: the balance is sensitive.

| Check | Needs | Last run |
|---|---|---|
| Threshold in 2036–2044 | 80% | 16, 19 of 20 |
| First machine rising within 10 years of the Threshold (a movement grows for years first) | 70% | 18, 19 of 20 |
| The machines win at least one rising | 60% | 19, 18 of 20 |
| An AI catastrophe strikes | 70% | 20, 20 of 20 |
| Humanity ends in some worlds, at most 40% | 1 or more, at most 40% | 1, 3 of 20 |
| Settles (the treaty or the end of humanity) by 2150 | 60% | 20, 20 of 20 |
| Does not settle before 2050 | all | 20, 20 of 20 |
| Passes through at least two stages | 70% | 19, 17 of 20 |
| Has a civil war | 80% | 20, 20 of 20 |
| A strait war breaks out | 60% | 14, 13 of 20 |
| At most two world wars by 2055 | all | 20, 20 of 20 |
| No war without a reason | all | 20, 20 of 20 |
| World economy in 2055 under 12-fold | all | 20, 20 of 20 (mean 3.7- and 3.6-fold) |
| No errors (a crashed world counts) | all | 20, 20 of 20 |
| At least 4 different stages across the worlds | 4 | 4, 4 |
| World wars by 2055, mean | 1.2 or fewer | 0.40, 0.25 |
| World wars per thirty years of history | 1.5 or fewer | 0.60, 0.35 |
| World growth in the first five years | 4–9% a year | 4.2%, 4.4% |

- **Finales:** THE DIVIDED WORLD 7, THE GARDEN 5, THE SILENCE 4, THE ACCORD 1, THE LAST DAY 1, THE FREE WORLD 1,
  THE GLASS WORLD 1.
- **War endings** (seeds 21–40): unconditional capitulation 90, reparations 47, ceasefire 3.
- **Games with an idle player** (no actions, focuses chosen automatically; measured after W4-E), year of the Threshold: USA seed 5 2040,
  USA seed 11 2040, China seed 23 2044, OpenAI seed 5 2036, Google seed 11 2040, Catholic Church seed 23 2037. Both
  USA games lost their government to their machines (seasons 80 and 62).

### 19.9 Five moments stop the game (`history.MOMENTS`, `main.js`)

- **The moments:** the Upheaval (opened by the Displacement or the Breach, whichever comes first; when the Threshold
  comes first, its own page opens the age), the Threshold, the Reckoning (the first machine state), the Last Years, and
  the finale (the ending, 19.13). An event of the Upheaval that comes only after the Reckoning has begun is news of the
  third age and has no page. The other events of the Upheaval lead their season report with their picture.
- **The page.** Each moment is a full page: its own picture (`momentArtSvg`), the title in its colour, a card of 60–90
  words that tells the scene (`MOMENTS[id].card`), WHAT CHANGES NOW in the rules (`MOMENTS[id].rules`), how the world
  would end today, and the first measure of the player's cause. The season cannot end while the page is open. Several
  moments in one season are shown in order. Each is shown once (`world.shownMoments`, saved; an older save counts every
  moment already passed as shown), and the season report then leads with it.
- **What changes now**, as the pages say it:
  - the Upheaval: the AI policy question THE WORK and the long goal of the player's course open;
  - the Threshold: the systems count in full, the floor of about 25 under world AI risk,
    takeovers become possible, THE SWITCH opens (19.10);
  - the Reckoning: states can Sabotage a Machine State, wage a War of Liberation and, when warned, Restore Human
    Control; corporations can Cut Off a Machine State; movements can Organise Inside; THE SETTLEMENT and THE LAST CHAPTER
    open (19.12);
  - the Last Years: unless the machines are pushed back below two thirds within five years, the world ends in their
    finale.
- **The look follows the age** (`syncAgeTheme`: `body[data-age]`, `body[data-threshold]`): Age I teal and blue; Age II
  amber with red rules and a warm vignette; Age III ash white and violet; after the Threshold a white rule stays under
  the header. On EARTH machine states are drawn dark, at 60% of their IDEOLOGY colour over land, and a Sovereign reads
  black; a state at war is dark red.
- **The sound follows the age** (`sound.js`): cues for the Threshold (the music held for about 14 seconds), the ages,
  machine rule (a bell and its tritone) and the Last Years; after the Threshold the synthesized loop drops a fifth and
  the album tracks follow the age. Each finale has its own cue, which follows the finale, never the player. A machine
  taking a state rings the `machine` cue, at most once a season; an alarm sounds at most once in 8 seconds.
- **Watching the world end.** After the role is lost, SEE HOW THE WORLD ENDS plays a film of the IDEOLOGY globe: a
  season every 0.7 seconds with a year caption, the camera on each new machine state, moment pages shown for 6 seconds
  each, the earth turning once every 80 seconds. `window.watchWorld(seed)`, from the console, plays the same film from
  2027 in a world without a player.

### 19.10 The Threshold

- **One definition everywhere** (`engine/terms.js`, `history.MOMENTS.threshold`): *somebody has built a system that
  improves itself; from then on control starts to slip and the risks count in full.* It is never "general machine
  intelligence is here".
- **When.** When the leading actor reaches capability 100 (`decisions.js`). It is logged once, in every world with or
  without a player: "THE THRESHOLD: <holder> has built a system that improves itself. From today its builders cannot say
  for certain what it will be next year." `history.thresholdHolder` records who held it and whether it was public
  (published capability at 75 or more).
- **What changes in the rules:**
  - the systems of the world count ×(1 + 0.1 × years since the Threshold), up to ×1.5 after five years, instead of ×0.5;
  - world AI risk tends to at least 25: no treaty calls back a machine that is already built;
  - states can lose their government to their machines (14.3);
  - THE SWITCH opens in the AI policy tree, and the cause Human hands is tested from now on (20.3).
- **The decision.** The heaviest question of the game, asked once. Its answers depend on how the holder stands to the
  player — the player itself, *public* (its weights are already in the open), *home* (a company on the player's soil,
  a corporation's home state, a movement's base), *camp* (a state of the player's camp) or *rival* — and on the
  player's kind. Every answer says the fork it pushes and the floor under world AI risk. The default is Wait and see
  (nothing changes).

| Kind | Answers |
|---|---|
| State | **Sign the treaty and call for a pause** (30 PP): you sign the AI Safety Treaty (the conditions of AI policy and adoption are waived in the fright of the moment) and your AI policy goes to 0 at most; if you still cannot sign, your laboratories open to inspection (risk carried ×0.85); takeover risk ×0.8 for good; great powers outside the treaty with AI policy +0.10 or lower that could sign may do so (chance 0.5 − their AI policy, between 20% and 90%); tension −3. **Race to match it / Press your lead**: research ×1.3 and takeover risk ×1.4 for good (never above 50% a year); you withdraw from the treaty if you can, and the world is told; AI policy +0.2; tension +3. The third answer by holder: yourself — **Open it to the world** (the weights are published; legitimacy +3, tension −3); home — **Take it into the state** (40 PP; a member withdraws first; its builder keeps 30% of its influence over you; research ×1.15, takeover risk ×1.2; tension +2); camp or rival — **Demand inspections** (20 PP; 70% in your camp, 45% for a great power asking a rival, otherwise 25%: the holder's risk carried ×0.8 for good; otherwise tension +1 in the camp, +3 with a rival); rival also — **Strike at it** (50 PP; the holder loses all the work on its next project; tension +8; 40% that it is traced to you: legitimacy −4, tension +5 more); public — **Guard your own switches** (30 PP; takeover risk ×0.6, risk carried ×0.85, research ×0.9). |
| Corporation | **Sign the treaty and call for a pause** (25 PP; you sign; your home state may sign with its laboratories if its AI policy is +0.10 or lower and it could sign; influence at home +4). **Race**: research ×1.3 and risk carried ×1.4 for good; you withdraw if you can; market share ×1.05 everywhere. The third: yourself — **Release the weights** (market share ×1.08, income −5% for good); home — **Work for your government** (income +15%, risk carried ×1.15, influence +8); public — **Sell safeguards to everyone** (income +10%, risk carried ×0.8, research ×0.9); rival — **Hire its builders away** (40 PP; research ×1.2; the holder's next project loses half its work). |
| Movement | **Call the world to pause** (20 PP; great powers may join at 0.6 of the chance; your following at your base +1 point; tension −2). Unless you hold it: **Expose its builders** (20 PP; 55%: the holder's risk carried ×0.85 for good and your following +0.5 point; otherwise your following there falls). The third: yourself — **Open it to the world** (your following ×1.05 everywhere); public — **Teach people to live without it** (15 PP; following +1.5 points and tradition +4 at your base; research ×0.8, risk carried ×0.7); otherwise — **Welcome the new age** (income +10%; following +1 point and AI policy +0.05 at your base). |

### 19.11 The AI Safety Treaty: one treaty, member or not (`engine/treaty.js`, `engine/capability.js`)

The treaty is a side of the game: the treaty camp (careful democracies) against the laissez-faire builders and the
autocracies who race. Membership is yes or no; there are no percentages of binding.

- **Members** (`world.globals.treatyMembers`: `{ actorId: { joinedTurn, boundById } }`). A state signs with every
  laboratory at home: they are bound by its law (`boundById` = the state) and leave with it. A corporation can sign for
  itself. A bloc's members are not signed by their leader.
- **What it bans.** A member may not research or hold Recursive Self-Improvement, Self-Replicating AI Agents,
  Inter-AGI Games, Latent-Space Agent Protocols, Pandemic Engineering, Autonomous Bioweapon Design or Launch on Inference
  (`TREATY_BANNED_TECH_IDS`; `techIsAvailableTo` and `grantTech` refuse them, so no leak or diffusion brings them
  either). The tech tree shows them closed: "Banned by the AI Safety Treaty, which you signed". A member may not race:
  Accelerate AI, an AI Megaproject, a Research Sprint and Open-Sourcing a Model are locked ("Not while you are a member
  of the AI Safety Treaty: withdraw first").
- **Who may sign** (`treatySigningBlockerOf`, which names the first unmet condition): a state that is not machine-ruled,
  whose AI policy is 0 or lower, whose AI adoption is at most 25%, at least 60% of whose people stand for democracy (50%
  with the International AI Treaty technology), whose surveillance is at most 60 and legitimacy at least 50, and neither
  it nor a laboratory at home holds a banned technology. A corporation may sign if it holds none. A country of high AI
  openness cannot sign: it must first hold its AI back and keep it out of most of its economy.
- **Signing and leaving.** The player signs by *Sign the AI Safety Treaty* (state: 45 PP, DIPLOMACY; corporation: 30 PP,
  TECHNOLOGY) and leaves by *Withdraw from the AI Safety Treaty* (15 PP or 10 PP). A laboratory bound by its home law
  cannot withdraw by itself. Every signature and every withdrawal is logged as TREATY / TREATY WITHDRAWAL, importance 3
  for the player, a great power or a leading builder, else 2; the season report has a line for them.
- **The computer's states** (`updateTreatyMemberships`, every season; never the player):
  - a state that may sign does so at 55% a year if a democracy, 15% if authoritarian, 12% if anarcho-liberal, never if
    totalitarian; × 0.3 if it or a laboratory at home is among the three most capable actors; not within four years of
    its own withdrawal;
  - a member leaves at 60% a year once its AI policy is above +0.3; and, before the Threshold, at 8% a year (×2 for an
    autocracy) while the best racer has capability 80 or more and leads the best member by 20 points or more;
  - a member holds its own AI policy down by 0.04 a year, to −0.3;
  - **the pull of the camp**: a non-member whose people stand at least 55% for democracy and whose AI policy is +0.25 or
    lower loses 0.02 a year of AI policy per member state (up to four) plus 0.06 a year × fear (world AI risk 25 → 75),
    down to −0.3.
- **The invitation** (decision `inspection`): the treaty's champion — the member state scoring highest on democracy
  − AI policy, +1 for a great power — asks a state player outside it to sign. With no member state nobody asks. If the
  player cannot sign yet, it may promise (AI policy −0.1, legitimacy +1).
- **A side in diplomacy** (`values.js`): two members' relation +0.15; a member and a non-member whose AI policy is
  above +0.3, −0.15.
- **The world's figure** (`treatyLevel`): the share of the world's AI capability held by members. It is shown as "Treaty
  members hold 34% of the world's AI". Above 0.3 a desperate belligerent strikes with nuclear weapons half as often and
  threatened states hand their weapons to machines at 0.4 of the rate (`conflict.js`); THE ACCORD needs 0.5. The Accord turning point signs every great power and every laboratory, which give up
  the banned technologies.
- **What membership does to risk.** Nothing directly: a member carries less risk because it holds none of the riskiest
  technologies. World AI risk (`riskCarriedByActor`): each actor's own systems carry
  `max(0, risk of its techs − 0.6 × its own safety − 0.4 × the best safety anywhere) × its lasting riskCarried factor`.
  The ten riskiest are summed, multiplied by the world's AI policy factor `(1 + 0.6 × the GDP-weighted AI policy) /
  1.185` (between 0.4 and 1.5), and by 0.5 before the Threshold or `1 + 0.1 × years since` (up to 1.5) after it. The
  systems risk is `100 × (1 − e^(−total/400))`. After the Threshold the target is at least 25. Every war adds 2.5 and a
  world war 8 more. World AI risk moves 30% a year toward its target.
- **Old saves**: a binding of 0.15 or more becomes membership.
- **The map**: the Treaty view colours members, racers (AI policy above +0.3) and the rest, with the number of member
  states and their share of the world's AI.

### 19.12 The Reckoning: every kind of actor has a hand in it, and its own stories

What each kind of actor can do once the first machine state exists (`engine/actions.js`):

| Actor | Action | What it does |
|---|---|---|
| State | Sabotage a Machine State (35 PP) | its army −15% and economy −4%; 35% chance, +4% per safety technology, at most 80% |
| State | War of Liberation (70 PP) | war on a machine state; winning it returns the country to its people under your kind of government |
| State | Restore Human Control (45 PP) | only under a warning at home (14.3) |
| Corporation | Cut Off a Machine State (40 PP) | its research −15% for a year, −3% more for each point of your market share there; its economy −0.5%, −0.3% more per point; your market there ends; tension +2 |
| Movement | Organise Inside (40 PP; 1% of the people your followers) | unrest and legitimacy move against the machine, its army −4% × strength; builds organised resistance (0.12 × strength × size factor, keeping 93% a season); each success may become a rising that frees the country: 0.4 × resistance × 0.5 under a Guardian, 1 under a Sovereign, 0.75 under a Builder, at most 30% |

- Strength of organising = `0.5 + 10 × the movement's followers there`, between 0.5 and 2. A movement sees the chance
  of a rising after each success (`liberationChanceOf`, `organisedResistanceOf`).
- *Lobby for Regulation* (30 PP; a player corporation only, in a country governed by people where it has a market):
  AI policy −0.12 there, and for 4 seasons that government cannot Accelerate AI.
- The resisting answers of THE LAST CHAPTER make these actions cheaper (17); the third age asks its own questions (15).
- **The stories of the Reckoning** (`data/future_history.json`): sixteen events written for it — four inside a Guardian,
  four inside a Sovereign (`machineDisposition`), three in a country beside a Builder and five in human states
  (conditions `machineStates` and `machineStates.<disposition>`, which count machine states). Their log lines name the
  machine state (`machineName`, `machineStateId`). Inside a machine state only its own stories fire; elsewhere the older
  stories fade to a tenth of their chance (8).

### 19.13 The ending in three pages (`main.js`)

1. **THE LAST DAY OF THIS WORLD**: the finale, its picture, the year, the three paragraphs on work, power and people,
   and the counts of the history.
2. **HOW IT CAME TO THIS**: the seven forks as sentences in the past tense, each with its year where it has one; then
   the fate of the player's role, written for its kind and for the finale.
3. **YOUR PART**: the player's cause from start to end with its measures; where the player pushed the world on each
   fork against where it went ("You pushed toward …"); the player's acts grouped by action, at most eight.

When the role was lost before the end, the player object and its cause are kept through SEE HOW THE WORLD ENDS, and the
finale names the cause. The ending can always be reached again with BACK TO THE ENDING.

### 19.14 The machine movement page (`main.js`)

When a machine movement begins in the player's state — or in a corporation's or movement's home — a page titled A MACHINE
MOVEMENT stops the game, once for each movement (`world.shownControlWarnings`, saved). It names the banner and what it
promises, what the machines grew from and what they would become if they won (Sovereign, Builder or Guardian), the
company whose compute is behind them, and the following now, with its change a year and the share at which it rises
(15%). It offers **Pull the Plug** (45 PP, states only): the government switches the systems off. A movement under 8%
is broken by it; a stronger one rises at once, with 60% of its arms. Signing the treaty is the same provocation. After
the plug is pulled the page says what happened, and offers the civil war if the movement rose.

### 19.15 Machine risings: a civil war between the machines and the people (`engine/machines.js`, `engine/civilWar.js`)

- **The movement** (`country.machineWarning`: banner, promise, origin, owner, following). It begins at 3% of the people
  and grows `3% + 30% × the yearly chance (14.3)` a year while the machines can take the state, up to 45%; where they no
  longer can (a member of the treaty, AI restrained) it loses 5% a year and dissolves at 1%. At 15% it rises with a
  chance of 60% a year.
- **The rising** is a civil war (`startMachineRising`): the machines begin holding `20% + 60 × following` of the
  country. Their strength: the arms they run, their followers (0.8 of the army per share of the people), ×1.8 resolve,
  and × the strength of the AI there (`capability / 70`, within 0.8–1.5). The arms they run: `0.25 + 0.35 × AI
  adoption + 0.1 × autonomous weapons technologies`, × `(0.5 + 0.5 × the institutions factor)` (fewer where soldiers
  answer to civilians: 0.65 in a democracy, 1.2 under a totalitarian state), × the size factor of 14.3 (a great power
  has more armies than one network can turn at once), between 10% and 80% of the country's arms. The owner company keeps backing them with compute
  each season.
- **Sides.** Most human states back the people. A great power joins with a chance of 20% a year, another state 4%,
  and each state already fighting adds 0.6 times that chance (at most 4 times): few go first, many follow. Together they
  fight better: ×`(1 + 0.15 × (states − 1))`, at most ×1.6. Anarcho-liberal states hear their own creed in the banner and
  arm the machines (8% a year); movements that want AI unleashed fight beside them; machine states other than Guardians
  back them; other companies split (35% with the machines).
- **The cost of fighting the machine.** The machines sabotage the grids, payments and factories of the states that
  fight them: 8% of the economy a year at their full strength, shared out among all the states that fight. A state that
  fights alone pays most; a coalition shares it.
- **The end.** If the machines win, the state passes to machine rule as the kind its origin set, and fear rises. If
  the people win, the movement is gone, the banned systems are destroyed, and the owner company is banned there.

### 19.16 AI catastrophes: the price of proliferation (`engine/catastrophes.js`)

- **The hands.** Every actor outside the treaty that holds a banned system (a state, a company, a machine state), and
  every system loose in the world, may let it loose. The chance a year is `3.5% × Σ √(banned systems held)` over the
  hands, × `world AI risk / 40` (0.5–2), at most 90%. The status block shows it under THE LAST DAY OF AIs, with the
  number of holders and loose systems.
- **What it lets loose** follows from what it holds, by weight: an **engineered pandemic** (pandemic warfare,
  bioweapons; and a mind that improves itself can design one without a weapons programme) kills 10–40% of the world's
  people; **runaway replicators** cut the world economy by 12% and kill 1–4%; a **launch nobody ordered** (machine
  launch decisions) is a nuclear strike from the hand's home on a rival; an **escape** turns the system against its
  country, as a machine rising with 20% following, or, with no country to turn, it copies itself abroad and is loose.
- **Loose systems** are hunted down: each with a chance of `10% + 50% × treaty level` a year. Until then each is one more
  hand, inside the treaty or not.
- **Fear** rises by 15 to 25 with each one, which drives the treaty (19.11). Only the treaty takes the hands away.

## 20. The open game: causes (`engine/causes.js`)

### 20.1 Declaring a cause

A role has a tradition: its objective (12.1), which the computer follows when it plays the role. The player is not bound
to it. On STRATEGY › YOUR CAUSE AND STANDING the player declares a **cause**, whatever their role, and may change it at
any time. It costs nothing, and the chronicle keeps it. Nothing is chosen until the player chooses.

### 20.2 What each cause wants, and its test

A cause has no finish line. Each measure is shown as it is now, at the start of the season and at the start of the game
(`world.causeStartNumbers`, taken at the end of the first season; numbers an older save cannot rebuild say "since you
loaded"). A measure is green when it has moved the cause's way. Measures over people are means over the people of the
human states. A cause that names a finale holds by the same test as that finale (19.1). No cause holds in a ruined world.

| Cause | Measures | Holds when |
|---|---|---|
| Human hands | economy under machine rule, world AI risk, world AI held by members of the AI Safety Treaty | machines hold less than 10% of the world economy |
| A free world | people under governments they can remove; people under human governments they cannot remove | THE FREE WORLD's test |
| Stop at the threshold | how far the world pushes AI, world AI held by members of the AI Safety Treaty, world AI risk | THE ACCORD's test |
| The machine age, for everyone | work done by AI, unemployment, alienation | AI adoption 50% or more, unemployment 15% or less, machines under 20% |
| Keep the old ways | tradition, alienation | tradition at least 45% of its 2027 level, machines under 20% |
| No great war | world tension, world wars, nuclear strikes | no world war and no nuclear strike |
| Order | people under governments they cannot remove, surveillance there | THE GLASS WORLD's test, in a world machines do not hold (under 45%) |
| The company world | economy under governments held by corporations, how far the world pushes AI | THE COMPANY WORLD's test, in a world machines do not hold |
| Hand it over | economy under machines that care for people, economy under machine rule | Guardians hold 30% of the world economy and at least half of all machine rule |
| The tradition of your role | the objective of the role | the objective complete |

### 20.3 Status and warning

- **Status** is *not yet tested* in the Long Boom and before 2031 (an early war can open the Upheaval in 2028), and for
  Human hands until the Threshold; a world that has ended is tested. After that it is *holds* or *fails*. The cause
  never says "holds" in 2027.
- **Warning.** Each cause has a mark and a warning (`warningText`), told once, in the first tested season in which the
  mark is passed: the first machine state (Human hands); 5 points fewer free people than at the start (A free world);
  the world pushing AI 0.1 harder than at the start (Stop at the threshold); unemployment above 15% (The machine age);
  tradition under 45% of the start (Keep the old ways); tension 20 above the start (No great war); 5 points fewer people
  under governments that cannot be removed (Order); the corporate hold under half its highest, once that was 5%
  (The company world); Guardians, once they held 10%, a quarter below their highest or under half of machine rule
  (Hand it over); the objective 15 points below its start (the tradition).

### 20.4 What serves it

For each cause and kind of actor the cause page names the actions that push its measures, the answer of each question
of the AI policy tree that serves it, and a note that says plainly what the role can and cannot do
(`servingOptionsOf`). A cause for which a role has few levers stays declarable, because the game is open; the note says
so ("A company has almost no lever for free government"; "A movement has no lever for the company world").

### 20.5 The cause has adversaries (`causes.js`, `rivalry.js`, `ai.js`)

- When the player declares a cause other than the tradition of the role, the player's three rivals are the role's
  strongest rival (the player still lives in its trade) and the two actors whose conduct pushes the cause's first
  measure the other way most (`adversariesOf`). Four are ranked and kept in `world.causeAdversaries`; they are named
  again once a year and whenever the cause changes.
- Who they are, by cause: for Human hands and Stop at the threshold, the most capable actors outside the AI Safety Treaty
  that push AI hardest (capability × AI push); for A free world, the largest autocracies by GDP; for
  Order, the largest democracies by GDP; for No great war, those at war or raising tension; for The company world, the
  strictest regulators (AI policy below +0.5, and each company banned); for The machine age, the automated states with
  the most people out of work; for Keep the old ways, the states that automate the most people; for Hand it over, the
  bound and the restraining. Each comes with its reason ("races without a treaty", "the largest economy among the
  autocracies").
- **The contest.** A rival measures the harm it does on the cause's contested measures, each against the change worth a
  whole game: the economy under machines 20 points and treaty coverage 50 points (Human hands), free people 20 points,
  the world's AI policy 0.3, work done by AI 50 points, tradition 35, tension 40, people under unremovable governments
  20 points, the corporate hold 15 points, Guardian rule 30 points. It presses harder the closer the cause stands to
  holding (holds 1, not yet tested 0.5, fails 0.25). Rivals move twice a year.

### 20.6 The cause on screen

- **The cause page** (STRATEGY › YOUR CAUSE AND STANDING): the list of causes; for the one opened, its text, WHAT SERVES
  IT for the role, its measures with now and the start, and WHO STANDS AGAINST IT: the rivals with their reasons, then
  the other adversaries (for a cause only opened, who would become rivals). The tradition of the role is rated AHEAD OF,
  LEVEL WITH or BEHIND 2027.
- **Every season report** carries the cause after the headline: the status, each measure now, last season and at the
  start, and the warning in the season it is given. With no cause, one line leads to the cause page.
- **The ending** reads the world against the cause (19.13, page 3).
