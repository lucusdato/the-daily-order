/**
 * Studio-Grade Clash-of-Clans / Clash-Royale Dynamic Music Engine
 *
 * Built for rich acoustic warmth, real swinging bounce, and unmistakable movement:
 *  - Stereo Convolution Concert-Hall Reverb + Warm Master Compressor (zero dry/beepy synth tone!)
 *  - Pre-baked Karplus-Strong physical-modeled acoustic plucked strings (Lute / Oud / Lyre / Pizzicato)
 *  - Warm Wooden Marimba & Pizzicato Bass doing the iconic Clash "oom-pah" swinging bounce
 *  - Layered Orchestral Brass Horn section + Breathy Wooden Flute / Fife / Pan-Flute with vibrato
 *  - Real-feeling swinging percussion: resonant Timpani, marching Snare with ghost notes & 32nd-note rolls,
 *    Darbuka doum/tek slaps, wooden Claves, Tambourine shimmer
 *  - Full 16-bar (256-step) evolving musical journey per arena:
 *      Section A (Playful Theme) -> Section A' (Harmony & Percussion Lift)
 *      -> Section B (Heroic Anthem Chorus!) -> Section C (Driving Bridge & Snare Roll Build!)
 */

export type ScoreBiomeId = 'cannae' | 'agincourt' | 'thermopylae';

interface SongSection {
  /** 16-step (1 bar) chord root + 5th bass notes (MIDI, 0 = rest) */
  bass: number[];
  /** 16-step chord arpeggio / marimba bounce notes (MIDI, 0 = rest) */
  arp: number[];
  /** 16-step chord pad/stab triads (MIDI arrays, null = rest) */
  chords: Array<number[] | null>;
  /** 64-step (4-bar) catchy melodic phrase (MIDI, 0 = rest) */
  melody: number[];
  /** 64-step (4-bar) harmony / counter-melody response (MIDI, 0 = rest) */
  counter: number[];
}

