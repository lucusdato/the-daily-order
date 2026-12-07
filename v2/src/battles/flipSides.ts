import type { BattleDef, BeatDef, BriefingForce, SquadDef } from '../sim/types.ts';

function flippedGroupForSquad(battleId: string, sq: SquadDef): number | undefined {
  if (battleId === 'cannae') {
    if (sq.id === 'r_inf1' || sq.id === 'r_inf2' || sq.id === 'r_inf3') return 1;
    if (sq.id === 'r_inf4') return 2;
    if (sq.id === 'r_cav') return 3;
    if (sq.id === 'r_acav') return 4;
    if (sq.id === 'r_velites') return 5;
    if (sq.id === 'r_paullus' || sq.id === 'r_varro') return 6;
  } else if (battleId === 'agincourt') {
    if (sq.id === 'f_van_l' || sq.id === 'f_van_r') return 1;
    if (sq.id === 'f_main_l' || sq.id === 'f_main_r') return 2;
    if (sq.id === 'f_cav_l' || sq.id === 'f_cav_r') return 3;
    if (sq.id === 'f_xbow') return 4;
    if (sq.id === 'f_cmd') return 6;
  } else if (battleId === 'thermopylae') {
    if (sq.id === 'p_mede_1' || sq.id === 'p_mede_2') return 1;
    if (sq.id === 'p_mass_1' || sq.id === 'p_mass_2') return 2;
    if (sq.id === 'p_imm_front') return 3;
    if (sq.id === 'p_imm_path') return 4;
    if (sq.id === 'p_arch_1') return 5;
    if (sq.id === 'p_xerxes') return 6;
  }
  return 1;
}

