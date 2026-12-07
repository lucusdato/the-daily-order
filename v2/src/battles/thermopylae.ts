import type { BattleDef, PropDef } from '../sim/types.ts';
import { nearestGoatPathPoint } from '../sim/stats.ts';

/** Gulf of Malis shoreline along northern edge — dips inward at the Middle Gate (x=620) */
export function thermopylaeSeaY(x: number): number {
  const pinch = Math.exp(-Math.pow((x - 620) / 185, 2)) * 82;
  return 210 + pinch + Math.sin(x * 0.011) * 14;
}

/** Mt. Kallidromos steep limestone cliff along southern edge — rises northward at the Middle Gate */
export function thermopylaeCliffY(x: number): number {
  const pinch = Math.exp(-Math.pow((x - 620) / 195, 2)) * 102;
  return 562 - pinch + Math.cos(x * 0.013) * 12;
}

export const ANOPAEA_PATH: Array<[number, number]> = [
  [180, 545],
  [275, 655],
  [440, 745],
  [640, 780],
  [840, 748],
  [978, 655],
  [1028, 512],
];

function buildThermopylaeProps(): PropDef[] {
  const props: PropDef[] = [];
  const fakeBattle = { goatPath: ANOPAEA_PATH } as BattleDef;

  // Phocian dry-stone defensive wall stacked across the Middle Gate (x=654)
  for (let y = 308; y <= 452; y += 36) {
    props.push({
      spriteKey: 'phocian-wall',
      x: 656,
      y,
      scale: 0.27,
      flip: y % 72 === 0,
    });
  }

  // Coastal reeds & Aegean rocks along Gulf of Malis
  for (let x = 90; x <= 1160; x += 140) {
    props.push({
      spriteKey: x % 280 === 90 ? 'reeds' : 'rock',
      x,
      y: thermopylaeSeaY(x) - 4,
      scale: x % 280 === 90 ? 0.36 : 0.28,
      flip: x > 600,
    });
  }

  // Mt. Kallidromos boulders, cypress & olive groves — keeping clear sightlines over both the Middle Gate and the Anopaea Goat Path!
  const rand = (s: number) => {
    const v = Math.sin(s * 91.7 + 157.3) * 43758.5453;
    return v - Math.floor(v);
  };
  let seed = 3;
  for (let y = 555; y <= 885; y += 78) {
    for (let x = 65; x <= 1175; x += 96) {
      seed++;
      const jx = x + (rand(seed) - 0.5) * 28;
      const jy = y + (rand(seed + 11) - 0.5) * 22;
      // Leave generous clear sightline south of the coastal pass so trees never obscure the Middle Gate!
      if (jy < thermopylaeCliffY(jx) + 64) continue;
      // Leave wide unobstructed corridor along the Anopaea Goat Path (especially on its foreground/southern side)
      const nearPath = nearestGoatPathPoint(fakeBattle, jx, jy);
      if (nearPath.d < 92) continue;
      if (jy > nearPath.cy && jy - nearPath.cy < 118 && Math.abs(jx - nearPath.cx) < 72) continue;
      const r = rand(seed + 29);
      const spriteKey = r < 0.62 ? 'rock' : r < 0.84 ? 'olive-1' : 'cypress';
      props.push({
        spriteKey,
        x: jx,
        y: jy,
        scale: spriteKey === 'rock' ? 0.36 + rand(seed + 7) * 0.16 : 0.32 + rand(seed + 17) * 0.12,
        flip: rand(seed + 41) > 0.5,
      });
    }
  }

  // Persian camp pavilions far west
  props.push(
    { spriteKey: 'tent-hannibal', x: 74, y: 315, scale: 0.48 },
    { spriteKey: 'tent-carthage', x: 64, y: 472, scale: 0.44, flip: true },
  );

  // Greek supply camp behind the pass (east)
  props.push(
    { spriteKey: 'tent-rome', x: 1095, y: 345, scale: 0.42 },
    { spriteKey: 'olive-2', x: 1135, y: 448, scale: 0.5 },
  );

  return props;
}