interface BiomeSong {
  bpm: number;
  swing: number; // 0.08..0.14 for authentic bouncy Clash groove!
  pluckColor: 'oud' | 'lute' | 'lyre';
  leadVoice: 'brass' | 'fife' | 'horn_flute';
  percStyle: 'mediterranean' | 'medieval' | 'aegean';
  /** 4 distinct 4-bar sections = full 16-bar evolving soundtrack! */
  sections: [SongSection, SongSection, SongSection, SongSection];
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ==================== 16-BAR EVOLVING CLASH SOUNDTRACKS ====================

const SONGS: Record<ScoreBiomeId, BiomeSong> = {
  // 1. AGINCOURT (1415 · Medieval Royal Clash of Clans! · G Dorian / G Minor · 126 BPM)
  // Iconic jaunty bouncing tavern-to-battle march with lute, flute/fife, French horns & rolling marching snares!
  agincourt: {
    bpm: 126,
    swing: 0.11,
    pluckColor: 'lute',
    leadVoice: 'fife',
    percStyle: 'medieval',
    sections: [
      // Section 0 (Bars 1-4): Iconic Bouncy Clash Medieval Hook (Gm -> F -> Eb -> D7)
      {
        bass: [43, 0, 0, 43, 50, 0, 43, 0, 41, 0, 0, 41, 48, 0, 41, 0],
        arp:  [67, 0, 70, 74, 0, 70, 67, 0, 65, 0, 69, 72, 0, 69, 65, 0],
        chords: [[55, 58, 62], null, null, null, [55, 58, 62], null, null, null, [53, 57, 60], null, null, null, [53, 57, 60], null, null, null],
        melody: [
          67, 0, 70, 72, 74, 0, 74, 0, 77, 0, 74, 72, 70, 0, 67, 0,
          65, 0, 69, 70, 72, 0, 72, 0, 74, 0, 72, 70, 69, 0, 0, 0,
          67, 0, 70, 74, 79, 0, 77, 0, 74, 0, 72, 70, 72, 0, 74, 0,
          70, 0, 69, 67, 66, 0, 69, 0, 74, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 62, 0, 65, 0,
          0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 62, 0, 65, 69,
          0, 0, 0, 0, 70, 0, 69, 0, 67, 0, 65, 0, 67, 0, 69, 0,
          62, 0, 0, 0, 62, 0, 66, 0, 69, 0, 66, 0, 62, 0, 0, 0,
        ],
      },
      // Section 1 (Bars 5-8): Lifted Call-and-Response (Gm -> Bb -> Cm -> D7)
      {
        bass: [43, 0, 50, 0, 46, 0, 53, 0, 48, 0, 55, 0, 50, 0, 45, 0],
        arp:  [67, 70, 74, 0, 70, 74, 77, 0, 72, 75, 79, 0, 74, 78, 81, 0],
        chords: [[55, 58, 62], null, null, null, [58, 62, 65], null, null, null, [60, 63, 67], null, null, null, [54, 57, 62], null, null, null],
        melody: [
          74, 0, 70, 74, 77, 0, 74, 0, 79, 0, 77, 74, 75, 0, 72, 0,
          74, 0, 72, 70, 69, 0, 70, 72, 74, 0, 0, 0, 79, 0, 77, 0,
          74, 0, 72, 70, 67, 0, 70, 0, 72, 0, 75, 74, 72, 0, 70, 0,
          69, 0, 72, 70, 69, 0, 66, 0, 67, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          67, 0, 0, 0, 70, 0, 0, 0, 72, 0, 0, 0, 67, 0, 0, 0,
          66, 0, 0, 0, 62, 0, 66, 0, 69, 0, 74, 0, 70, 0, 69, 0,
          67, 0, 65, 0, 62, 0, 65, 0, 67, 0, 70, 0, 67, 0, 63, 0,
          62, 0, 66, 0, 69, 0, 74, 0, 67, 0, 70, 0, 74, 0, 0, 0,
        ],
      },
      // Section 2 (Bars 9-12): Heroic Brass Fanfare Chorus! (Eb -> F -> Gm -> Bb / C -> D7!)
      {
        bass: [39, 0, 46, 0, 41, 0, 48, 0, 43, 0, 50, 0, 46, 0, 50, 0],
        arp:  [75, 0, 70, 67, 77, 0, 72, 69, 79, 0, 74, 70, 82, 0, 77, 74],
        chords: [[51, 55, 58], null, null, null, [53, 57, 60], null, null, null, [55, 58, 62], null, null, null, [58, 62, 65], null, [54, 57, 62], null],
        melody: [
          79, 0, 0, 79, 82, 0, 79, 0, 77, 0, 74, 72, 74, 0, 0, 0,
          75, 0, 74, 72, 70, 0, 72, 74, 75, 0, 77, 0, 79, 0, 0, 0,
          82, 0, 0, 79, 77, 0, 74, 0, 75, 0, 72, 70, 74, 0, 70, 0,
          69, 0, 70, 72, 74, 0, 77, 0, 74, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          70, 0, 75, 0, 74, 0, 70, 0, 69, 0, 72, 0, 70, 0, 67, 0,
          67, 0, 70, 0, 65, 0, 69, 0, 70, 0, 72, 0, 74, 0, 70, 0,
          74, 0, 70, 0, 72, 0, 69, 0, 67, 0, 63, 0, 67, 0, 62, 0,
          62, 0, 66, 0, 69, 0, 72, 0, 69, 0, 66, 0, 62, 0, 0, 0,
        ],
      },
      // Section 3 (Bars 13-16): Playful Staccato Breakdown -> Snare Rush Turnaround!
      {
        bass: [43, 0, 0, 46, 48, 0, 50, 0, 43, 0, 0, 46, 50, 48, 46, 45],
        arp:  [67, 74, 70, 74, 67, 74, 72, 74, 67, 74, 70, 74, 66, 69, 74, 78],
        chords: [[55, 58, 62], null, [55, 58, 62], null, null, null, [58, 62, 65], null, [60, 63, 67], null, [55, 58, 62], null, [54, 57, 62], null, [54, 57, 62], null],
        melody: [
          67, 0, 74, 0, 70, 0, 74, 0, 72, 70, 69, 67, 65, 0, 69, 0,
          67, 0, 74, 0, 77, 0, 74, 0, 72, 0, 70, 69, 70, 0, 74, 0,
          79, 0, 77, 74, 75, 0, 72, 0, 74, 0, 70, 67, 72, 0, 69, 0,
          67, 0, 70, 74, 77, 0, 79, 0, 81, 0, 78, 0, 74, 0, 0, 0,
        ],
        counter: [
          0, 0, 67, 0, 0, 0, 67, 0, 65, 0, 0, 0, 62, 0, 65, 0,
          0, 0, 67, 0, 70, 0, 67, 0, 65, 0, 63, 0, 62, 0, 67, 0,
          70, 0, 69, 0, 67, 0, 63, 0, 65, 0, 62, 0, 63, 0, 60, 0,
          62, 0, 66, 0, 69, 0, 72, 0, 74, 0, 72, 0, 69, 0, 66, 0,
        ],
      },
    ],
  },

  // 2. CANNAE (216 BC · Sunlit Punic Caravan & Roman March · D Phrygian Dominant · 124 BPM)
  // Infectious Mediterranean bouncing groove with plucked Oud, crisp Darbuka rhythm & swaggering Roman Brass!
  cannae: {
    bpm: 124,
    swing: 0.09,
    pluckColor: 'oud',
    leadVoice: 'brass',
    percStyle: 'mediterranean',
    sections: [
      // Section 0: Iconic Punic Caravan Bounce (D -> Eb -> D -> C/A)
      {
        bass: [38, 0, 0, 38, 45, 0, 38, 0, 39, 0, 0, 39, 46, 0, 39, 0],
        arp:  [62, 0, 66, 69, 0, 66, 63, 0, 63, 0, 67, 70, 0, 67, 63, 0],
        chords: [[50, 54, 57], null, null, null, [50, 54, 57], null, null, null, [51, 55, 58], null, null, null, [51, 55, 58], null, null, null],
        melody: [
          62, 0, 66, 67, 69, 0, 69, 0, 70, 0, 69, 67, 66, 0, 63, 0,
          62, 0, 63, 66, 69, 0, 74, 0, 70, 0, 69, 67, 66, 0, 0, 0,
          67, 0, 69, 70, 74, 0, 72, 0, 70, 0, 69, 66, 67, 0, 63, 0,
          62, 0, 66, 0, 69, 0, 66, 63, 62, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          0, 0, 0, 0, 62, 0, 66, 0, 63, 0, 0, 0, 62, 0, 0, 0,
          0, 0, 0, 0, 62, 0, 66, 0, 67, 0, 66, 0, 62, 0, 57, 0,
          63, 0, 0, 0, 67, 0, 63, 0, 62, 0, 66, 0, 63, 0, 58, 0,
          57, 0, 62, 0, 66, 0, 63, 0, 57, 0, 62, 0, 0, 0, 0, 0,
        ],
      },
      // Section 1: Roman Legionary Counter-March (Gm -> F -> Eb -> D!)
      {
        bass: [43, 0, 50, 0, 41, 0, 48, 0, 39, 0, 46, 0, 38, 0, 45, 0],
        arp:  [67, 70, 74, 0, 65, 69, 72, 0, 63, 67, 70, 0, 62, 66, 69, 0],
        chords: [[55, 58, 62], null, null, null, [53, 57, 60], null, null, null, [51, 55, 58], null, null, null, [50, 54, 57], null, null, null],
        melody: [
          74, 0, 70, 74, 75, 0, 74, 0, 72, 0, 70, 69, 70, 0, 67, 0,
          70, 0, 69, 67, 66, 0, 69, 0, 74, 0, 0, 0, 70, 0, 69, 0,
          67, 0, 70, 74, 77, 0, 75, 0, 74, 0, 72, 70, 69, 0, 66, 0,
          62, 0, 66, 69, 74, 0, 70, 0, 69, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          67, 0, 0, 0, 70, 0, 0, 0, 65, 0, 0, 0, 63, 0, 0, 0,
          62, 0, 66, 0, 69, 0, 66, 0, 62, 0, 66, 0, 69, 0, 67, 0,
          63, 0, 67, 0, 70, 0, 67, 0, 65, 0, 63, 0, 62, 0, 57, 0,
          57, 0, 62, 0, 66, 0, 69, 0, 66, 0, 62, 0, 0, 0, 0, 0,
        ],
      },
      // Section 2: Hannibal's Elephant Fanfare! (Soaring Upper Register Brass!)
      {
        bass: [38, 0, 45, 38, 39, 0, 46, 39, 43, 0, 50, 43, 45, 0, 38, 0],
        arp:  [74, 0, 69, 66, 75, 0, 70, 67, 79, 0, 74, 70, 78, 0, 74, 69],
        chords: [[50, 54, 57], null, [50, 54, 57], null, [51, 55, 58], null, null, null, [55, 58, 62], null, null, null, [50, 54, 57], null, [57, 61, 64], null],
        melody: [
          74, 0, 0, 74, 78, 0, 79, 0, 81, 0, 79, 78, 75, 0, 74, 0,
          75, 0, 74, 72, 70, 0, 74, 0, 75, 0, 77, 0, 79, 0, 0, 0,
          81, 0, 0, 79, 78, 0, 75, 0, 74, 0, 70, 69, 74, 0, 69, 0,
          66, 0, 69, 70, 74, 0, 78, 0, 74, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          66, 0, 69, 0, 74, 0, 70, 0, 67, 0, 70, 0, 69, 0, 66, 0,
          67, 0, 70, 0, 63, 0, 67, 0, 70, 0, 72, 0, 74, 0, 70, 0,
          74, 0, 70, 0, 69, 0, 66, 0, 67, 0, 63, 0, 66, 0, 62, 0,
          62, 0, 66, 0, 69, 0, 74, 0, 69, 0, 66, 0, 62, 0, 0, 0,
        ],
      },
      // Section 3: Driving Darbuka Breakdown & Build
      {
        bass: [38, 0, 38, 0, 45, 0, 43, 0, 39, 0, 39, 0, 45, 43, 42, 40],
        arp:  [62, 66, 69, 66, 62, 66, 70, 69, 63, 67, 70, 67, 66, 69, 74, 70],
        chords: [[50, 54, 57], null, [50, 54, 57], null, null, null, [51, 55, 58], null, [55, 58, 62], null, [51, 55, 58], null, [50, 54, 57], null, [50, 54, 57], null],
        melody: [
          62, 0, 69, 0, 66, 0, 69, 0, 70, 69, 67, 66, 63, 0, 67, 0,
          62, 0, 69, 0, 74, 0, 70, 0, 69, 0, 67, 66, 69, 0, 74, 0,
          75, 0, 74, 70, 69, 0, 67, 0, 66, 0, 69, 70, 74, 0, 70, 0,
          69, 0, 66, 63, 62, 0, 66, 0, 69, 0, 74, 0, 78, 0, 0, 0,
        ],
        counter: [
          0, 0, 62, 0, 0, 0, 62, 0, 63, 0, 0, 0, 58, 0, 63, 0,
          0, 0, 62, 0, 66, 0, 62, 0, 63, 0, 62, 0, 66, 0, 69, 0,
          70, 0, 67, 0, 66, 0, 63, 0, 62, 0, 66, 0, 69, 0, 67, 0,
          66, 0, 63, 0, 62, 0, 66, 0, 69, 0, 66, 0, 62, 0, 0, 0,
        ],
      },
    ],
  },

  // 3. THERMOPYLAE (480 BC · Aegean Heroic Spartan Clash · E Dorian · 122 BPM)
  // Sparkling Greek Lyre/Bouzouki bounce + booming bronze war-drums + uplifting heroic horn & flute anthem!
  thermopylae: {
    bpm: 122,
    swing: 0.10,
    pluckColor: 'lyre',
    leadVoice: 'horn_flute',
    percStyle: 'aegean',
    sections: [
      // Section 0: Sunlit Aegean Spartan Bounce (Em -> D -> C -> B7/D)
      {
        bass: [40, 0, 0, 40, 47, 0, 40, 0, 38, 0, 0, 38, 45, 0, 38, 0],
        arp:  [64, 0, 67, 71, 0, 67, 64, 0, 62, 0, 66, 69, 0, 66, 62, 0],
        chords: [[52, 55, 59], null, null, null, [52, 55, 59], null, null, null, [50, 54, 57], null, null, null, [50, 54, 57], null, null, null],
        melody: [
          64, 0, 67, 69, 71, 0, 71, 0, 74, 0, 71, 69, 67, 0, 64, 0,
          62, 0, 66, 67, 69, 0, 69, 0, 71, 0, 69, 67, 66, 0, 0, 0,
          64, 0, 67, 71, 76, 0, 74, 0, 71, 0, 69, 67, 69, 0, 71, 0,
          67, 0, 66, 64, 66, 0, 71, 0, 64, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          0, 0, 0, 0, 59, 0, 64, 0, 62, 0, 0, 0, 59, 0, 0, 0,
          0, 0, 0, 0, 62, 0, 66, 0, 67, 0, 66, 0, 62, 0, 59, 0,
          59, 0, 64, 0, 67, 0, 66, 0, 64, 0, 62, 0, 64, 0, 66, 0,
          59, 0, 62, 0, 66, 0, 62, 0, 59, 0, 64, 0, 0, 0, 0, 0,
        ],
      },
      // Section 1: Sea Gate Phalanx Stride (Em -> G -> Am -> B7)
      {
        bass: [40, 0, 47, 0, 43, 0, 50, 0, 45, 0, 52, 0, 47, 0, 42, 0],
        arp:  [64, 67, 71, 0, 67, 71, 74, 0, 69, 72, 76, 0, 71, 75, 78, 0],
        chords: [[52, 55, 59], null, null, null, [55, 59, 62], null, null, null, [57, 60, 64], null, null, null, [54, 59, 63], null, null, null],
        melody: [
          71, 0, 67, 71, 74, 0, 71, 0, 76, 0, 74, 71, 72, 0, 69, 0,
          71, 0, 69, 67, 66, 0, 67, 69, 71, 0, 0, 0, 76, 0, 74, 0,
          71, 0, 69, 67, 64, 0, 67, 0, 69, 0, 72, 71, 69, 0, 67, 0,
          66, 0, 69, 67, 66, 0, 63, 0, 64, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          64, 0, 0, 0, 67, 0, 0, 0, 69, 0, 0, 0, 64, 0, 0, 0,
          62, 0, 66, 0, 69, 0, 66, 0, 67, 0, 71, 0, 67, 0, 66, 0,
          64, 0, 62, 0, 59, 0, 62, 0, 64, 0, 67, 0, 64, 0, 60, 0,
          59, 0, 63, 0, 66, 0, 71, 0, 64, 0, 67, 0, 71, 0, 0, 0,
        ],
      },
      // Section 2: Heroic Leonidas Anthem! (C -> D -> Em -> G!)
      {
        bass: [36, 0, 43, 0, 38, 0, 45, 0, 40, 0, 47, 0, 43, 0, 47, 0],
        arp:  [72, 0, 67, 64, 74, 0, 69, 66, 76, 0, 71, 67, 79, 0, 74, 71],
        chords: [[48, 52, 55], null, null, null, [50, 54, 57], null, null, null, [52, 55, 59], null, null, null, [55, 59, 62], null, [54, 59, 63], null],
        melody: [
          76, 0, 0, 76, 79, 0, 76, 0, 74, 0, 71, 69, 71, 0, 0, 0,
          72, 0, 71, 69, 67, 0, 69, 71, 72, 0, 74, 0, 76, 0, 0, 0,
          79, 0, 0, 76, 74, 0, 71, 0, 72, 0, 69, 67, 71, 0, 67, 0,
          66, 0, 67, 69, 71, 0, 74, 0, 71, 0, 0, 0, 0, 0, 0, 0,
        ],
        counter: [
          67, 0, 72, 0, 71, 0, 67, 0, 66, 0, 69, 0, 67, 0, 64, 0,
          64, 0, 67, 0, 62, 0, 66, 0, 67, 0, 69, 0, 71, 0, 67, 0,
          71, 0, 67, 0, 69, 0, 66, 0, 64, 0, 60, 0, 64, 0, 59, 0,
          59, 0, 63, 0, 66, 0, 69, 0, 66, 0, 63, 0, 59, 0, 0, 0,
        ],
      },
      // Section 3: Sparkling Bouzouki Run & Bronze Drum Turnaround!
      {
        bass: [40, 0, 0, 43, 45, 0, 47, 0, 40, 0, 0, 43, 47, 45, 43, 42],
        arp:  [64, 71, 67, 71, 64, 71, 69, 71, 64, 71, 67, 71, 66, 71, 75, 78],
        chords: [[52, 55, 59], null, [52, 55, 59], null, null, null, [55, 59, 62], null, [57, 60, 64], null, [52, 55, 59], null, [54, 59, 63], null, [54, 59, 63], null],
        melody: [
          64, 0, 71, 0, 67, 0, 71, 0, 69, 67, 66, 64, 62, 0, 66, 0,
          64, 0, 71, 0, 74, 0, 71, 0, 69, 0, 67, 66, 67, 0, 71, 0,
          76, 0, 74, 71, 72, 0, 69, 0, 71, 0, 67, 64, 69, 0, 66, 0,
          64, 0, 67, 71, 74, 0, 76, 0, 78, 0, 75, 0, 71, 0, 0, 0,
        ],
        counter: [
          0, 0, 64, 0, 0, 0, 64, 0, 62, 0, 0, 0, 59, 0, 62, 0,
          0, 0, 64, 0, 67, 0, 64, 0, 62, 0, 60, 0, 59, 0, 64, 0,
          67, 0, 66, 0, 64, 0, 60, 0, 62, 0, 59, 0, 60, 0, 57, 0,
          59, 0, 63, 0, 66, 0, 69, 0, 71, 0, 69, 0, 66, 0, 63, 0,
        ],
      },
    ],
  },
};

export class ClashMusicSequencer {
  private timer: number | null = null;
  private step = 0; // 0..255 (16 full bars!)
  private nextStepTime = 0;
  private running = false;