function flippedConfig(base: BattleDef): {
  rallyName: string;
  groupLabels: Record<number, string>;
  briefingHook: string;
  briefingForces: BriefingForce[];
  briefingSituation: string;
  openingLogs: [string, string];
  beats: BeatDef[];
  victoryTitle: string;
  victoryEchoTitle: string;
  defeatTitle: string;
  victorySubtitle: string;
  defeatSubtitle: string;
} {
  if (base.id === 'cannae') {
    return {
      rallyName: 'Rome’s Eagles',
      groupLabels: { 1: 'Legions', 2: 'Rear Ranks', 3: 'River Horse', 4: 'Allied Horse', 5: 'Velites', 6: 'Consuls' },
      briefingHook:
        'FLIP SIDES — Command the 86,000-man Roman Republic army at Cannae! Hannibal’s crescent is a trap: punch through his center or neutralize his wings before the jaws close.',
      briefingForces: [
        { label: 'Roman Legions', key: 1, text: 'Massive heavy infantry hammer. Smash straight through the brittle Gauls before the African flanks turn in.' },
        { label: 'Rear Ranks', key: 2, text: 'Swing them outward to intercept Hannibal’s African Veterans instead of crowding the pocket!' },
        { label: 'Roman & Allied Horse', key: 3, text: 'Support your cavalry wings—don’t let Hasdrubal sweep cleanly behind your legions.' },
        { label: 'Consuls Paullus & Varro', key: 6, text: 'Keep at least one Consul alive and rally the Eagles (<kbd>B</kbd>)!' },
      ],
      briefingSituation:
        'Historically Rome walked blindly into Hannibal’s U-shaped cage. Rewrite history by protecting your flanks, breaking the Carthaginian center rapidly, and keeping your Consuls alive!',
      openingLogs: [
        'FLIP SIDES: ROME AT CANNAE — Command the Legions! Break Hannibal’s center before his jaws close!',
        'Tip: Send Rear Ranks (2) to screen the African Veterans instead of crowding into the trap!',
      ],
      victoryTitle: 'History Rewritten: Rome Triumphs!',
      victoryEchoTitle: 'Scourge of Carthage',
      defeatTitle: 'Trapped in Hannibal’s Cage',
      victorySubtitle: 'Your legions shattered Hannibal’s center and broke the Punic trap on the plain of Apulia!',
      defeatSubtitle: 'Just as in 216 BC, Hannibal’s envelopment closed around the Roman Eagles.',
      beats: [
        {
          id: 'flip_can_center',
          title: 'Smash the Crescent',
          hint: 'Break or rout at least two Carthaginian Gallic center squads.',
          desc: 'Roman steel punched clean through Hannibal’s thin center!',
          historyNote: 'Had Rome shattered the Gauls before Hasdrubal returned, Hannibal’s army would have been split in two.',
          weight: 34,
          momentumBoost: 6,
        },
        {
          id: 'flip_can_afr',
          title: 'Blunt the African Jaws',
          hint: 'Break or defeat at least one of Hannibal’s African veteran flank columns.',
          desc: 'You neutralized Hannibal’s veteran flank trap!',
          historyNote: 'Meeting the fresh African columns with reserved maniples prevented the classic flank turn.',
          weight: 33,
          momentumBoost: 6,
        },
        {
          id: 'flip_can_hannibal',
          title: 'Rout the Punic Line',
          hint: 'Break Hannibal’s heavy cavalry or force Hannibal himself from the field.',
          desc: 'Carthage’s nerve breaks—the Second Punic War turns in a single afternoon!',
          historyNote: 'Without cavalry dominance, Hannibal could never seal the Roman rear.',
          weight: 33,
          momentumBoost: 8,
        },
      ],
    };
  }

  if (base.id === 'agincourt') {
    return {
      rallyName: 'Montjoie!',
      groupLabels: { 1: 'Vanguard', 2: 'Main Battle', 3: 'Knights', 4: 'Crossbows', 6: 'd’Albret' },
      briefingHook:
        'FLIP SIDES — Command France’s chivalry at Agincourt! Avoid the historical suicide charge into mud and stakes—bring your Crossbows forward and break the thin English line!',
      briefingForces: [
        { label: 'Dismounted Vanguard', key: 1, text: 'Heavily armored nobles. Don’t exhaust them alone—coordinate with Crossbows!' },
        { label: 'Main Battle', key: 2, text: 'Fresh second wave to press the breach once the English line bends.' },
        { label: 'Mounted Knights', key: 3, text: 'Devastating charge—watch out for sharpened wooden stakes in front of English archers!' },
        { label: 'French Crossbowmen', key: 4, text: 'Historically stuck in the back! Move them forward early to duel the English longbows.' },
      ],
      briefingSituation:
        'Constable d’Albret’s nobles ignored their crossbowmen and charged straight into oak stakes. Use combined arms, protect d’Albret, and crush Henry V’s starving army!',
      openingLogs: [
        'FLIP SIDES: FRANCE AT AGINCOURT — Bring Crossbows (4) forward and watch out for English stakes!',
        'Tip: Don’t throw mounted knights (3) head-on into planted stakes—clear them or strike the center!',
      ],
      victoryTitle: 'History Rewritten: France Prevails!',
      victoryEchoTitle: 'Pride of the Valois',
      defeatTitle: 'Shattered in the Mud',
      victorySubtitle: 'Disciplined French arms broke Henry V’s thin line before the woods of Agincourt!',
      defeatSubtitle: 'Just as on St. Crispin’s Day 1415, mud, arrows, and oak stakes broke French chivalry.',
      beats: [
        {
          id: 'flip_ag_xbow',
          title: 'Unleash the Crossbows',
          hint: 'Advance your French Crossbowmen (4) forward and engage the English with bolts.',
          desc: 'French pavise crossbows answer the English longbows!',
          historyNote: 'Historically, French nobles shoved their own 4,000 crossbowmen to the rear out of sheer aristocratic pride.',
          weight: 34,
          momentumBoost: 6,
        },
        {
          id: 'flip_ag_arch',
          title: 'Silence the Longbows',
          hint: 'Break or rout at least two English longbow squads.',
          desc: 'The English arrow storm falters under French pressure!',
          historyNote: 'Silencing the flanking archers removes England’s decisive crossing fire.',
          weight: 33,
          momentumBoost: 6,
        },
        {
          id: 'flip_ag_henry',
          title: 'Break the English Center',
          hint: 'Break the dismounted English Men-at-Arms or defeat King Henry V.',
          desc: 'The thin English steel wall collapses—the road to Calais is sealed!',
          historyNote: 'Henry fought in the front line; breaking his center ends the English campaign.',
          weight: 33,
          momentumBoost: 8,
        },
      ],
    };
  }

  // Thermopylae Flipped — Command Persia!
  return {
    rallyName: 'For the Great King!',
    groupLabels: { 1: 'Medes', 2: 'Levy', 3: 'Immortals (Gate)', 4: 'Goat Path', 5: 'Archers', 6: 'Xerxes' },
    briefingHook:
      'FLIP SIDES — Command King Xerxes’ vast Persian host at Thermopylae! Pin Leonidas at the Middle Gate while marching your Immortals over the secret Anopaea Goat Path to strike from behind!',
    briefingForces: [
      { label: 'Medes & Levy Waves', key: 1, text: 'Pin the Spartans at the stone wall and bleed their stamina.' },
      { label: 'Immortals (Gate)', key: 3, text: 'Elite royal guard ready to smash exhausted hoplites at the wall.' },
      { label: 'Immortals (Goat Path)', key: 4, text: 'March south along the Anopaea mountain track, break the Phocians, and hit Leonidas in the back!' },
      { label: 'Persian Archers', key: 5, text: 'Pour continuous arrows into the pass—deadliest once the Spartans turn!' },
    ],
    briefingSituation:
      'Frontal assaults alone bleed out against bronze shields. Use Ephialtes’ southern mountain track (Group 4) to turn the pass and surround the Greek rearguard!',
    openingLogs: [
      'FLIP SIDES: PERSIA AT THERMOPYLAE — Pin the Middle Gate while flanking via the southern Anopaea Goat Path (4)!',
      'Tip: Send Goat Path Immortals (4) east along the southern cliff track to surround Leonidas!',
    ],
    victoryTitle: 'History Rewritten: The Hot Gates Fall!',
    victoryEchoTitle: 'Triumph of the Great King',
    defeatTitle: 'Broken on Spartan Bronze',
    victorySubtitle: 'By turning the Anopaea track and surrounding the gate, Persia opened the road to Athens!',
    defeatSubtitle: 'The Spartans held the narrow pass against every imperial wave.',
    beats: [
      {
        id: 'flip_th_path',
        title: 'Turn the Anopaea Track',
        hint: 'Break the Phocian guard on the southern Anopaea mountain path with Group 4.',
        desc: 'The Phocian path guard breaks—the back door to Thermopylae is wide open!',
        historyNote: 'Turning the mountain track transformed a frontal meat-grinder into an encirclement.',
        weight: 34,
        momentumBoost: 6,
      },
      {
        id: 'flip_th_rear',
        title: 'Surround the Middle Gate',
        hint: 'Strike the Greeks in the Middle Gate from the flank or rear.',
        desc: 'Caught between two fires, bronze shields cannot face both ways!',
        historyNote: 'On Day 3, Leonidas’ final stand was encircled from east and west simultaneously.',
        weight: 33,
        momentumBoost: 6,
      },
      {
        id: 'flip_th_spartans',
        title: 'Shatter the Spartan 300',
        hint: 'Break both Spartan phalanx squads or slay King Leonidas.',
        desc: 'The Middle Gate falls—the road to central Greece lies open!',
        historyNote: 'Even in victory, Thermopylae cost Persia days and thousands of royal troops.',
        weight: 33,
        momentumBoost: 8,
      },
    ],
  };
}

