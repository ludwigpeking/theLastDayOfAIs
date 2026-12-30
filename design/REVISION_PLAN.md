# Revision plan: the future-history version

This is the working plan for one revision of the game that answers the five things that hurt it in test plays.
The design it builds is in `FUTURE_HISTORY_PLAN.md`; this file says in what order it is built, how each step is
checked, and how far the work has come. The work is done on the branch `future-history`; `main` stays as it is until
the revision is playable.

## The five problems and what answers each

| # | Problem | Answer in this revision | Stage |
|---|---|---|---|
| 1 | The game does not reach its own subject | A timeline that holds: threshold 2036–2044, a machine state soon after, an end in 2055 at the latest, every game ending in one of nine named finales | A, F |
| 2 | The player cannot see why things happen | Every number records what moved it; the season report and the boards show the causes | D |
| 3 | The roles play alike | No world AGI number: capability belongs to each actor and each country; no objective for the player; economy with trade and compute that hits each country differently | A, C |
| 4 | Too much to choose from, too little that matters | A short action list (what fits the moment first, the rest folded); decisions at the great moments: the three ways to act on a war, the breaking edge, the threshold | B, E |
| 5 | The world behaves implausibly in places | Fewer world wars and no war without a reason; growth from AI adoption; trade; the road of refusal; alienation gives tradition a purpose | B, C |

## Decisions taken where no answer was given

These were open questions. They are settled as follows so the work can go on; each is easy to change later.

1. **Dates:** threshold between 2036 and 2044, end of the game in 2055 (112 seasons).
   *Changed 2026-12-29 (the user): there is no last year. The nine finales became seven stages and two settlements —
   the treaty (THE LAST DAY OF AIs) and the end of humanity; machine dominion no longer ends the world. Civil wars and
   fear of the machines were added. See GAME_SYSTEMS 19.1.*
2. **When the player's role is destroyed** (government overthrown, state taken by machines, company or movement broken):
   the game tells it, and offers SEE HOW THE WORLD ENDS: the world runs on without the player to its finale.
3. **Focus trees stay** as offers. Their long goals no longer ask for progress on an objective.
4. **Nine finales** as listed in the design.
5. **Energy** as a second cap of the economy is left out of this revision; compute is the one cap.
6. **Machine rule** is not a fifth ideology. Alienated people stop defending human government.

## Stages

Each stage leaves the game playable and ends with its checks and a commit.

### A. The timeline (engine)
- A1. The game ends in 2055. (`END_YEAR`)
- A2. Capability is local: `capabilityOf(actor)` (its own frontier technologies), `capabilityPresentIn(country)`
  (own, corporations operating there, patrons' exports, public weights). The world number is kept only as "the leader's
  capability", for display and for the threshold event.
- A3. The threshold comes in 2036–2044: frontier research is slower, a race (accelerating AI policy of the large
  economies) brings it early, restraint (treaties, restrictive policy) and a war over the chip strait bring it late.
- A4. Machine takeover is local: capability present × delegation against control; the first within about four years
  of the threshold where delegation is deep. Autonomous weapons where the weapon technologies are present.
- A4b. (The user, 2026-12-19) The Threshold is an event inside the Upheaval, not an age, and it is the mark at
  which AI starts to be uncontrollable: no state is taken over before it; world AI risk counts for half before it
  and for more each year after it, and after it risk is what mainly decides how soon a state is lost.
- A5. No victory and no "outrun by a rival" for the player. Objectives remain the motives of the bots.
- A6. The finale: `finaleOf(world)` names one of nine from the state of the world; the game ends at machine
  dominion, at ruin, or in 2055.
- A7. `tools/historytest.mjs`: per seed, the year of each age and event, wars, world wars, the finale.

**Checks:** over 20 seeds — threshold in 2036–2044 in at least 16; first machine state within 6 years of it in at
least 14; every world ends in a named finale; no finale in more than 8 worlds; at least 4 different finales.

### B. War
- B1. At most two world wars in a history; a bot starts a war only at one of its flashpoints or against a machine state.
- B2. Three ways to act on a war for every role: embargo, lend-lease, direct support. The older war actions of
  movements are folded in.
- B3. Three endings: unconditional capitulation (reparations and regime change), peace with reparations (the regime
  loses legitimacy), ceasefire. Reparations are paid over years; lenders first.
- B4. The breaking edge: below 30 morale a side may break, and must choose between suing for peace and fighting on.
  For the player this is a decision.
- B5. Morale records its causes each season (shown in stage D).

**Checks:** over 20 seeds — world wars per history at most 2, mean at most 1.2; no war outside flashpoints and
machine wars; all three endings occur; the strait war still breaks out in at least 12 worlds.

### C. Economy and society
- C1. AI adoption gives growth every year: adoption × capability present, capped by compute.
- C2. Compute: each country has a supply (chip makers, its own fabs, what its patron or the market sells it);
  embargo and the strait war cut it.
- C3. Trade: export income follows how a country's capability compares with its partners'; falling behind costs
  income in proportion to how much the country lives on trade.
- C4. Self-sufficiency: a standing policy; an efficiency loss that fades over 10 to 15 years, smaller for large countries.
- C5. Alienation: rises with delegation, with unemployment that welfare pays off, with lost tradition; it lowers the
  will to defend human government (takeover, the Garden). Tradition holds it down.

**Checks:** the leading economies grow 4% to 9% a year in the Long Boom; a large refuser falls behind for about ten
years and then grows again; a small refuser alone becomes a client or stays poor; world GDP does not run away
(under 12-fold by 2055).

### D. Why
- D1. The engine records for every number of a country and of the world what moved it this season (the largest causes).
- D2. The season report shows a "why" under each change; the DOMESTIC board shows the causes of each number; the war
  report shows what moved morale.

**Check:** in a played season every changed number in the report carries at least one cause; a browser check.

### E. Interface
- E1. Left panel: WHERE THE WORLD STANDS — the age, the events that have begun, the forks and which way each leans.
- E2. The ending: the finale first, then the player's part (how they pushed each fork, the gravest acts, what became
  of their role).
- E3. Actions: what fits the moment on top (a handful), the rest folded by kind.
- E4. The guide, the role screen and the terms say nothing about winning; `terms.js` follows the new numbers.

**Check:** a full game in the browser from role selection to a finale, no script errors; phone width looked at.

### F. Balance and close
- F1. The history test over 20 seeds meets all checks of A, B and C together.
- F2. Every focus tree still passes its validator.
- F3. `GAME_SYSTEMS.md` and `ESSENCE.md` follow the revision.
- F4. Merge to `main` when the user says so.

## Progress

- [x] A. The timeline
- [x] B. War
- [x] C. Economy and society
- [x] D. Why
- [x] E. Interface
- [x] F. Balance and close (F4, the merge to `main`, waits for the user)
