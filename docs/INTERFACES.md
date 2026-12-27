# Interfaces (contract between modules)

Read this, `src/sim/core.js`, `src/sim/balance.js`, `src/sim/landdefs.js`, `src/sim/game.js`, `src/palette.js`, `src/main.js` before coding.
Combo, secret and boss details are in `docs/SPOILERS.md`.

## Ground rules
- No build step, no dependencies besides `vendor/three.module.min.js` (import as `'three'`). Plain ES modules, relative imports with `.js`.
- `src/sim/**` is pure logic: no DOM, no three.js, no `Math.random`/`Date` (use `rand(G)`, `G.t`). It must run in Node. Fixed tick, 60/s.
- The view never changes the simulation. It reads `G` and reacts to events (`on(G, type, fn)`). `'*'` receives everything.
- Each system exports `init(G)` and `update(G, dt)`. `init` also runs after loading a save, so derive entities from `G.lands`, `G.phase`, `G.flags` there.
- What must survive a reload goes into `G.flags.<system>` as plain JSON (or the fields listed under Save). Everything else is rebuilt.
- One owner per file. Need a change elsewhere? Report it to the lead, never edit it.
- World: x right, z towards the camera, y up. 1 unit is about 1 m, hero is about 1.6 high. Angles: direction = (cos a, sin a) in (x, z).
- In-game text is English and short. Never explain combos or the secret in text before they are found.

## Rules of the game
- `PAL.WARN` is reserved for enemy attacks. HP bars, fire, low health, UI etc. never use anything close to it (hot pink-red).
- The hero is only hurt through `addTelegraph` and non-friendly projectiles. Every attack is announced: windup >= 0.45 s (small), >= 0.8 s (big).
- Gate every land effect with `active(G, id)`: owned AND lit. Raiders and the boss can put a beacon out; standing next to it (radius 2.2) for `BEACON.relight` s lights it again.
- `damageEnemy` src: 'blade' | 'skill' (hero) or 'land' | 'burn' | 'ally' (weak against the boss).

## Files and owners
| Owner | Files |
|---|---|
| Lead | `core.js game.js balance.js landdefs.js palette.js main.js index.html src/dev/* tools/* docs/* *.md` |
| 1 Hero | `src/sim/hero.js src/sim/skills.js src/input.js tests/hero.test.mjs` |
| 2 Enemies | `src/sim/enemies.js src/sim/director.js src/sim/boss.js tests/enemies.test.mjs` |
| 3 Island | `src/sim/lands.js src/sim/mining.js src/sim/combos.js src/sim/secret.js tests/lands.test.mjs` |
| 4 View | `src/view/*` |
| 5 UI | `src/ui/*  tests/save.test.mjs` |

## Shared state (fields beyond core.js)
- `G.hero.swing`: {n: 1|2|3, ang, t} last blade swing. `G.hero.moving`: bool. `G.hero.mineTarget`: ore being mined or null.
- `G.hero.heat`: seconds the blade stays hot (set by lands.js; hero.js burns enemies while > 0). `airborne`: seconds left in a vent flight (lands.js moves the hero; hero.js and skills.js skip input while > 0). `ghost`: seconds of invulnerability (dash).
- `G.hero.speedMul`, `G.hero.slide` (0 = normal, 0..1 = ice momentum): set every tick by lands.js, read by hero.js. lands runs before hero.
- `G.pads`: [{id, x, z, r, cost:[ember, ore], paid:[ember, ore], canAfford}] purchase spots on owned ground. Owner lands.js.
- `G.pedestals`: [{id:'rift'|'kin'|'moon', x, z, r}] at the hearth once `G.skill.unlocked`. Owner skills.js.
- `G.skill`: {unlocked, id, cd, cdMax, charge, chargeMax, ready, active, infusion:{rift,kin,moon: null|'shiny'|'void'}}. Owner skills.js.
- `G.decoys`: [{id, x, z, r, hp, maxHp, t, life, infusion}] stone kin; enemies prefer them within 7 units. Owner skills.js.
- `G.blades`: [{x, z, px, pz}] harvest-moon blades currently flying (empty otherwise). `G.wells`: [{id, x, z, r, t, life}] void pulls. Owner skills.js.
- `G.allies`: [{id, kind:'wisp'|'twin', x, z, px, pz, face, t, life}]. Owner lands.js ('wisp') and secret.js ('twin').
- `G.ores`: [{id, x, z, r, hp, maxHp, charged, land}]. A mined-out ore leaves the list and returns later. Owner mining.js.
- `G.props`: [{id, kind, x, z, r, land, state...}] interactive things: 'mushroom' {ready, fuse}, 'vent' {cd}, 'bush' {ripe}, 'bramble' {burning}, 'anvil', 'tower' {charge 0..1}, 'well', 'firefly' {y}, 'stone' {lit}, 'relic' {taken}, 'grave'. Static scenery without any effect is up to the view. Owners lands.js, secret.js.
- `G.moon`: 0..1 how full the moon is (lands.js). `G.flags.lootMul`: loot multiplier.
- `G.ground`: extra walkable circles (secret.js).
- `G.siege`: {wave, waves, left, next} while phase is 'siege' (director.js). `G.raid`: {left} or null.
- `G.boss`: enemy with kind 'boss', fields {name, phase: 1|2, state, armor, invuln}. Owner boss.js.
- Enemy: kind, state ('walk' | 'windup' | 'attack' | 'recover'), st (seconds in state), elite, target, chill/burn/snare/stun/mark seconds, flash, face, seed.