export function createFlippedBattle(base: BattleDef): BattleDef {
  if (base.id === 'cannae_tutorial') return base;
  const cfg = flippedConfig(base);

  const squads: SquadDef[] = base.squads.map((sq) => {
    const newSide = sq.side === 'player' ? 'enemy' : 'player';
    return {
      ...sq,
      side: newSide,
      defaultGroup: newSide === 'player' ? flippedGroupForSquad(base.id, sq) : undefined,
      aiRole: newSide === 'enemy' ? `flip_${sq.id}` : undefined,
    };
  });

  const firstPlayer = squads.find((s) => s.side === 'player');

  return {
    ...base,
    id: `${base.id}_flip`,
    playerFaction: base.enemyFaction,
    playerCommander: base.enemyCommander,
    enemyFaction: base.playerFaction,
    enemyCommander: base.playerCommander,
    playerColor: base.enemyColor,
    enemyColor: base.playerColor,
    rallyName: cfg.rallyName,
    initialSelectId: firstPlayer?.id ?? base.initialSelectId,
    initialMomentumShare: 100 - base.initialMomentumShare,
    holdDuration: undefined, // Flipped Thermopylae = attacker breaks the pass!
    groupLabels: cfg.groupLabels,
    briefingHook: cfg.briefingHook,
    briefingForces: cfg.briefingForces,
    briefingSituation: cfg.briefingSituation,
    openingLogs: cfg.openingLogs,
    beats: cfg.beats,
    victoryTitle: cfg.victoryTitle,
    victoryEchoTitle: cfg.victoryEchoTitle,
    defeatTitle: cfg.defeatTitle,
    victorySubtitle: cfg.victorySubtitle,
    defeatSubtitle: cfg.defeatSubtitle,
    squads,
  };
}
