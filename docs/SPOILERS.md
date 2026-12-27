# SPOILER: combos, secret, boss. Leon, bitte nicht lesen, bevor du gespielt hast.
























## Combos (triggered by playing, `emit combo {id,name,first}`; stored in G.flags.combos = {id: count})
| id | name | needs | trigger and effect |
|---|---|---|---|
| glass | Stormglass | frost + spire | A bolt that hits a chilled enemy arcs on to every chilled enemy within 7 units and shatters them (big damage). |
| wildfire | Wildfire | briar + forge | A hot blade swing (or a burning enemy) touching a bramble ignites it: spreads to brambles nearby, burns and hurts enemies on them, brambles regrow after ~12 s. |
| spores | Restless Spores | barrow + spore | A risen wisp that touches a ripe mushroom carries it and explodes on its next target like a mushroom. |
| comet | Comet | gale + forge | Landing from a vent with a hot blade: landing shock is much bigger and leaves burning enemies. |
| geode | Living Ore | quarry + spire | A bolt can strike an ore: it becomes `charged`, breaks in one hit, bursts for area damage and gives triple ore. |

## Secret
Once Frostmere is owned, about every 35 s a single pale firefly (prop 'firefly') rises at the hearth and flies slowly west over Frostmere, out over the dark, and fades at the islet at hex (-2, 0) (x = -24.25, z = 0). That is the only hint. No text, no marker.
Standing at the west edge of Frostmere (within 2.2 of x = -17.6, z = 0) for 2.5 s while no enemy is within 6 units makes stepping stones light up one after the other (0.5 s each, G.ground circles, `secretStep`), up to the islet (circle r 3.2).
On the islet stands an empty, crooked crown on a stone (prop 'relic'). Touching it: `secretFound`, toast "Nobody remembers you." and a permanent pale twin (ally kind 'twin') that copies the hero's position with 0.7 s delay and repeats every blade swing for 45% damage (src 'ally', so it cannot carry the boss).
Works any time from then on, persists in G.flags.secret, never appears as a counter or marker before it is found.

## Boss: The Hollow King (name shown as "Nobody's King")
Spawns at the Empty Throne after the siege. HP in balance.js. Leashed to nothing: walks and leaps after the hero across the land and the dark.
Phase 1
1. Crownfall: leaps, circle (r 3.0) follows the hero, locks 0.85 s before impact on where he is heading, windup 1.4 s. Afterwards 1.6 s kneeling = open (armor 1).
2. Reaping: wide cone (half angle 1.15, r 6) in front, windup 0.9 s, second mirrored swing 0.55 s later. Safe behind him.
3. Decree: ring (r1 13, speed 6.5, w 1.0) with 2 gaps, centre on him, windup 0.9 s. Walk through a gap or dash.
Phase 2 at 50%: invulnerable 2.5 s, puts out 2 beacons, calls 4 shades. Faster, less rest, and new:
4. Verdict: 3 to 5 lines (len 16, w 1.3) fanned from him, 1.0 s windup, then the same rotated by half a step.
Crownfall chains 2 to 3 times, Decree sends 2 rings.
Armor 0.35 while walking and attacking, 1 while open. So damage comes from staying close through the attacks.
Rule: standing still must never beat him. Attacks lead the hero, so walking one fixed pattern does not work. With a stone kin nearby 60% aim at it. When the hero dies he heals to the top of the current phase.