  private biome: ScoreBiomeId = 'cannae';
  private activeBattle = false;
  private doubleGold = false;
  private intensity = 0;

  // Shared studio FX buses & pre-baked physical-modeling buffers
  private busReadyForCtx: AudioContext | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private pluckCache = new Map<string, AudioBuffer>();

  setBiome(id: string): void {
    const clean = id.replace(/_flip$/, '');
    const target: ScoreBiomeId =
      clean === 'agincourt' || clean === 'thermopylae' || clean === 'cannae' ? clean : 'cannae';
    if (this.biome !== target) {
      this.biome = target;
      this.step = 0;
    }
  }

  setMood(activeBattle: boolean, doubleGold: boolean, intensity: number): void {
    this.activeBattle = activeBattle;
    this.doubleGold = doubleGold;
    this.intensity = intensity;
  }

  start(ctx: AudioContext, dest: GainNode): void {
    if (this.running) return;
    this.running = true;
    this.ensureStudioBus(ctx, dest);
    this.nextStepTime = ctx.currentTime + 0.05;
    this.schedule(ctx);
    this.timer = window.setInterval(() => this.schedule(ctx), 50);
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Builds a warm stereo concert-hall reverb + master compressor glue bus! */
  private ensureStudioBus(ctx: AudioContext, dest: GainNode): void {
    if (this.busReadyForCtx === ctx && this.dryBus && this.wetBus) return;
    this.busReadyForCtx = ctx;
    this.pluckCache.clear();

    // Soft master glue compressor + warm low-shelf body
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.16;

    const warmEq = ctx.createBiquadFilter();
    warmEq.type = 'lowshelf';
    warmEq.frequency.value = 180;
    warmEq.gain.value = 3.5;

    const airEq = ctx.createBiquadFilter();
    airEq.type = 'highshelf';
    airEq.frequency.value = 5200;
    airEq.gain.value = -2.5; // tames any brittle digital highs!

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.92;

    // Lush 1.45s stereo acoustic room impulse response for real studio depth
    const conv = ctx.createConvolver();
    const irLen = Math.floor(ctx.sampleRate * 1.45);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const env = Math.pow(1 - t, 2.8) * (i < 420 ? i / 420 : 1);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.62 + raw * 0.38; // warm wooden-hall damping
        data[i] = lp;
      }
    }
    conv.buffer = ir;