## Events
Core: `enemyHit {e,dmg,src,heavy,x,z}`, `enemyKilled {e,src,x,z}`, `heroHit {dmg,src,x,z}`, `heroDied`, `heroHeal {n}`, `nearMiss {x,z}`, `telegraph {tg}`, `telegraphFire {tg}`, `telegraphCancel {tg}`, `projectile {p}`, `drop {p}`, `pickup {p,kind,n,x,z}`, `spawn {e}`, `status {e,kind}`, `beaconHit {id,x,z}`, `beaconOut {id,x,z}`, `decoyHit {d,dmg}`, `new {id}`, `tick`.
Hero: `swing {n,ang,x,z,heavy,hot}`, `mineHit {o,x,z}` (hero.js), `heroRespawn {x,z}`, `skillUnlock`, `skillPick {id}`, `skillUse {id,x,z,x2,z2,infusion}`, `skillEnd {id,x,z}`, `skillReady {id}`, `blast {x,z,r,kind}`, `infuse {id,kind}`.
Enemies: `raidStart`, `raidEnd`, `siegeStart`, `waveStart {n,of}`, `waveEnd {n}`, `bossSpawn`, `bossIntro`, `bossPhase {n}`, `bossAttack {name}`, `bossDown {x,z}`, `won`.
Lands: `pay {id,kind,n,x,z}`, `landClaimed {id,n,x,z}`, `beaconLit {id}`, `oreBroken {o,x,z}`, `boom {x,z,r,kind}`, `launch {x,z,x2,z2}`, `land {x,z,r}`, `bolt {x,z,x2,z2,chain}`, `rise {x,z}`, `bladeHot`, `moonFull {on}`, `combo {id,name}` (every trigger, `first: true` once), `secretStep {i}`, `secretFound`.
`blast` and `boom` are the hero's own explosions (never in WARN).

## Required functions between owners
- hero.js mines: when no enemy is in range and an ore is within range, hero.js swings and calls `mining.hitOre(G, o, dmg)`.
- hero.js blade hits also call `lands.onBladeHit(G, x, z, r, heavy)` once per swing (mushrooms, brambles react).
- mining.js: `hitOre(G, o, dmg, src)`. lands.js: `onBladeHit(G, x, z, r, heavy)`, `padFor(G, id)`.
- enemies.js: `spawnRing(G, kind, opts)` spawns in the dark near the hero, just outside the land. director.js and boss.js use it.
- input.js: `createInput(el, {onFirst})` returns `{read(G), stick:{active,x,y,dx,dy}, trigger()}`. stick is in CSS pixels for the UI to draw. A tap anywhere, `trigger()`, Space or a second finger fires the skill. WASD and arrows move.
- view.js: `createView({canvas,G,clock})` returns `{render(dt,alpha), resize(w,h,dpr), project(x,y,z) -> {x,y,visible}}` (CSS pixels). Interpolate moving things between px,pz and x,z with alpha.
- audio.js: `createAudio(G)` returns `{unlock(), setMuted(b), muted}`. Everything synthesised with WebAudio, silent until unlock.
- ui.js: `createUI({root,G,view,input,audio,actions})` returns `{update(dt)}`. actions: `start()`, `restart()`, `setPaused(b)`, `started`.

## Save (`localStorage['nobodys-kingdom']`)
`{v:1, seed, t, phase, lands:{id:{owned,lit,paid,hp}}, res, skill:{unlocked,id,charge,infusion}, stats, flags, hp}`.
save.js is pure except loadSave/writeSave/clearSave and runs in Node. Missing or broken data is tolerated (fall back per field, bad JSON or wrong version = null).
After loading, the hero stands at the hearth. A reload in 'siege' repeats the current wave, in 'boss' the fight starts over.