export const THERMOPYLAE_BATTLE: BattleDef = {
  id: 'thermopylae',
  orderNumber: 3,
  name: 'Thermopylae',
  tagline: 'The Hot Gates',
  year: '480 BC',
  date: 'August 480 BC',
  place: 'Malis, central Greece',
  war: 'Greco-Persian Wars',
  difficulty: 'Heroic',
  worldWidth: 1240,
  worldHeight: 920,
  playerFaction: 'Greeks',
  playerCommander: 'King Leonidas',
  enemyFaction: 'Persia',
  enemyCommander: 'King Xerxes I',
  playerColor: '#b82924',
  enemyColor: '#7b2a6c',
  terrainKey: 'plain',
  groundTint: '#b4a362',
  surroundColor: '#252116',
  weather: 'sun',
  rallyName: 'Molon Labe',
  initialSelectId: 'g_spartan_1',
  initialMomentumShare: 38,
  holdDuration: 110,
  holdVictoryTitle: 'The Gates Held',
  holdVictorySubtitle: 'You stalled the Great King long enough for the Greek fleet and cities to mobilize!',
  groupLabels: {
    1: 'Spartans',
    2: 'Thespians',
    3: 'Allies',
    4: 'Phocians',
    5: 'Reserve',
    6: 'Leonidas',
  },
  briefingHook:
    'King Xerxes leads the largest army of the ancient world toward Athens. Plug the narrow coastal pass between the Gulf of Malis and Mt. Kallidromos—and watch the hidden goat path behind you.',
  briefingForces: [
    {
      label: 'Spartan 300',
      key: 1,
      text: 'Professional bronze-clad phalanx. Enormous shields deflect 62% of frontal arrows. Brace (<kbd>H</kbd>) inside the narrow Middle Gate!',
    },
    {
      label: 'Thespian Volunteers',
      key: 2,
      text: 'Staunch hoplites standing just behind the wall. Swap them into the front rank when Spartans grow exhausted.',
    },
    {
      label: 'Allied Greek Hoplites',
      key: 3,
      text: 'Fresh citizen-soldiers ready to rotate into the gate—or rush south if the mountain path is breached.',
    },
    {
      label: 'Phocian Path Guard',
      key: 4,
      text: 'Posted high on the <em>Anopaea Goat Path</em>. Hold that narrow track when Persian Immortals try to flank behind you!',
    },
    {
      label: 'King Leonidas',
      key: 6,
      text: 'Stand right behind the front phalanx to raise morale and roar <em>Molon Labe</em> (<kbd>B</kbd>).',
    },
  ],
  briefingSituation:
    'At the Middle Gate, Persia’s vast numbers cannot surround you. <strong>Win by holding the pass for 01:50</strong> (buying Greece time to mobilize) <em>or</em> breaking the Persian assault. Rotate tired hoplites out so they catch their breath, and do NOT neglect the Anopaea goat path in the south!',
  openingLogs: [
    'August 480 BC — Persian drums echo west of the Hot Gates. Hold the Middle Gate for 01:50 to buy Greece time!',
    'Tip: Brace Spartans (1) at the stone wall (H), rotate fresh Thespians/Allies (2/3) when stamina drops, and watch the southern goat path (4)!',
  ],
  victoryTitle: 'Xerxes Thrown Back',
  victoryEchoTitle: 'The Hot Gates Legend',
  defeatTitle: 'The Pass Falls',
  victorySubtitle: 'Wave after wave shattered against bronze shields and Greek spears at the Middle Gate.',
  defeatSubtitle: 'Overwhelmed in the pass, the Greek rearguard falls—yet every minute won hardened Greece’s resolve.',
  takeaway: {
    heading: 'Pick the arena where their scale cannot reach',
    body: 'A giant empire dominates the open plain, but in a pass only a few dozen metres wide, excess numbers sit idle in the queue. Yet every strong moat has a quiet back door—here, the Anopaea goat path.',
  },
  seaNorthEdge: thermopylaeSeaY,
  cliffSouthEdge: thermopylaeCliffY,
  goatPath: ANOPAEA_PATH,
  goatPathWidth: 50,
  stoneWall: { x: 656, y1: 298, y2: 462 },
  axis: 'ew',
  terrainTracks: [
    { pts: [[40, 392], [320, 386], [620, 382], [900, 392], [1200, 398]], width: 46, color: 'rgba(196, 174, 118, 0.42)' },
  ],
  terrainPatches: [
    [620, 382, 130, 85, 'rgba(186, 162, 102, 0.25)'],
    [220, 390, 180, 120, 'rgba(164, 138, 84, 0.22)'],
    [980, 395, 160, 110, 'rgba(148, 136, 78, 0.2)'],
  ],
  mapLabels: [
    { text: 'GULF OF MALIS', rx: 0.36, ry: 0.14 },
    { text: 'MIDDLE GATE', rx: 0.46, ry: 0.33 },
    { text: 'ANOPAEA PATH', rx: 0.43, ry: 0.88 },
    { text: 'PERSIA', rx: 0.05, ry: 0.46 },
    { text: 'TO ATHENS →', rx: 0.81, ry: 0.46 },
  ],
  hillZones: [
    { x: 695, y: 392, rx: 95, ry: 68, height: 10 },
    { x: 640, y: 780, rx: 140, ry: 60, height: 16 },
  ],
  squads: [
    // ==================== GREEKS (PLAYER) ====================
    {
      id: 'g_spartan_1',
      side: 'player',
      name: 'Spartan 300 (North)',
      shortName: 'Spartans (N)',
      roleDesc: 'Elite bronze-clad hoplites. Huge aspides shields deflect 62% of frontal arrows.',
      archetype: 'phalanx',
      spriteKey: 'g-spartan',
      portraitKey: 'g-spartan',
      count: 8,
      x: 618,
      y: 350,
      facing: Math.PI,
      formation: 'deep',
      defaultGroup: 1,
      statsOverride: { maxHp: 158, attack: 18.5, armor: 10.5, moraleMax: 136, missileBlock: 0.66 },
    },
    {
      id: 'g_spartan_2',
      side: 'player',
      name: 'Spartan 300 (South)',
      shortName: 'Spartans (S)',
      roleDesc: 'Seals the southern half of the Middle Gate. Rotate back before stamina hits zero!',
      archetype: 'phalanx',
      spriteKey: 'g-spartan',
      portraitKey: 'g-spartan',
      count: 8,
      x: 618,
      y: 416,
      facing: Math.PI,
      formation: 'deep',
      defaultGroup: 1,
      statsOverride: { maxHp: 158, attack: 18.5, armor: 10.5, moraleMax: 136, missileBlock: 0.66 },
    },
    {
      id: 'g_thespians',
      side: 'player',
      name: 'Thespian Hoplites',
      shortName: 'Thespians',
      roleDesc: '700 volunteers from Thespiae who stood to the end. Ideal fresh rotation for the wall.',
      archetype: 'phalanx',
      spriteKey: 'g-ally',
      portraitKey: 'g-ally',
      count: 8,
      x: 724,
      y: 384,
      facing: Math.PI,
      formation: 'line',
      defaultGroup: 2,
      statsOverride: { maxHp: 150, attack: 16.5, armor: 9.5, moraleMax: 132, missileBlock: 0.58 },
    },
    {
      id: 'g_allies_1',
      side: 'player',
      name: 'Peloponnesian Allies (N)',
      shortName: 'Allies (N)',
      roleDesc: 'Citizen hoplites—rotate them through the gate to let Spartans catch their breath.',
      archetype: 'phalanx',
      spriteKey: 'g-ally',
      portraitKey: 'g-ally',
      count: 7,
      x: 806,
      y: 344,
      facing: Math.PI,
      formation: 'line',
      defaultGroup: 3,
      statsOverride: { maxHp: 138, attack: 15, armor: 8.5, moraleMax: 116, missileBlock: 0.54 },
    },
    {
      id: 'g_allies_2',
      side: 'player',
      name: 'Allied Hoplites (S)',
      shortName: 'Allies (S)',
      roleDesc: 'Positioned to reinforce either the Middle Gate or the eastern exit of the goat path.',
      archetype: 'phalanx',
      spriteKey: 'g-ally',
      portraitKey: 'g-ally',
      count: 7,
      x: 806,
      y: 432,
      facing: Math.PI,
      formation: 'line',
      defaultGroup: 3,
      statsOverride: { maxHp: 138, attack: 15, armor: 8.5, moraleMax: 116, missileBlock: 0.54 },
    },
    {
      id: 'g_phocians',
      side: 'player',
      name: 'Phocian Path Guard',
      shortName: 'Phocians',
      roleDesc: '1,000 local mountaineers guarding the secret Anopaea goat track above the pass.',
      archetype: 'phalanx',
      spriteKey: 'g-ally',
      portraitKey: 'g-phocian',
      count: 6,
      x: 642,
      y: 778,
      facing: Math.PI,
      formation: 'line',
      defaultGroup: 4,
      statsOverride: { maxHp: 112, attack: 13.5, armor: 6.5, speed: 68, moraleMax: 95, missileBlock: 0.42 },
    },
    {
      id: 'g_leonidas',
      side: 'player',
      name: 'King Leonidas',
      shortName: 'Leonidas',
      roleDesc: 'Spartan king fighting behind the front rank. Sounds Molon Labe (B) to rally morale.',
      archetype: 'commander',
      spriteKey: 'g-cmd',
      portraitKey: 'g-cmd',
      count: 4,
      x: 678,
      y: 384,
      facing: Math.PI,
      formation: 'line',
      defaultGroup: 6,
      statsOverride: { maxHp: 210, attack: 20, armor: 11.5, moraleMax: 165, missileBlock: 0.6, spriteScale: 52 },
    },

    // ==================== PERSIA (ENEMY) ====================
    {
      id: 'p_mede_1',
      side: 'enemy',
      name: 'Medes Vanguard (N)',
      shortName: 'Medes (N)',
      roleDesc: 'First-wave levies with light wicker shields and short spears.',
      archetype: 'light_inf',
      spriteKey: 'p-mede',
      portraitKey: 'p-mede',
      count: 11,
      x: 375,
      y: 342,
      facing: 0,
      formation: 'deep',
      aiRole: 'per_wave1_n',
      statsOverride: { maxHp: 112, attack: 15.5, armor: 4.5, moraleMax: 108 },
    },
    {
      id: 'p_mede_2',
      side: 'enemy',
      name: 'Cissian Vanguard (S)',
      shortName: 'Cissians (S)',
      roleDesc: 'Brave light infantry ordered to seize the Spartans alive on Day 1.',
      archetype: 'light_inf',
      spriteKey: 'p-mede',
      portraitKey: 'p-mede',
      count: 11,
      x: 375,
      y: 428,
      facing: 0,
      formation: 'deep',
      aiRole: 'per_wave1_s',
      statsOverride: { maxHp: 112, attack: 15.5, armor: 4.5, moraleMax: 108 },
    },
    {
      id: 'p_arch_1',
      side: 'enemy',
      name: 'Persian Archers',
      shortName: 'Archers (1)',
      roleDesc: 'Dense clouds of light arrows—famed to blot out the sun, yet bronze shields turn most aside.',
      archetype: 'archer',
      spriteKey: 'p-arch',
      portraitKey: 'p-arch',
      count: 8,
      x: 270,
      y: 388,
      facing: 0,
      formation: 'line',
      aiRole: 'per_arch_1',
      statsOverride: { range: 265, missileDamage: 13.5, reloadTime: 2.3, ammo: 28, armor: 1.5, moraleMax: 78 },
    },
    {
      id: 'p_mass_1',
      side: 'enemy',
      name: 'Imperial Levy (N)',
      shortName: 'Levy (N)',
      roleDesc: 'Second-wave infantry surging into the narrow bottleneck.',
      archetype: 'light_inf',
      spriteKey: 'p-mede',
      portraitKey: 'p-mede',
      count: 11,
      x: 205,
      y: 325,
      facing: 0,
      formation: 'deep',
      aiRole: 'per_wave2_n',
      statsOverride: { maxHp: 124, attack: 16.8, armor: 5, moraleMax: 116 },
    },
    {
      id: 'p_mass_2',
      side: 'enemy',
      name: 'Imperial Levy (S)',
      shortName: 'Levy (S)',
      roleDesc: 'Second wave kept back until the first breaks on the Spartan spears.',
      archetype: 'light_inf',
      spriteKey: 'p-mede',
      portraitKey: 'p-mede',
      count: 11,
      x: 205,
      y: 446,
      facing: 0,
      formation: 'deep',
      aiRole: 'per_wave2_s',
      statsOverride: { maxHp: 124, attack: 16.8, armor: 5, moraleMax: 116 },
    },
    {
      id: 'p_imm_front',
      side: 'enemy',
      name: 'The Immortals (Gate)',
      shortName: 'Immortals (F)',
      roleDesc: 'Xerxes’ elite 10,000 royal guard in scale armor. Hard-hitting frontal assault wave.',
      archetype: 'heavy_inf',
      spriteKey: 'p-immortal',
      portraitKey: 'p-immortal',
      count: 10,
      x: 132,
      y: 356,
      facing: 0,
      formation: 'deep',
      aiRole: 'per_imm_front',
      statsOverride: { maxHp: 185, attack: 23, armor: 9, speed: 68, moraleMax: 145, spriteScale: 48 },
    },
    {
      id: 'p_imm_path',
      side: 'enemy',
      name: 'The Immortals (Anopaea)',
      shortName: 'Immortals (P)',
      roleDesc: 'Guided by Ephialtes over the mountain goat path to strike the Greeks from behind!',
      archetype: 'heavy_inf',
      spriteKey: 'p-immortal',
      portraitKey: 'p-immortal',
      count: 11,
      x: 186,
      y: 536,
      facing: 0.7,
      formation: 'line',
      aiRole: 'per_imm_path',
      statsOverride: { maxHp: 182, attack: 21.5, armor: 8.5, speed: 82, moraleMax: 142, spriteScale: 48 },
    },
    {
      id: 'p_xerxes',
      side: 'enemy',
      name: 'Xerxes’ Royal Guard',
      shortName: 'Xerxes Guard',
      roleDesc: 'Watches beneath the golden winged eagle standard behind the Persian mass.',
      archetype: 'commander',
      spriteKey: 'p-cmd',
      portraitKey: 'p-cmd',
      count: 4,
      x: 92,
      y: 428,
      facing: 0,
      formation: 'line',
      aiRole: 'per_cmd',
      statsOverride: { maxHp: 175, armor: 8, moraleMax: 130, spriteScale: 52 },
    },
  ],
  props: buildThermopylaeProps(),
  labels: [
    { x: 520, y: 120, title: 'Gulf of Malis', note: 'Sea guards your right—the Greek fleet blocks Artemisium off-map.' },
    { x: 636, y: 318, title: 'The Middle Gate', note: 'Narrowest choke point. Two braced phalanx squads seal it shut.' },
    { x: 642, y: 822, title: 'Anopaea Goat Path', note: 'Hidden mountain track leading behind your wall. Guard it!' },
    { x: 250, y: 740, title: 'Mt. Kallidromos', note: 'Impassable limestone cliffs protecting your southern flank.' },
    { x: 1110, y: 392, title: 'Road to Athens', note: 'Keep Persia from breaking east while the Greek cities mobilize.' },
  ],
  beats: [
    {
      id: 'th_hold_gate',
      title: 'Plug the Hot Gates',
      hint: 'Hold the narrow Middle Gate stone wall with braced hoplites under Persian pressure.',
      desc: 'Bronze shields lock across the Middle Gate—Persia’s numbers sit idle!',
      historyNote: 'Leonidas rebuilt the ancient Phocian wall at the narrowest point of the pass, turning a battle of 100,000 against 7,000 into a few dozen spears face-to-face.',
      weight: 20,
      momentumBoost: 5,
    },
    {
      id: 'th_break_medes',
      title: 'Throw Back the Medes',
      hint: 'Break or rout both first-wave Medes and Cissian infantry divisions.',
      desc: 'The first Persian wave shatters against longer Greek spears!',
      historyNote: 'Herodotus writes that Xerxes sent the Medes to take the Greeks alive; they fought all day in heaps of dead, proving Persia had many people but few armored hoplites.',
      weight: 20,
      momentumBoost: 5,
    },
    {
      id: 'th_rotate_line',
      title: 'Rotate the Phalanx',
      hint: 'Engage fresh allied hoplites (Thespians or Allies) in melee alongside or relieving the Spartans.',
      desc: 'Fresh Greek contingents step into the front rank—stamina stays sharp!',
      historyNote: 'The Greeks lasted two full days because city-state contingents rotated in shifts through the narrow front so no unit collapsed from heat and exhaustion.',
      weight: 20,
      momentumBoost: 5,
    },
    {
      id: 'th_guard_path',
      title: 'Intercept the Goat Path',
      hint: 'Meet the flanking Immortals on the southern Anopaea mountain track before they exit behind you!',
      desc: 'The Phocians caught the Immortals on the hidden Anopaea track!',
      historyNote: 'Historically, the 1,000 Phocians panicked in the pre-dawn dark and pulled back to a hilltop, letting the Immortals slip past untouched. Holding the track changes everything.',
      weight: 22,
      momentumBoost: 6,
    },
    {
      id: 'th_immortals',
      title: 'Humiliate the Immortals',
      hint: 'Defeat or rout the frontal Immortal royal guard in the pass.',
      desc: 'Even Xerxes’ famed Immortals recoil from the Spartan spearwall!',
      historyNote: 'Xerxes reportedly leapt from his throne three times in terror as the Spartans feigned retreats, wheeled about, and cut down his elite Immortals.',
      weight: 18,
      momentumBoost: 4,
    },
  ],
  prologue: {
    when: '490 – 480 BC',
    title: 'The Great King comes west',
    text: 'Ten years after Marathon, King Xerxes marched a vast imperial army and fleet around the Aegean to conquer Greece. Because the Olympic Games and a Spartan festival were underway, King Leonidas led an advance guard of roughly 7,000 Greeks—anchored by 300 royal Spartans—to hold the coastal pass at Thermopylae.',
  },
  phases: [
    {
      when: 'August 480 BC',
      title: 'Plug the Hot Gates',
      move: 'The Greeks rebuild the Phocian wall at the Middle Gate, anchored by the Gulf of Malis on one flank and Mt. Kallidromos on the other. 1,000 Phocians watch the high mountain track.',
      why: 'In open country Persia would surround them in minutes. In a narrow pass, only the quality of the front rank matters.',
      enemyView: 'Xerxes waited four days expecting the tiny Greek band to flee at the sight of his camp.',
      positions: {
        g_spartan_1: { x: 618, y: 350 }, g_spartan_2: { x: 618, y: 416 },
        g_thespians: { x: 724, y: 384 }, g_allies_1: { x: 806, y: 344 },
        g_allies_2: { x: 806, y: 432 }, g_phocians: { x: 642, y: 778 },
        g_leonidas: { x: 678, y: 384 },
        p_mede_1: { x: 375, y: 342 }, p_mede_2: { x: 375, y: 428 },
        p_arch_1: { x: 270, y: 388 }, p_mass_1: { x: 205, y: 325 },
        p_mass_2: { x: 205, y: 446 }, p_imm_front: { x: 132, y: 356 },
        p_imm_path: { x: 186, y: 536 }, p_xerxes: { x: 92, y: 428 },
      },
    },
    {
      when: 'Days 1 & 2',
      title: 'Waves break on bronze',
      move: 'Medes, Cissians, and even the elite Immortals crash into the Middle Gate and are thrown back. The Greeks rotate fresh contingents through the wall while bronze shields shed Persian arrows.',
      why: 'Longer spears, heavier armor, and managed stamina kept the Greek front lethal hour after hour.',
      enemyView: 'Xerxes kept feeding better troops into the same bottleneck without solving the geometry.',
      positions: {
        g_spartan_1: { x: 612, y: 350 }, g_spartan_2: { x: 612, y: 416 },
        g_thespians: { x: 672, y: 384 }, g_allies_1: { x: 760, y: 344 },
        g_allies_2: { x: 760, y: 432 }, g_phocians: { x: 642, y: 778 },
        g_leonidas: { x: 650, y: 384 },
        p_mede_1: { x: 552, y: 350, status: 'ko' }, p_mede_2: { x: 552, y: 416, status: 'ko' },
        p_arch_1: { x: 385, y: 388 }, p_mass_1: { x: 320, y: 345 },
        p_mass_2: { x: 320, y: 430 }, p_imm_front: { x: 485, y: 384, status: 'ko' },
        p_imm_path: { x: 186, y: 536 }, p_xerxes: { x: 110, y: 428 },
      },
      arrows: [
        { side: 'enemy', pts: [[385, 350], [545, 350]] },
        { side: 'enemy', pts: [[385, 416], [545, 416]] },
      ],
    },
    {
      when: 'Night of Day 2',
      title: 'The Anopaea goat path',
      move: 'A local traitor, Ephialtes, guides the Immortals over the hidden Anopaea track in the dark. The Phocians withdraw to a ridge expecting an attack, and the Immortals march straight past.',
      why: 'Every strong defense has a quiet back door. The plan broke where local knowledge met the least-watched guard.',
      enemyView: 'A risky night march turned an impossible frontal shoving match into a classic encirclement.',
      positions: {
        g_spartan_1: { x: 618, y: 350 }, g_spartan_2: { x: 618, y: 416 },
        g_thespians: { x: 702, y: 384 }, g_allies_1: { x: 806, y: 344 },
        g_allies_2: { x: 806, y: 432 }, g_phocians: { x: 560, y: 705 },
        g_leonidas: { x: 668, y: 384 },
        p_mede_1: { x: 320, y: 340, status: 'exit' }, p_mede_2: { x: 320, y: 430, status: 'exit' },
        p_arch_1: { x: 400, y: 388 }, p_mass_1: { x: 420, y: 350 },
        p_mass_2: { x: 420, y: 424 }, p_imm_front: { x: 340, y: 384 },
        p_imm_path: { x: 840, y: 745 }, p_xerxes: { x: 130, y: 428 },
      },
      arrows: [
        { side: 'enemy', dashed: true, pts: [[186, 536], [440, 745], [640, 780], [840, 745]] },
      ],
    },
    {
      when: 'Dawn, Day 3',
      title: 'Last stand & Salamis',
      move: 'Warned that the pass is turned, Leonidas sends the main Greek army south to fight another day. His 300 Spartans and 700 Thespians hold the road until surrounded and overwhelmed.',
      why: 'Though the pass fell, the delay saved the Greek army and forged a legend. That autumn the Greek fleet crushed Persia at Salamis.',
      enemyView: 'A costly tactical victory—Persia lost thousands including two of Xerxes’ brothers, plus vital weeks of campaign season.',
      positions: {
        g_spartan_1: { x: 670, y: 365, status: 'ko' }, g_spartan_2: { x: 670, y: 410, status: 'ko' },
        g_thespians: { x: 718, y: 386, status: 'ko' }, g_allies_1: { x: 1180, y: 355, status: 'exit' },
        g_allies_2: { x: 1180, y: 425, status: 'exit' }, g_phocians: { x: 560, y: 705 },
        g_leonidas: { x: 688, y: 386, status: 'ko' },
        p_mede_1: { x: 320, y: 340, status: 'exit' }, p_mede_2: { x: 320, y: 430, status: 'exit' },
        p_arch_1: { x: 510, y: 388 }, p_mass_1: { x: 615, y: 358 },
        p_mass_2: { x: 615, y: 415 }, p_imm_front: { x: 575, y: 385 },
        p_imm_path: { x: 778, y: 392 }, p_xerxes: { x: 260, y: 420 },
      },
      arrows: [
        { side: 'player', dashed: true, pts: [[820, 385], [1160, 385]] },
        { side: 'enemy', pts: [[840, 745], [1020, 515], [790, 395]] },
      ],
    },
  ],
};