    this.wetBus = ctx.createGain();
    this.wetBus.gain.value = 0.34;

    this.dryBus.connect(warmEq);
    this.wetBus.connect(conv);
    conv.connect(warmEq);
    warmEq.connect(airEq);
    airEq.connect(comp);
    comp.connect(dest);

    // Pre-bake white noise buffer for realistic percussion & flute breath
    const nLen = Math.floor(ctx.sampleRate * 0.5);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nBuf;
  }

  /** Karplus-Strong physical-modeled plucked acoustic string (sounds like real lute/oud/lyre/pizzicato!) */
  private getPluckedStringBuffer(
    ctx: AudioContext,
    midi: number,
    style: 'oud' | 'lute' | 'lyre' | 'pizz',
  ): AudioBuffer {
    const key = `${style}_${midi}`;
    const cached = this.pluckCache.get(key);
    if (cached) return cached;

    const sr = ctx.sampleRate;
    const freq = midiToHz(midi);
    const dur = style === 'pizz' ? 0.42 : style === 'lyre' ? 0.65 : 0.48;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    const period = Math.max(8, Math.round(sr / freq));
    const ring = new Float32Array(period);

    // Warm plucked pick excitation (filtered noise + fundamental body)
    let prev = 0;
    const bright = style === 'lyre' ? 0.72 : style === 'lute' ? 0.56 : style === 'oud' ? 0.44 : 0.32;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * (1 - bright) + white * bright;
      const sineBody = Math.sin((i / period) * Math.PI * 2) * (style === 'pizz' ? 0.6 : 0.25);
      ring[i] = prev * 0.78 + sineBody;
    }

