# The Daily Order v2 — Quality & Decision Playbook

Every architectural decision, asset choice, UI tweak, and release build **must** be graded against this playbook before telling the user to test on their iPhone.

---

## Part 1: The Six Non-Negotiable Pillars (Grade 1–10 Each)

Nothing ships at **< 8/10** without explicitly calling out the gap and why.

1. **Unified Camera, Lighting & Art Style ("Zero Frankenstein Rule")**
   - Single camera angle across terrain, buildings, props, projectiles, and characters.
   - Single warm directional key sunlight + cool sky/ground Mediterranean shadow bounce (never dead black/grey shadows).
   - Zero mixing of flat 2D vector scribbles, bare CG cylinders/spheres/cones, or raw un-beveled boxes.

2. **Clash Vinyl-Toy Craft & Vertical Slice Focus (`Cannae` First)**
   - Prove 10/10 visual cohesion, sculpting, and feel on **1 flagship arena (`Cannae 216 BC`)** before multiplying work onto secondary arenas.
   - Sculpted Clash proportions (~2.7 heads tall, flared tunics, curved cylindrical Roman Scutums, beveled Montefortino/Galea helmets, wolf-pelt Velites hoods, curved tusked/armored War Elephant with timber howdah, beveled castle quoins & flared canopies).
   - Vertex-painted warm-top / cool-bottom gradients + satin Fresnel rim gleam (`clash-vinyl-v1`), calm sunlit Apulian meadow (zero loud checkerboards), organic curved river with elongated current ribbons (zero polka dots), multi-cluster olive/pine/cypress foliage, and clean **soft ground shadow ovals without harsh debug ground rings**.

3. **10-Second Toy Feel First ("Disney" Pose Animation & Flash VFX)**
   - Tactile card drag-to-drop with **touch thumb-lift (`-42px`)**, live curved deploy highlight, animated march-intent path preview, and bow-range / zone-synergy indicators.
   - Smooth **60Hz/120Hz sub-tick interpolation** (`prevX/Y/Facing/Stride` over 30Hz sim), non-teleporting **curved-river bridge funneling** (`routePointAcrossRiver` + `onSameBridgeSpan`), and **symmetric capped crowd separation (`≤ 3.6px/tick`)** so units glide smoothly without snaps or river wedges.
   - Pose-to-pose combat timing: coiled anticipation pullback with brief read hold → **1–2 frame explosive strike snap** paired with **2D Flash crescent slash smears / lance thrust streaks / impact starbursts** → crisp follow-through settle, plus restrained warm impact glint (`hitFlash`) so hero units like the War Elephant keep full surface legibility when struck.
   - Rhythmic foot-plant squash-and-stretch, footstep/hoof dust puffs, elastic squash-and-stretch tower hit wobbles, progressive `<65%` / `<35%` **painted branching stone crack decals** & rising smoke plumes, and **charred scorch craters + sculpted mossy rubble piles** on tower collapse.

4. **Native App Store Craft**
   - Custom crisp, dark-outlined SVG game icons ONLY — **zero raw OS/Apple system emojis** in buttons, HUD badges, or headers. Thick dark ink stays cleanly in the 2D HUD & portrait chrome; in-world 3D stays lineless sculpted vinyl.
   - Full-bleed edge-to-edge 3D diorama scene scaling cleanly across portrait iPhones (`390×844` / `430×932`) with spacing/de-clumping on simultaneous damage popups.

5. **Mandatory Visual Self-Critique Gate & Hard Grading Ceiling**
   - Never treat `npm run build` as proof that a visual change looks good.
   - **Automatic `≤ 5/10` Ceiling Rule:** Score automatically caps at **≤ 5/10** if ANY of these appear in live `390×844` screenshots: bare primitive trees/cylinders, loud harsh checkerboard ground, polka-dot river patterns, harsh debug unit circles, or combat frames missing visible strike smear/dust/impact VFX.
   - Capture and critically inspect real `390×844` screenshots across:
     1. Cannae Opening Vista
     2. Active Live Mid-Combat Clash (sculpted units, shadows, crescent smears, starbursts, dust puffs, legible popups)
     3. Damaged / Destroyed Tower (smoke + scorch crater + mossy rubble)

6. **Ruthless Art-Director Honesty**
   - Always report an honest **1–10 Scorecard** across all 6 pillars, explicitly calling out any remaining visual flaws instead of hyping incremental work.

---

## Part 2: 5-Question Pre-Decision Gate (Ask Before Coding)

1. Does this decision preserve **single-camera Clash vinyl-toy sculpting, warm sun / cool shadow lighting, and calm turf value separation**?
2. Does it make the **core 10-second loop** palpably juicier through pose-to-pose anticipation/strike timing and Flash VFX?
3. Are **in-world 3D elements free of debug rings/raw cylinders**, while HUD chrome stays crisp SVG & de-clumped?
4. Does it run smoothly on **iPhone Safari (`390×844`)** with zero WebGL warnings or per-spawn stalls?
5. Have I inspected the real `390×844` opening, mid-combat, and rubble screenshots before reporting done?

---

## Part 3: Release Scorecard Template

| Pillar | Score (1–10) | Honest Assessment / Next Improvement |
| --- | --- | --- |
| 1. Unified Camera & Clash Style | _/10 | ... |
| 2. Sculpted Craft & Value Control | _/10 | ... |
| 3. Pose Animation & Flash VFX | _/10 | ... |
| 4. Native App Store UI & Popups | _/10 | ... |
| 5. Live 390×844 Visual Check | _/10 | ... |
| 6. Art-Director Honesty | _/10 | ... |