    const damping = style === 'pizz' ? 0.986 : style === 'lyre' ? 0.996 : 0.993;
    const blend = style === 'lyre' ? 0.54 : style === 'oud' ? 0.46 : 0.5;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const nextIdx = (idx + 1) % period;
      const sample = ring[idx];
      out[i] = sample * Math.min(1, i / 45) * (i > len - 400 ? (len - i) / 400 : 1);
      ring[idx] = (sample * blend + ring[nextIdx] * (1 - blend)) * damping;
      idx = nextIdx;
    }

    // Keep cache compact
    if (this.pluckCache.size > 160) this.pluckCache.clear();
    this.pluckCache.set(key, buf);
    return buf;
  }

  private schedule(ctx: AudioContext): void {
    if (!this.running || ctx.state !== 'running' || !this.dryBus || !this.wetBus) return;
    const now = ctx.currentTime;
    if (this.nextStepTime < now - 0.35) {
      this.nextStepTime = now + 0.04;
    }

    const song = SONGS[this.biome];
    const effectiveBpm = song.bpm * (this.doubleGold ? 1.13 : this.activeBattle ? 1.0 : 0.94);
    const baseStepDur = 60 / effectiveBpm / 4; // 16th note

    while (this.nextStepTime < now + 0.22) {
      // Authentic bouncy Clash swing on off-beat 16ths!
      const isOdd = this.step % 2 === 1;
      const swingOffset = isOdd ? baseStepDur * song.swing : 0;
      this.triggerStep(ctx, song, this.step, this.nextStepTime + swingOffset, baseStepDur);
      this.nextStepTime += baseStepDur;
      this.step = (this.step + 1) % 256;
    }
  }

  private triggerStep(
    ctx: AudioContext,
    song: BiomeSong,
    step: number,
    t: number,
    stepDur: number,
  ): void {
    const sectionIdx = Math.floor(step / 64) as 0 | 1 | 2 | 3;
    const s64 = step % 64;
    const s16 = step % 16;
    const barInSection = Math.floor(s64 / 16); // 0..3
    const sec = song.sections[sectionIdx];

    // Accent groove curve so the music BREATHES and swings instead of feeling robotic!
    const beatAccent = s16 === 0 ? 1.0 : s16 === 8 ? 0.92 : s16 % 4 === 0 ? 0.82 : 0.66;

    // 1. Bouncy Acoustic Pizzicato Upright Bass + Sub Warmth (always driving the Clash march!)
    const bassMidi = sec.bass[s16];
    if (bassMidi > 0) {
      this.playAcousticPluck(ctx, bassMidi, t, 'pizz', (this.activeBattle ? 0.42 : 0.30) * beatAccent, -0.06, 0.14);
      this.playWarmSubBass(ctx, midiToHz(bassMidi), t, stepDur * 2.1, (this.activeBattle ? 0.22 : 0.14) * beatAccent);
    }

    // 2. Era-Authentic Karplus-Strong Plucked Strings (Lute / Oud / Greek Lyre) — panned slightly Left!
    const arpMidi = sec.arp[s16];
    if (arpMidi > 0) {
      const vol = (this.activeBattle ? 0.21 : 0.24) * beatAccent;
      this.playAcousticPluck(ctx, arpMidi, t, song.pluckColor, vol, -0.32, 0.32);
    }

    // 3. Bouncy Wooden Marimba / Orchestral Chord Chops (signature Clash of Clans village-to-battle bounce!)
    const chord = sec.chords[s16];
    if (chord) {
      for (let i = 0; i < chord.length; i++) {
        // Gentle strum spread (8ms per string) for authentic human feel!
        this.playMarimbaBounce(ctx, midiToHz(chord[i] + 12), t + i * 0.009, 0.085 * beatAccent, 0.28);
      }
      if (this.activeBattle) {
        // Warm low-mid orchestral horn pad stab on bar downbeats
        if (s16 === 0 || s16 === 8) {
          this.playWarmPadChord(ctx, chord, t, stepDur * 4.5, 0.065);
        }
      }
    }

    // 4. Driving Swinging Percussion (Timpani / Marching Snare + Ghost Notes + Bar-4 Turnaround Rolls!)
    this.triggerPercussion(ctx, song.percStyle, s16, barInSection, sectionIdx, t, stepDur);

    // 5. Catchy Heroic Lead Melody (Flute/Fife or Warm Brass Horn with subtle vibrato & stereo depth!)
    const melMidi = sec.melody[s64];
    if (melMidi > 0) {
      // Even in pre-battle prep, play a gentle playful wooden flute preview so it's IMMEDIATELY engaging!
      const isRestAfter = sec.melody[(s64 + 1) % 64] === 0;
      const isLong = isRestAfter && sec.melody[(s64 + 2) % 64] === 0;
      const dur = stepDur * (isLong ? 3.2 : isRestAfter ? 1.9 : 1.05);

      if (!this.activeBattle) {
        // Playful Clash prep bounce: airy flute + sparkling pluck
        this.playBreathyFlute(ctx, midiToHz(melMidi), t, dur, 0.16 * beatAccent, 0.14);
      } else {
        // Full Battle: Rich lead + Chorus/Fever octave lift!
        if (song.leadVoice === 'fife') {
          this.playBreathyFlute(ctx, midiToHz(melMidi), t, dur, 0.22 * beatAccent, 0.12);
          if (sectionIdx === 2 || this.doubleGold) {
            // Heroic French Horn backing the fife on Chorus & 2× Fever!
            this.playHeroicHorn(ctx, midiToHz(melMidi - 12), t, dur, 0.19 * beatAccent, -0.1);
          }
        } else if (song.leadVoice === 'brass') {
          this.playHeroicHorn(ctx, midiToHz(melMidi), t, dur, 0.23 * beatAccent, 0.06);
          if (sectionIdx === 2 || this.doubleGold) {
            this.playBreathyFlute(ctx, midiToHz(melMidi + 12), t, dur * 0.9, 0.12 * beatAccent, 0.24);
          }
        } else {
          // Aegean: Warm Horn + Airy Flute duet!
          this.playHeroicHorn(ctx, midiToHz(melMidi), t, dur, 0.17 * beatAccent, -0.08);
          this.playBreathyFlute(ctx, midiToHz(melMidi + (sectionIdx === 2 ? 12 : 0)), t, dur, 0.16 * beatAccent, 0.18);
        }
      }
    }

    // 6. Harmonic Counter-Melody (enters in Battle to create real orchestral call-and-response!)
    const cntMidi = sec.counter[s64];
    if (cntMidi > 0 && this.activeBattle) {
      const cntDur = stepDur * (sec.counter[(s64 + 1) % 64] === 0 ? 2.1 : 1.1);
      this.playAcousticPluck(ctx, cntMidi, t, song.pluckColor, 0.15, 0.34, 0.36);
      if (sectionIdx >= 1) {
        this.playHeroicHorn(ctx, midiToHz(cntMidi), t, cntDur, 0.11, -0.26);
      }
    }
  }

  private triggerPercussion(
    ctx: AudioContext,
    style: 'mediterranean' | 'medieval' | 'aegean',
    s16: number,
    barInSection: number,
    sectionIdx: number,
    t: number,
    stepDur: number,
  ): void {
    const full = this.activeBattle;
    const fever = this.doubleGold && full;

    // Resonant Timpani / Kick Drum
    const kickHits =
      style === 'mediterranean'
        ? [1.0, 0, 0, 0.55, 0, 0, 0.85, 0, 0.95, 0, 0, 0, 0.65, 0, 0.78, 0]
        : style === 'aegean'
          ? [1.0, 0, 0, 0.5, 0, 0, 0.85, 0, 1.0, 0, 0.48, 0, 0.75, 0, 0, 0.5]
          : [1.0, 0, 0, 0, 0.72, 0, 0, 0.45, 1.0, 0, 0, 0, 0.78, 0, 0.55, 0];

    const kv = kickHits[s16];
    if (kv > 0 && (full || s16 === 0 || s16 === 8)) {
      this.playTimpani(ctx, t, kv * (full ? 0.42 : 0.24), style === 'aegean' ? 98 : 114);
    }

    // Wooden Clave / Rim-click bounce (THE iconic Clash rhythmic propulsion!)
    if (s16 === 2 || s16 === 6 || s16 === 10 || s16 === 14) {
      const accent = s16 === 6 || s16 === 14 ? 0.14 : 0.08;
      this.playWoodblock(ctx, t, accent * (full ? 1.1 : 0.85), s16 === 6 ? 980 : 820, 0.24);
    }

    if (!full) return;

    // Marching Snare / Darbuka Slap + Ghost Notes!
    const snarePattern =
      style === 'mediterranean'
        ? [0, 0, 0.65, 0, 0.95, 0, 0, 0.55, 0, 0.45, 0.78, 0, 0.95, 0, 0.6, 0.75]
        : [0, 0, 0.22, 0, 1.0, 0, 0.25, 0.35, 0, 0.24, 0.42, 0, 1.0, 0, 0.48, 0.65];

    const sv = snarePattern[s16];
    if (sv > 0) {
      this.playSnareOrDarbuka(ctx, t, style, sv * (fever ? 0.30 : 0.24));
    }

    // Exciting Bar-4 Marching Snare Roll leading into each new 4-bar section!
    if (barInSection === 3 && s16 >= 12) {
      const ramp = (s16 - 11) / 4;
      this.playSnareOrDarbuka(ctx, t, 'medieval', 0.16 + ramp * 0.14);
      this.playSnareOrDarbuka(ctx, t + stepDur * 0.5, 'medieval', 0.12 + ramp * 0.14);
    }

    // Bright Tambourine / Cymbal shimmer on Chorus & 2× Fever
    if (sectionIdx === 2 || fever || this.intensity > 0.35) {
      if (s16 % 2 === 0 || (fever && s16 % 2 === 1)) {
        const tv = s16 % 4 === 2 ? 0.11 : 0.055;
        this.playTambourine(ctx, t, tv * (fever ? 1.3 : 1.0), -0.35);
      }
    }
  }

  // ==================== ACOUSTIC INSTRUMENT SYNTHESIZERS ====================

  private connectPanned(ctx: AudioContext, node: AudioNode, pan: number, wetSend: number): void {
    if (!this.dryBus || !this.wetBus) return;
    let out: AudioNode = node;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      out = p;
    }
    out.connect(this.dryBus);
    if (wetSend > 0) {
      const w = ctx.createGain();
      w.gain.value = wetSend;
      out.connect(w);
      w.connect(this.wetBus);
    }
  }

  private playAcousticPluck(
    ctx: AudioContext,
    midi: number,
    t: number,
    style: 'oud' | 'lute' | 'lyre' | 'pizz',
    vol: number,
    pan: number,
    wet: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getPluckedStringBuffer(ctx, midi, style);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    src.connect(g);
    this.connectPanned(ctx, g, pan, wet);
    src.start(t);
  }

  private playWarmSubBass(ctx: AudioContext, freq: number, t: number, dur: number, vol: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    this.connectPanned(ctx, g, 0, 0.05);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private playMarimbaBounce(ctx: AudioContext, freq: number, t: number, vol: number, pan: number): void {
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const g = ctx.createGain();
    const hg = ctx.createGain();
    osc.type = 'sine';
    harm.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    harm.frequency.setValueAtTime(freq * 4, t); // real marimba 4th harmonic bar overtone!

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    hg.gain.setValueAtTime(vol * 0.25, t);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    osc.connect(g);
    harm.connect(hg);
    hg.connect(g);
    this.connectPanned(ctx, g, pan, 0.28);
    osc.start(t);
    harm.start(t);
    osc.stop(t + 0.18);
    harm.stop(t + 0.06);
  }

  private playWarmPadChord(ctx: AudioContext, notes: number[], t: number, dur: number, vol: number): void {
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(950, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    for (const m of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(m), t);
      osc.connect(filt);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
    filt.connect(g);
    this.connectPanned(ctx, g, 0, 0.45);
  }

  /** Warm orchestral French Horn / Brass section (3-voice detuned formant brass with smooth swell) */
  private playHeroicHorn(
    ctx: AudioContext,
    freq: number,
    t: number,
    dur: number,
    vol: number,
    pan: number,
  ): void {
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, t);
    filt.frequency.linearRampToValueAtTime(1650, t + 0.065);
    filt.frequency.exponentialRampToValueAtTime(880, t + dur);
    filt.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.042);
    g.gain.setValueAtTime(vol * 0.82, t + Math.max(0.05, dur * 0.7));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);

    // 3 warm brass players slightly detuned for lush ensemble chorus
    for (const det of [-0.0035, 0, 0.004]) {
      const osc = ctx.createOscillator();
      osc.type = det === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * (1 + det), t);
      osc.connect(filt);
      osc.start(t);
      osc.stop(t + dur + 0.06);
    }

    filt.connect(g);
    this.connectPanned(ctx, g, pan, 0.44);
  }

  /** Expressive Breathy Wooden Flute / Fife with subtle vibrato & airy chiff */
  private playBreathyFlute(
    ctx: AudioContext,
    freq: number,
    t: number,
    dur: number,
    vol: number,
    pan: number,
  ): void {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2, t);

    // Subtle expressive vibrato after note attack
    vib.frequency.value = 5.6;
    vibGain.gain.setValueAtTime(0, t);
    vibGain.gain.linearRampToValueAtTime(freq * 0.006, t + 0.14);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const g2 = ctx.createGain();
    g2.gain.value = 0.16;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.032);
    g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.04, dur * 0.72));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);

    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);

    // Soft wooden chiff breath puff on attack
    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4800, freq * 2.4);
      bp.Q.value = 3.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.22, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(g);
      n.start(t);
      n.stop(t + 0.055);
    }

    this.connectPanned(ctx, g, pan, 0.42);
    osc.start(t);
    osc2.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  private playTimpani(ctx: AudioContext, t: number, vol: number, startHz: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.48, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.44, t + 0.24);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    this.connectPanned(ctx, g, 0, 0.22);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  private playWoodblock(ctx: AudioContext, t: number, vol: number, freq: number, pan: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.04);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    this.connectPanned(ctx, g, pan, 0.2);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  private playSnareOrDarbuka(
    ctx: AudioContext,
    t: number,
    style: 'mediterranean' | 'medieval' | 'aegean',
    vol: number,
  ): void {
    // Crisp drumhead body
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    const topHz = style === 'mediterranean' ? 360 : style === 'aegean' ? 210 : 240;
    body.frequency.setValueAtTime(topHz, t);
    body.frequency.exponentialRampToValueAtTime(topHz * 0.56, t + 0.075);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(vol * 0.65, t + 0.004);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    body.connect(bg);
    this.connectPanned(ctx, bg, -0.14, 0.24);
    body.start(t);
    body.stop(t + 0.095);

    // Crisp snare wire / goblet slap transient
    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = style === 'mediterranean' ? 2400 : 1850;
      bp.Q.value = style === 'mediterranean' ? 1.8 : 0.9;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(vol * 0.85, t + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + (style === 'medieval' ? 0.11 : 0.065));
      n.connect(bp);
      bp.connect(ng);
      this.connectPanned(ctx, ng, -0.14, 0.28);
      n.start(t);
      n.stop(t + 0.13);
    }
  }

  private playTambourine(ctx: AudioContext, t: number, vol: number, pan: number): void {
    if (!this.noiseBuf) return;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    n.connect(hp);
    hp.connect(g);
    this.connectPanned(ctx, g, pan, 0.25);
    n.start(t);
    n.stop(t + 0.065);
  }
}
