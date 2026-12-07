import Foundation
import AVFoundation

let SAMPLE_RATE: Double = 44100.0
let DLS_PATH = "/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls"
let WAV_TMP_DIR = "/tmp/tdo-audio-wavs"

// MARK: - Stereo Buffer & RNG Helpers

struct StereoBuffer {
    var left: [Float]
    var right: [Float]

    init(count: Int) {
        self.left = [Float](repeating: 0, count: count)
        self.right = [Float](repeating: 0, count: count)
    }

    init(left: [Float], right: [Float]) {
        self.left = left
        self.right = right
    }

    var count: Int { left.count }

    func sliced(start: Int, length: Int) -> StereoBuffer {
        let s = max(0, min(count, start))
        let l = max(0, min(count - s, length))
        return StereoBuffer(
            left: Array(left[s..<(s + l)]),
            right: Array(right[s..<(s + l)])
        )
    }

    mutating func mixIn(_ other: StereoBuffer, gain: Float = 1.0, offsetSamples: Int = 0) {
        let maxN = min(self.count - offsetSamples, other.count)
        guard maxN > 0 else { return }
        let start = max(0, -offsetSamples)
        for i in start..<maxN {
            let dst = i + offsetSamples
            left[dst] += other.left[i] * gain
            right[dst] += other.right[i] * gain
        }
    }

    mutating func addMono(_ mono: [Float], pan: Float = 0.0, gain: Float = 1.0, offsetSamples: Int = 0) {
        let p = max(-1.0, min(1.0, pan))
        let angle = (p + 1.0) * Float.pi * 0.25
        let gL = cos(angle) * gain
        let gR = sin(angle) * gain
        let maxN = min(self.count - offsetSamples, mono.count)
        guard maxN > 0 else { return }
        let start = max(0, -offsetSamples)
        for i in start..<maxN {
            let dst = i + offsetSamples
            let s = mono[i]
            left[dst] += s * gL
            right[dst] += s * gR
        }
    }

    mutating func fadeIn(seconds: Double) {
        let n = min(count, Int(seconds * SAMPLE_RATE))
        guard n > 0 else { return }
        for i in 0..<n {
            let g = Float(i) / Float(n)
            left[i] *= g
            right[i] *= g
        }
    }

    mutating func fadeOut(seconds: Double) {
        let n = min(count, Int(seconds * SAMPLE_RATE))
        guard n > 0 else { return }
        let start = count - n
        for i in 0..<n {
            let t = Float(n - 1 - i) / Float(n)
            let g = t * t
            left[start + i] *= g
            right[start + i] *= g
        }
    }

    mutating func normalize(targetPeak: Float = 0.88) {
        var peak: Float = 0
        for i in 0..<count {
            peak = max(peak, abs(left[i]), abs(right[i]))
        }
        guard peak > 1e-5 else { return }
        let g = targetPeak / peak
        for i in 0..<count {
            left[i] *= g
            right[i] *= g
        }
    }
}

struct SeededRNG {
    private var state: UInt64
    init(seed: UInt64) {
        self.state = seed == 0 ? 0x9E3779B97F4A7C15 : seed
    }
    mutating func nextUInt64() -> UInt64 {
        state &+= 0x9E3779B97F4A7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9
        z = (z ^ (z >> 27)) &* 0x94D049BB133111EB
        return z ^ (z >> 31)
    }
    mutating func nextDouble() -> Double {
        return Double(nextUInt64() >> 11) / Double(1 << 53)
    }
    mutating func uniform(_ lo: Double, _ hi: Double) -> Double {
        return lo + (hi - lo) * nextDouble()
    }
}

// MARK: - Biquad Filters & DSP Processors

struct Biquad {
    var b0: Double = 1, b1: Double = 0, b2: Double = 0
    var a1: Double = 0, a2: Double = 0
    var z1: Double = 0, z2: Double = 0

    mutating func setLowpass(freq: Double, q: Double = 0.7071) {
        let f = max(20.0, min(SAMPLE_RATE * 0.45, freq))
        let w0 = 2.0 * Double.pi * f / SAMPLE_RATE
        let alpha = sin(w0) / (2.0 * max(0.1, q))
        let cosw = cos(w0)
        let a0 = 1.0 + alpha
        b0 = ((1.0 - cosw) * 0.5) / a0
        b1 = (1.0 - cosw) / a0
        b2 = ((1.0 - cosw) * 0.5) / a0
        a1 = (-2.0 * cosw) / a0
        a2 = (1.0 - alpha) / a0
    }

    mutating func setBandpass(freq: Double, q: Double) {
        let f = max(20.0, min(SAMPLE_RATE * 0.45, freq))
        let w0 = 2.0 * Double.pi * f / SAMPLE_RATE
        let alpha = sin(w0) / (2.0 * max(0.2, q))
        let cosw = cos(w0)
        let a0 = 1.0 + alpha
        b0 = alpha / a0
        b1 = 0.0
        b2 = -alpha / a0
        a1 = (-2.0 * cosw) / a0
        a2 = (1.0 - alpha) / a0
    }

    mutating func setHighpass(freq: Double, q: Double = 0.7071) {
        let f = max(20.0, min(SAMPLE_RATE * 0.45, freq))
        let w0 = 2.0 * Double.pi * f / SAMPLE_RATE
        let alpha = sin(w0) / (2.0 * max(0.1, q))
        let cosw = cos(w0)
        let a0 = 1.0 + alpha
        b0 = ((1.0 + cosw) * 0.5) / a0
        b1 = -(1.0 + cosw) / a0
        b2 = ((1.0 + cosw) * 0.5) / a0
        a1 = (-2.0 * cosw) / a0
        a2 = (1.0 - alpha) / a0
    }

    mutating func process(_ x: Double) -> Double {
        let y = b0 * x + z1
        z1 = b1 * x - a1 * y + z2
        z2 = b2 * x - a2 * y
        return y
    }
}

func cleanBandShape(_ input: StereoBuffer, highpassHz: Double = 55, lowpassHz: Double = 13200) -> StereoBuffer {
    var out = StereoBuffer(count: input.count)
    var hpL = Biquad(); var hpR = Biquad()
    var lpL = Biquad(); var lpR = Biquad()
    hpL.setHighpass(freq: highpassHz, q: 0.7071)
    hpR.setHighpass(freq: highpassHz, q: 0.7071)
    lpL.setLowpass(freq: lowpassHz, q: 0.7071)
    lpR.setLowpass(freq: lowpassHz, q: 0.7071)
    for i in 0..<input.count {
        out.left[i] = Float(lpL.process(hpL.process(Double(input.left[i]))))
        out.right[i] = Float(lpR.process(hpR.process(Double(input.right[i]))))
    }
    return out
}

func pixelate(
    _ input: StereoBuffer,
    downsampleFactor: Int,
    bits: Int,
    lowpassHz: Double,
    wet: Float,
    seed: UInt64 = 101
) -> StereoBuffer {
    var out = StereoBuffer(count: input.count)
    let ds = max(1, downsampleFactor)
    let levels = pow(2.0, Double(bits - 1))
    var rng = SeededRNG(seed: seed)

    var holdL: Double = 0
    var holdR: Double = 0
    var lpL = Biquad()
    var lpR = Biquad()
    lpL.setLowpass(freq: lowpassHz, q: 0.75)
    lpR.setLowpass(freq: lowpassHz, q: 0.75)

    for i in 0..<input.count {
        if i % ds == 0 {
            let ditherL = (rng.nextDouble() - rng.nextDouble()) * (0.45 / levels)
            let ditherR = (rng.nextDouble() - rng.nextDouble()) * (0.45 / levels)
            let rawL = max(-1.0, min(1.0, Double(input.left[i]) + ditherL))
            let rawR = max(-1.0, min(1.0, Double(input.right[i]) + ditherR))
            holdL = (rawL * levels).rounded() / levels
            holdR = (rawR * levels).rounded() / levels
        }
        let fL = Float(lpL.process(holdL))
        let fR = Float(lpR.process(holdR))
        out.left[i] = input.left[i] * (1.0 - wet) + fL * wet
        out.right[i] = input.right[i] * (1.0 - wet) + fR * wet
    }
    return out
}

func addFieldReverb(_ input: StereoBuffer, taps: [(delaySec: Double, gain: Float, lpHz: Double)] = [
    (0.052, 0.14, 3800),
    (0.098, 0.09, 2800),
    (0.156, 0.05, 2100),
]) -> StereoBuffer {
    var out = input
    for (idx, tap) in taps.enumerated() {
        let dSamples = Int(tap.delaySec * SAMPLE_RATE)
        var lpL = Biquad()
        var lpR = Biquad()
        lpL.setLowpass(freq: tap.lpHz)
        lpR.setLowpass(freq: tap.lpHz)
        for i in dSamples..<out.count {
            let srcIdx = i - dSamples
            let sL = idx % 2 == 0 ? input.left[srcIdx] : input.right[srcIdx]
            let sR = idx % 2 == 0 ? input.right[srcIdx] : input.left[srcIdx]
            out.left[i] += Float(lpL.process(Double(sL))) * tap.gain
            out.right[i] += Float(lpR.process(Double(sR))) * tap.gain
        }
    }
    return out
}

func writeWav(buffer: StereoBuffer, to path: String) throws {
    let url = URL(fileURLWithPath: path)
    let numFrames = buffer.count
    let numChannels: UInt16 = 2
    let bitsPerSample: UInt16 = 16
    let byteRate = UInt32(Int(SAMPLE_RATE) * Int(numChannels) * Int(bitsPerSample) / 8)
    let blockAlign = numChannels * (bitsPerSample / 8)
    let dataSize = UInt32(numFrames * Int(blockAlign))
    let riffSize = UInt32(36) + dataSize

    var data = Data(capacity: 44 + Int(dataSize))
    func appendString(_ s: String) {
        data.append(contentsOf: s.utf8)
    }
    func appendLE<T: FixedWidthInteger>(_ v: T) {
        var le = v.littleEndian
        withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
    }

    appendString("RIFF")
    appendLE(riffSize)
    appendString("WAVE")
    appendString("fmt ")
    appendLE(UInt32(16))
    appendLE(UInt16(1))
    appendLE(numChannels)
    appendLE(UInt32(Int(SAMPLE_RATE)))
    appendLE(byteRate)
    appendLE(blockAlign)
    appendLE(bitsPerSample)
    appendString("data")
    appendLE(dataSize)

    for i in 0..<numFrames {
        let l = max(-1.0, min(1.0, buffer.left[i]))
        let r = max(-1.0, min(1.0, buffer.right[i]))
        let iL = Int16(max(-32767, min(32767, Int((l * 32767.0).rounded()))))
        let iR = Int16(max(-32767, min(32767, Int((r * 32767.0).rounded()))))
        appendLE(iL)
        appendLE(iR)
    }

    try data.write(to: url)
}

// MARK: - Multi-Track Offline DLS Sequencer

struct MidiNoteEvent {
    let startBeat: Double
    let durationBeats: Double
    let note: UInt8
    let velocity: UInt8
}

struct DLSTrack {
    let name: String
    let program: UInt8
    let isPercussion: Bool
    let volume: Float
    let pan: Float
    let notes: [MidiNoteEvent]
}

private struct ScheduledSampleEvent {
    let sample: Int
    let trackIndex: Int
    let note: UInt8
    let velocity: UInt8
    let isOn: Bool
}

func renderDLS(
    bpm: Double,
    totalSeconds: Double,
    reverbWetMix: Float,
    tracks: [DLSTrack]
) throws -> StereoBuffer {
    let engine = AVAudioEngine()
    let submix = AVAudioMixerNode()
    let reverb = AVAudioUnitReverb()
    reverb.loadFactoryPreset(.mediumHall)
    reverb.wetDryMix = reverbWetMix

    engine.attach(submix)
    engine.attach(reverb)

    let fmt = AVAudioFormat(standardFormatWithSampleRate: SAMPLE_RATE, channels: 2)!
    var samplers: [AVAudioUnitSampler] = []

    for tr in tracks {
        let sampler = AVAudioUnitSampler()
        engine.attach(sampler)
        engine.connect(sampler, to: submix, format: fmt)
        sampler.volume = tr.volume
        sampler.pan = tr.pan
        samplers.append(sampler)
    }

    engine.connect(submix, to: reverb, format: fmt)
    engine.connect(reverb, to: engine.mainMixerNode, format: fmt)

    let blockFrames: AVAudioFrameCount = 128
    try engine.enableManualRenderingMode(.offline, format: fmt, maximumFrameCount: blockFrames)
    try engine.start()

    let dlsURL = URL(fileURLWithPath: DLS_PATH)
    for (idx, tr) in tracks.enumerated() {
        let bankMSB: UInt8 = tr.isPercussion
            ? UInt8(kAUSampler_DefaultPercussionBankMSB)
            : UInt8(kAUSampler_DefaultMelodicBankMSB)
        try samplers[idx].loadSoundBankInstrument(
            at: dlsURL,
            program: tr.program,
            bankMSB: bankMSB,
            bankLSB: UInt8(kAUSampler_DefaultBankLSB)
        )
        samplers[idx].volume = tr.volume
        samplers[idx].pan = tr.pan
    }

    let beatSec = 60.0 / bpm
    var events: [ScheduledSampleEvent] = []
    for (tIdx, tr) in tracks.enumerated() {
        for n in tr.notes {
            let sOn = max(0, Int((n.startBeat * beatSec * SAMPLE_RATE).rounded()))
            let sOff = max(sOn + 64, Int(((n.startBeat + n.durationBeats) * beatSec * SAMPLE_RATE).rounded()))
            events.append(ScheduledSampleEvent(sample: sOn, trackIndex: tIdx, note: n.note, velocity: n.velocity, isOn: true))
            events.append(ScheduledSampleEvent(sample: sOff, trackIndex: tIdx, note: n.note, velocity: 0, isOn: false))
        }
    }

    events.sort {
        if $0.sample != $1.sample { return $0.sample < $1.sample }
        if $0.isOn != $1.isOn { return !$0.isOn && $1.isOn }
        return $0.trackIndex < $1.trackIndex
    }

    let totalSamples = Int((totalSeconds * SAMPLE_RATE).rounded())
    var out = StereoBuffer(count: totalSamples)
    let buf = AVAudioPCMBuffer(pcmFormat: engine.manualRenderingFormat, frameCapacity: blockFrames)!

    var cursor = 0
    var evIdx = 0

    while cursor < totalSamples {
        let nFrames = min(Int(blockFrames), totalSamples - cursor)
        while evIdx < events.count && events[evIdx].sample < cursor + nFrames {
            let ev = events[evIdx]
            if ev.isOn {
                samplers[ev.trackIndex].startNote(ev.note, withVelocity: ev.velocity, onChannel: 0)
            } else {
                samplers[ev.trackIndex].stopNote(ev.note, onChannel: 0)
            }
            evIdx += 1
        }

        buf.frameLength = AVAudioFrameCount(nFrames)
        let status = try engine.renderOffline(AVAudioFrameCount(nFrames), to: buf)
        if status == .success, let chL = buf.floatChannelData?[0], let chR = buf.floatChannelData?[1] {
            for i in 0..<nFrames {
                out.left[cursor + i] = chL[i]
                out.right[cursor + i] = chR[i]
            }
        }
        cursor += nFrames
    }

    engine.stop()
    return out
}

// MARK: - 16-Bar Seamless Dual-Stem War-Table Score (Flavour A, 108 BPM)

struct ChordSpan16 {
    let startBeat: Double
    let durBeats: Double
    let rootBass: UInt8
    let triad: [UInt8]
    let highVoicing: [UInt8]
    let isSectionB: Bool
}

func make16BarScore(isClash: Bool) -> [DLSTrack] {
    // 16 bars = 64 beats per cycle. We render 2 full cycles + 3 beats (131 beats)
    // and slice cycle 2 + 0.5s overhang so reverb rings cleanly across the loop point.
    let baseChords: [ChordSpan16] = [
        // Section A (Bars 1-8)
        ChordSpan16(startBeat: 0, durBeats: 4, rootBass: 38, triad: [50, 53, 57], highVoicing: [62, 65, 69], isSectionB: false), // Dm
        ChordSpan16(startBeat: 4, durBeats: 4, rootBass: 36, triad: [48, 52, 55], highVoicing: [60, 64, 67], isSectionB: false), // C
        ChordSpan16(startBeat: 8, durBeats: 2, rootBass: 34, triad: [46, 50, 53], highVoicing: [58, 62, 65], isSectionB: false), // Bb
        ChordSpan16(startBeat: 10, durBeats: 2, rootBass: 43, triad: [43, 46, 50], highVoicing: [55, 58, 62], isSectionB: false), // Gm
        ChordSpan16(startBeat: 12, durBeats: 2, rootBass: 36, triad: [48, 52, 55], highVoicing: [60, 64, 67], isSectionB: false), // C
        ChordSpan16(startBeat: 14, durBeats: 2, rootBass: 45, triad: [45, 48, 52], highVoicing: [57, 60, 64], isSectionB: false), // Am
        ChordSpan16(startBeat: 16, durBeats: 4, rootBass: 38, triad: [50, 53, 57], highVoicing: [62, 65, 69], isSectionB: false), // Dm
        ChordSpan16(startBeat: 20, durBeats: 4, rootBass: 41, triad: [53, 57, 60], highVoicing: [65, 69, 72], isSectionB: false), // F
        ChordSpan16(startBeat: 24, durBeats: 2, rootBass: 36, triad: [48, 52, 55], highVoicing: [60, 64, 67], isSectionB: false), // C
        ChordSpan16(startBeat: 26, durBeats: 2, rootBass: 43, triad: [43, 46, 50], highVoicing: [55, 58, 62], isSectionB: false), // Gm
        ChordSpan16(startBeat: 28, durBeats: 2, rootBass: 45, triad: [45, 48, 52], highVoicing: [57, 60, 64], isSectionB: false), // Am
        ChordSpan16(startBeat: 30, durBeats: 2, rootBass: 38, triad: [50, 57, 62], highVoicing: [62, 65, 69], isSectionB: false), // Dm

        // Section B (Bars 9-16)
        ChordSpan16(startBeat: 32, durBeats: 4, rootBass: 34, triad: [46, 50, 53], highVoicing: [58, 62, 65], isSectionB: true),  // Bb
        ChordSpan16(startBeat: 36, durBeats: 4, rootBass: 36, triad: [48, 52, 55], highVoicing: [60, 64, 67], isSectionB: true),  // C
        ChordSpan16(startBeat: 40, durBeats: 4, rootBass: 38, triad: [50, 53, 57], highVoicing: [62, 65, 69], isSectionB: true),  // Dm
        ChordSpan16(startBeat: 44, durBeats: 4, rootBass: 41, triad: [53, 57, 60], highVoicing: [65, 69, 72], isSectionB: true),  // F
        ChordSpan16(startBeat: 48, durBeats: 4, rootBass: 43, triad: [43, 46, 50], highVoicing: [55, 58, 62], isSectionB: true),  // Gm
        ChordSpan16(startBeat: 52, durBeats: 4, rootBass: 41, triad: [50, 53, 57], highVoicing: [62, 65, 69], isSectionB: true),  // Dm/F
        ChordSpan16(startBeat: 56, durBeats: 2, rootBass: 36, triad: [48, 52, 55], highVoicing: [60, 64, 67], isSectionB: true),  // C
        ChordSpan16(startBeat: 58, durBeats: 2, rootBass: 43, triad: [43, 46, 50], highVoicing: [55, 58, 62], isSectionB: true),  // Gm
        ChordSpan16(startBeat: 60, durBeats: 2, rootBass: 45, triad: [45, 48, 52], highVoicing: [57, 60, 64], isSectionB: true),  // Am
        ChordSpan16(startBeat: 62, durBeats: 2, rootBass: 45, triad: [45, 50, 52], highVoicing: [57, 62, 64], isSectionB: true),  // A7sus4
    ]

    let baseLead: [MidiNoteEvent] = [
        // Section A (Bars 1-8)
        .init(startBeat: 0.0, durationBeats: 1.45, note: 62, velocity: 96),
        .init(startBeat: 1.5, durationBeats: 1.45, note: 69, velocity: 104),
        .init(startBeat: 3.0, durationBeats: 0.48, note: 67, velocity: 92),
        .init(startBeat: 3.5, durationBeats: 0.48, note: 65, velocity: 90),
        .init(startBeat: 4.0, durationBeats: 1.45, note: 64, velocity: 95),
        .init(startBeat: 5.5, durationBeats: 0.48, note: 67, velocity: 98),
        .init(startBeat: 6.0, durationBeats: 0.95, note: 65, velocity: 92),
        .init(startBeat: 7.0, durationBeats: 0.95, note: 64, velocity: 88),
        .init(startBeat: 8.0, durationBeats: 1.45, note: 65, velocity: 96),
        .init(startBeat: 9.5, durationBeats: 0.48, note: 62, velocity: 90),
        .init(startBeat: 10.0, durationBeats: 0.95, note: 67, velocity: 98),
        .init(startBeat: 11.0, durationBeats: 0.95, note: 69, velocity: 102),
        .init(startBeat: 12.0, durationBeats: 1.95, note: 67, velocity: 98),
        .init(startBeat: 14.0, durationBeats: 1.90, note: 64, velocity: 90),

        .init(startBeat: 16.0, durationBeats: 0.95, note: 62, velocity: 104),
        .init(startBeat: 17.0, durationBeats: 0.48, note: 65, velocity: 100),
        .init(startBeat: 17.5, durationBeats: 1.45, note: 69, velocity: 110),
        .init(startBeat: 19.0, durationBeats: 0.95, note: 72, velocity: 108),
        .init(startBeat: 20.0, durationBeats: 1.45, note: 74, velocity: 112),
        .init(startBeat: 21.5, durationBeats: 0.48, note: 72, velocity: 104),
        .init(startBeat: 22.0, durationBeats: 1.45, note: 69, velocity: 104),
        .init(startBeat: 23.5, durationBeats: 0.48, note: 65, velocity: 96),
        .init(startBeat: 24.0, durationBeats: 1.45, note: 67, velocity: 102),
        .init(startBeat: 25.5, durationBeats: 0.48, note: 69, velocity: 100),
        .init(startBeat: 26.0, durationBeats: 0.95, note: 70, velocity: 104),
        .init(startBeat: 27.0, durationBeats: 0.95, note: 69, velocity: 100),
        .init(startBeat: 28.0, durationBeats: 0.95, note: 64, velocity: 96),
        .init(startBeat: 29.0, durationBeats: 0.95, note: 67, velocity: 102),
        .init(startBeat: 30.0, durationBeats: 1.95, note: 62, velocity: 104),

        // Section B (Bars 9-16)
        .init(startBeat: 32.0, durationBeats: 1.45, note: 70, velocity: 104),
        .init(startBeat: 33.5, durationBeats: 0.48, note: 69, velocity: 98),
        .init(startBeat: 34.0, durationBeats: 0.95, note: 67, velocity: 96),
        .init(startBeat: 35.0, durationBeats: 0.95, note: 65, velocity: 94),
        .init(startBeat: 36.0, durationBeats: 1.45, note: 67, velocity: 100),
        .init(startBeat: 37.5, durationBeats: 0.48, note: 69, velocity: 102),
        .init(startBeat: 38.0, durationBeats: 0.95, note: 67, velocity: 96),
        .init(startBeat: 39.0, durationBeats: 0.95, note: 64, velocity: 92),
        .init(startBeat: 40.0, durationBeats: 1.45, note: 65, velocity: 100),
        .init(startBeat: 41.5, durationBeats: 0.48, note: 67, velocity: 102),
        .init(startBeat: 42.0, durationBeats: 1.95, note: 69, velocity: 106),
        .init(startBeat: 44.0, durationBeats: 1.45, note: 72, velocity: 110),
        .init(startBeat: 45.5, durationBeats: 0.48, note: 69, velocity: 104),
        .init(startBeat: 46.0, durationBeats: 1.95, note: 65, velocity: 100),

        .init(startBeat: 48.0, durationBeats: 1.45, note: 67, velocity: 104),
        .init(startBeat: 49.5, durationBeats: 0.48, note: 69, velocity: 106),
        .init(startBeat: 50.0, durationBeats: 0.95, note: 70, velocity: 108),
        .init(startBeat: 51.0, durationBeats: 0.95, note: 74, velocity: 112),
        .init(startBeat: 52.0, durationBeats: 1.95, note: 69, velocity: 108),
        .init(startBeat: 54.0, durationBeats: 1.45, note: 65, velocity: 100),
        .init(startBeat: 55.5, durationBeats: 0.48, note: 62, velocity: 96),
        .init(startBeat: 56.0, durationBeats: 0.95, note: 64, velocity: 98),
        .init(startBeat: 57.0, durationBeats: 0.95, note: 67, velocity: 102),
        .init(startBeat: 58.0, durationBeats: 0.95, note: 70, velocity: 106),
        .init(startBeat: 59.0, durationBeats: 0.95, note: 67, velocity: 100),
        .init(startBeat: 60.0, durationBeats: 1.95, note: 69, velocity: 104),
        .init(startBeat: 62.0, durationBeats: 1.45, note: 64, velocity: 96),
        .init(startBeat: 63.5, durationBeats: 0.48, note: 67, velocity: 100),
    ]

    let baseOboeCalm: [MidiNoteEvent] = [
        .init(startBeat: 8.0, durationBeats: 1.45, note: 65, velocity: 72),
        .init(startBeat: 9.5, durationBeats: 0.48, note: 62, velocity: 68),
        .init(startBeat: 10.0, durationBeats: 0.95, note: 67, velocity: 74),
        .init(startBeat: 11.0, durationBeats: 0.95, note: 69, velocity: 78),
        .init(startBeat: 12.0, durationBeats: 1.95, note: 67, velocity: 74),
        .init(startBeat: 14.0, durationBeats: 1.90, note: 64, velocity: 68),
        .init(startBeat: 40.0, durationBeats: 1.45, note: 65, velocity: 74),
        .init(startBeat: 41.5, durationBeats: 0.48, note: 67, velocity: 76),
        .init(startBeat: 42.0, durationBeats: 1.95, note: 69, velocity: 78),
        .init(startBeat: 44.0, durationBeats: 1.45, note: 72, velocity: 80),
        .init(startBeat: 45.5, durationBeats: 0.48, note: 69, velocity: 74),
        .init(startBeat: 46.0, durationBeats: 1.95, note: 65, velocity: 72),
        .init(startBeat: 56.0, durationBeats: 0.95, note: 64, velocity: 72),
        .init(startBeat: 57.0, durationBeats: 0.95, note: 67, velocity: 76),
        .init(startBeat: 58.0, durationBeats: 0.95, note: 70, velocity: 78),
        .init(startBeat: 59.0, durationBeats: 0.95, note: 67, velocity: 74),
        .init(startBeat: 60.0, durationBeats: 1.95, note: 69, velocity: 76),
        .init(startBeat: 62.0, durationBeats: 1.90, note: 64, velocity: 70),
    ]

    var hornNotes: [MidiNoteEvent] = []
    var oboeNotes: [MidiNoteEvent] = []
    var stringNotes: [MidiNoteEvent] = []
    var tremNotes: [MidiNoteEvent] = []
    var celloNotes: [MidiNoteEvent] = []
    var bassNotes: [MidiNoteEvent] = []
    var pizzNotes: [MidiNoteEvent] = []
    var harpNotes: [MidiNoteEvent] = []
    var brassNotes: [MidiNoteEvent] = []
    var timpNotes: [MidiNoteEvent] = []
    var percNotes: [MidiNoteEvent] = []

    // Repeat 2 cycles + 4 beats (beats 0..132) so pass 2 has full pre-warmed reverb tail and overhang
    for cycle in 0..<3 {
        let offB = Double(cycle * 64)
        let maxBeat = 131.0

        for n in baseLead {
            let b = offB + n.startBeat
            if b >= maxBeat { continue }
            if isClash {
                hornNotes.append(.init(startBeat: b, durationBeats: n.durationBeats, note: n.note, velocity: n.velocity))
                if (n.startBeat >= 16.0 && n.startBeat < 32.0) || n.startBeat >= 48.0 {
                    brassNotes.append(.init(startBeat: b, durationBeats: n.durationBeats, note: n.note, velocity: UInt8(max(62, Int(n.velocity) - 16))))
                    if Int(n.startBeat) % 4 == 0 {
                        brassNotes.append(.init(startBeat: b, durationBeats: n.durationBeats, note: n.note - 12, velocity: 76))
                    }
                }
            } else if n.startBeat < 8.0 || (n.startBeat >= 32.0 && n.startBeat < 40.0) {
                hornNotes.append(.init(startBeat: b, durationBeats: n.durationBeats, note: n.note, velocity: UInt8(max(56, Int(n.velocity) - 24))))
            }
        }

        if !isClash {
            for n in baseOboeCalm {
                let b = offB + n.startBeat
                if b < maxBeat {
                    oboeNotes.append(.init(startBeat: b, durationBeats: n.durationBeats, note: n.note, velocity: n.velocity))
                }
            }
        }

        for c in chordsOrSlice(baseChords) {
            let sb = offB + c.startBeat
            if sb >= maxBeat { continue }
            let dur = min(c.durBeats, maxBeat - sb)

            // Strings
            let strVel: UInt8 = isClash ? ((c.startBeat >= 16.0 && c.startBeat < 32.0) || c.startBeat >= 48.0 ? 86 : 70) : 56
            for n in c.triad {
                stringNotes.append(.init(startBeat: sb, durationBeats: dur - 0.05, note: n, velocity: strVel))
            }
            if isClash && (c.isSectionB || c.startBeat >= 16.0) {
                for n in c.highVoicing {
                    stringNotes.append(.init(startBeat: sb, durationBeats: dur - 0.05, note: n, velocity: 74))
                    if c.isSectionB {
                        tremNotes.append(.init(startBeat: sb, durationBeats: dur - 0.05, note: n, velocity: 72))
                    }
                }
            }

            // Cello & Contrabass
            if isClash {
                let patternOffsets: [(Double, Double, UInt8)] = [
                    (0.0, 0.45, 96), (0.5, 0.42, 76), (1.0, 0.42, 78),
                    (1.5, 0.45, 92), (2.0, 0.42, 76), (2.5, 0.42, 78),
                    (3.0, 0.45, 94), (3.5, 0.42, 80),
                ]
                for (po, pd, pv) in patternOffsets where po < dur {
                    let fifthBoost: UInt8 = (Int(po * 2) % 3 == 1 && po > 0.4) ? 7 : 0
                    celloNotes.append(.init(startBeat: sb + po, durationBeats: pd, note: c.rootBass + 12 + fifthBoost, velocity: pv))
                    if po == 0.0 || po == 1.5 || po == 3.0 {
                        bassNotes.append(.init(startBeat: sb + po, durationBeats: pd * 1.5, note: c.rootBass, velocity: pv))
                    }
                }
            } else {
                celloNotes.append(.init(startBeat: sb, durationBeats: dur - 0.06, note: c.rootBass + 12, velocity: 64))
                bassNotes.append(.init(startBeat: sb, durationBeats: dur - 0.06, note: c.rootBass, velocity: 58))
            }

            // Pizzicato + Harp
            let steps = Int(dur * 2.0)
            for s in 0..<steps {
                let b = sb + Double(s) * 0.5
                let chordNote = c.triad[s % c.triad.count]
                let velPizz: UInt8 = isClash ? ((s % 2 == 0) ? 84 : 68) : ((s % 2 == 0) ? 70 : 54)
                pizzNotes.append(.init(startBeat: b, durationBeats: 0.35, note: chordNote + 12, velocity: velPizz))
                if s % 2 == 0 {
                    let hNote = c.highVoicing[(s / 2) % c.highVoicing.count]
                    harpNotes.append(.init(startBeat: b, durationBeats: 0.9, note: hNote, velocity: isClash ? 76 : 68))
                }
            }

            // Timpani
            timpNotes.append(.init(startBeat: sb, durationBeats: 0.85, note: c.rootBass, velocity: isClash ? 98 : 60))
            if isClash && dur >= 4.0 {
                timpNotes.append(.init(startBeat: sb + 1.5, durationBeats: 0.7, note: c.rootBass, velocity: 84))
                timpNotes.append(.init(startBeat: sb + 3.0, durationBeats: 0.7, note: c.rootBass, velocity: 88))
            }
        }

        // Percussion & Timpani rolls per bar (16 bars)
        for bar in 0..<16 {
            let b0 = offB + Double(bar * 4)
            if b0 >= maxBeat { continue }
            if isClash {
                let heavy = (bar >= 4 && bar < 8) || bar >= 12
                percNotes.append(.init(startBeat: b0 + 0.0, durationBeats: 0.4, note: 36, velocity: heavy ? 104 : 84))
                percNotes.append(.init(startBeat: b0 + 1.5, durationBeats: 0.35, note: 41, velocity: heavy ? 90 : 74))
                percNotes.append(.init(startBeat: b0 + 3.0, durationBeats: 0.35, note: 36, velocity: heavy ? 98 : 80))

                let sv: UInt8 = heavy ? 86 : 64
                percNotes.append(.init(startBeat: b0 + 1.0, durationBeats: 0.2, note: 38, velocity: sv))
                percNotes.append(.init(startBeat: b0 + 2.0, durationBeats: 0.2, note: 38, velocity: UInt8(Int(sv) - 10)))
                percNotes.append(.init(startBeat: b0 + 2.5, durationBeats: 0.2, note: 38, velocity: UInt8(Int(sv) - 14)))
                percNotes.append(.init(startBeat: b0 + 3.5, durationBeats: 0.2, note: 38, velocity: sv))
                if heavy {
                    percNotes.append(.init(startBeat: b0 + 3.75, durationBeats: 0.18, note: 38, velocity: UInt8(Int(sv) - 12)))
                }

                if bar == 0 || bar == 4 || bar == 8 || bar == 12 {
                    percNotes.append(.init(startBeat: b0, durationBeats: 2.4, note: 49, velocity: bar == 8 ? 94 : 84))
                }
                if bar == 3 || bar == 7 || bar == 11 || bar == 15 {
                    for step in 0..<6 {
                        timpNotes.append(.init(startBeat: b0 + 2.5 + Double(step) * 0.25, durationBeats: 0.22, note: 45, velocity: UInt8(58 + step * 9)))
                    }
                }
            } else {
                // Calm muted tom pulse
                percNotes.append(.init(startBeat: b0 + 0.0, durationBeats: 0.35, note: 41, velocity: 52))
                percNotes.append(.init(startBeat: b0 + 2.0, durationBeats: 0.35, note: 41, velocity: 42))
            }
        }
    }

    var tracks: [DLSTrack] = [
        DLSTrack(name: "FrenchHorn", program: 60, isPercussion: false, volume: isClash ? 0.90 : 0.62, pan: -0.14, notes: hornNotes),
        DLSTrack(name: "Strings", program: 48, isPercussion: false, volume: isClash ? 0.62 : 0.56, pan: 0.14, notes: stringNotes),
        DLSTrack(name: "Cello", program: 42, isPercussion: false, volume: isClash ? 0.68 : 0.54, pan: -0.32, notes: celloNotes),
        DLSTrack(name: "Contrabass", program: 43, isPercussion: false, volume: isClash ? 0.62 : 0.50, pan: 0.0, notes: bassNotes),
        DLSTrack(name: "Pizzicato", program: 45, isPercussion: false, volume: isClash ? 0.50 : 0.54, pan: 0.34, notes: pizzNotes),
        DLSTrack(name: "Harp", program: 46, isPercussion: false, volume: isClash ? 0.45 : 0.52, pan: -0.28, notes: harpNotes),
        DLSTrack(name: "Timpani", program: 47, isPercussion: false, volume: isClash ? 0.72 : 0.44, pan: -0.22, notes: timpNotes),
        DLSTrack(name: "Percussion", program: 0, isPercussion: true, volume: isClash ? 0.66 : 0.42, pan: 0.08, notes: percNotes),
    ]
    if isClash {
        tracks.append(DLSTrack(name: "Brass", program: 61, isPercussion: false, volume: 0.56, pan: 0.20, notes: brassNotes))
        tracks.append(DLSTrack(name: "Tremolo", program: 44, isPercussion: false, volume: 0.42, pan: -0.22, notes: tremNotes))
    } else {
        tracks.append(DLSTrack(name: "Oboe", program: 68, isPercussion: false, volume: 0.66, pan: 0.12, notes: oboeNotes))
    }
    return tracks
}

func chordsOrSlice(_ arr: [ChordSpan16]) -> [ChordSpan16] { arr }

// MARK: - Stingers (Flavour A 16-bit Warmth)

func generateVictoryStinger() throws -> StereoBuffer {
    let bpm = 114.0
    let horn: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 0.48, note: 62, velocity: 108), // D4
        .init(startBeat: 0.5, durationBeats: 0.48, note: 66, velocity: 112), // F#4
        .init(startBeat: 1.0, durationBeats: 0.72, note: 69, velocity: 116), // A4
        .init(startBeat: 1.75, durationBeats: 3.0, note: 74, velocity: 120), // D5
    ]
    let brass: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 0.48, note: 50, velocity: 88),
        .init(startBeat: 1.0, durationBeats: 0.72, note: 57, velocity: 98),
        .init(startBeat: 1.75, durationBeats: 3.0, note: 62, velocity: 110),
        .init(startBeat: 1.75, durationBeats: 3.0, note: 66, velocity: 96),
        .init(startBeat: 1.75, durationBeats: 3.0, note: 69, velocity: 102),
    ]
    let strings: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 1.7, note: 50, velocity: 84),
        .init(startBeat: 0.0, durationBeats: 1.7, note: 57, velocity: 82),
        .init(startBeat: 1.75, durationBeats: 3.2, note: 50, velocity: 98),
        .init(startBeat: 1.75, durationBeats: 3.2, note: 54, velocity: 94),
        .init(startBeat: 1.75, durationBeats: 3.2, note: 57, velocity: 96),
        .init(startBeat: 1.75, durationBeats: 3.2, note: 62, velocity: 94),
    ]
    let harp: [MidiNoteEvent] = [
        .init(startBeat: 1.75, durationBeats: 2.2, note: 62, velocity: 90),
        .init(startBeat: 1.88, durationBeats: 2.1, note: 66, velocity: 92),
        .init(startBeat: 2.01, durationBeats: 2.0, note: 69, velocity: 94),
        .init(startBeat: 2.14, durationBeats: 2.0, note: 74, velocity: 98),
        .init(startBeat: 2.27, durationBeats: 2.0, note: 78, velocity: 96),
    ]
    var timp: [MidiNoteEvent] = [.init(startBeat: 1.75, durationBeats: 2.4, note: 38, velocity: 116)]
    for s in 0..<5 {
        timp.append(.init(startBeat: 0.5 + Double(s) * 0.25, durationBeats: 0.22, note: 45, velocity: UInt8(66 + s * 10)))
    }
    let perc: [MidiNoteEvent] = [
        .init(startBeat: 1.75, durationBeats: 2.8, note: 49, velocity: 108),
        .init(startBeat: 1.75, durationBeats: 0.8, note: 36, velocity: 112),
    ]

    var buf = try renderDLS(bpm: bpm, totalSeconds: 4.5, reverbWetMix: 30, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.92, pan: -0.14, notes: horn),
        DLSTrack(name: "Brass", program: 61, isPercussion: false, volume: 0.68, pan: 0.16, notes: brass),
        DLSTrack(name: "Strings", program: 48, isPercussion: false, volume: 0.68, pan: 0.0, notes: strings),
        DLSTrack(name: "Harp", program: 46, isPercussion: false, volume: 0.56, pan: -0.25, notes: harp),
        DLSTrack(name: "Timp", program: 47, isPercussion: false, volume: 0.80, pan: -0.18, notes: timp),
        DLSTrack(name: "Perc", program: 0, isPercussion: true, volume: 0.68, pan: 0.12, notes: perc),
    ])
    buf = pixelate(buf, downsampleFactor: 2, bits: 11, lowpassHz: 7500, wet: 0.65, seed: 701)
    buf.fadeOut(seconds: 0.45)
    buf.normalize(targetPeak: 0.86)
    return buf
}

func generateDefeatStinger() throws -> StereoBuffer {
    let bpm = 88.0
    let horn: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 0.95, note: 62, velocity: 88), // D4
        .init(startBeat: 1.0, durationBeats: 0.95, note: 60, velocity: 84), // C4
        .init(startBeat: 2.0, durationBeats: 0.95, note: 58, velocity: 80), // Bb3
        .init(startBeat: 3.0, durationBeats: 1.20, note: 57, velocity: 78), // A3
        .init(startBeat: 4.2, durationBeats: 2.00, note: 50, velocity: 74), // D3
    ]
    let strings: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 2.0, note: 50, velocity: 70),
        .init(startBeat: 0.0, durationBeats: 2.0, note: 53, velocity: 68),
        .init(startBeat: 2.0, durationBeats: 2.2, note: 46, velocity: 68),
        .init(startBeat: 2.0, durationBeats: 2.2, note: 53, velocity: 66),
        .init(startBeat: 4.2, durationBeats: 2.2, note: 50, velocity: 66),
        .init(startBeat: 4.2, durationBeats: 2.2, note: 57, velocity: 62),
    ]
    let cello: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 2.0, note: 38, velocity: 82),
        .init(startBeat: 2.0, durationBeats: 2.2, note: 34, velocity: 78),
        .init(startBeat: 4.2, durationBeats: 2.2, note: 38, velocity: 76),
    ]
    let perc: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 0.6, note: 41, velocity: 78),
        .init(startBeat: 4.2, durationBeats: 0.9, note: 36, velocity: 74),
    ]
    var buf = try renderDLS(bpm: bpm, totalSeconds: 4.6, reverbWetMix: 32, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.86, pan: -0.10, notes: horn),
        DLSTrack(name: "Strings", program: 48, isPercussion: false, volume: 0.66, pan: 0.14, notes: strings),
        DLSTrack(name: "Cello", program: 42, isPercussion: false, volume: 0.70, pan: -0.22, notes: cello),
        DLSTrack(name: "Perc", program: 0, isPercussion: true, volume: 0.62, pan: 0.0, notes: perc),
    ])
    buf = pixelate(buf, downsampleFactor: 2, bits: 11, lowpassHz: 7400, wet: 0.65, seed: 702)
    buf.fadeOut(seconds: 0.5)
    buf.normalize(targetPeak: 0.82)
    return buf
}

func generateBeatStinger() throws -> StereoBuffer {
    let bpm = 120.0
    let horn: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 0.55, note: 62, velocity: 92), // D4
        .init(startBeat: 0.35, durationBeats: 1.5, note: 69, velocity: 98), // A4
    ]
    let harp: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 1.4, note: 62, velocity: 88),
        .init(startBeat: 0.12, durationBeats: 1.4, note: 69, velocity: 90),
        .init(startBeat: 0.24, durationBeats: 1.5, note: 74, velocity: 94),
        .init(startBeat: 0.36, durationBeats: 1.6, note: 78, velocity: 92),
    ]
    let strings: [MidiNoteEvent] = [
        .init(startBeat: 0.0, durationBeats: 1.9, note: 50, velocity: 68),
        .init(startBeat: 0.0, durationBeats: 1.9, note: 57, velocity: 68),
        .init(startBeat: 0.2, durationBeats: 1.8, note: 62, velocity: 70),
    ]
    var buf = try renderDLS(bpm: bpm, totalSeconds: 2.3, reverbWetMix: 30, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.80, pan: -0.1, notes: horn),
        DLSTrack(name: "Harp", program: 46, isPercussion: false, volume: 0.72, pan: 0.2, notes: harp),
        DLSTrack(name: "Strings", program: 48, isPercussion: false, volume: 0.60, pan: 0.0, notes: strings),
    ])
    buf = pixelate(buf, downsampleFactor: 2, bits: 11, lowpassHz: 7500, wet: 0.60, seed: 703)
    buf.fadeOut(seconds: 0.35)
    buf.normalize(targetPeak: 0.80)
    return buf
}

// MARK: - Cleaner Battlefield SFX (Full 44.1 kHz, ZERO bitcrush/downsampling)

func synthCleanBowSnap(bowFreq: Double, rng: inout SeededRNG) -> [Float] {
    let durSec = 0.13
    let n = Int((durSec * SAMPLE_RATE).rounded())
    var out = [Float](repeating: 0, count: n)
    var thumpPhase = 0.0
    var snapBp = Biquad()
    snapBp.setBandpass(freq: rng.uniform(1100, 1550), q: 1.1)
    var airBp = Biquad()
    airBp.setBandpass(freq: 2800, q: 0.85)

    for i in 0..<n {
        let t = Double(i) / SAMPLE_RATE
        let f = 64.0 + (bowFreq - 64.0) * exp(-t / 0.020)
        thumpPhase += f / SAMPLE_RATE
        let woodThump = sin(2.0 * Double.pi * thumpPhase) * exp(-t / 0.028)
        let noise = rng.nextDouble() * 2.0 - 1.0
        let snap = snapBp.process(noise) * exp(-t / 0.010) * 1.25
        let brushEnv = t < 0.006 ? (t / 0.006) : exp(-(t - 0.006) / 0.020)
        let brush = airBp.process(noise) * brushEnv * 0.52
        out[i] = Float(tanh((woodThump * 0.72 + snap + brush) * 1.05))
    }
    return out
}

func synthCleanArrowWhoosh(whooshDur: Double, fStart: Double, fEnd: Double, rng: inout SeededRNG) -> [Float] {
    let n = max(1, Int((whooshDur * SAMPLE_RATE).rounded()))
    var out = [Float](repeating: 0, count: n)
    var airBp = Biquad()
    var bodyBp = Biquad()
    let flutterHz = rng.uniform(26, 36)
    let flutterPhase = rng.uniform(0, 2 * Double.pi)

    for i in 0..<n {
        let u = Double(i) / Double(n)
        if i % 16 == 0 {
            let fAir = fStart + (fEnd - fStart) * pow(u, 0.75)
            airBp.setBandpass(freq: fAir, q: 1.05)
            bodyBp.setBandpass(freq: fAir * 0.55, q: 0.90)
        }
        let atk = pow(min(1.0, u / 0.25), 0.75)
        let rel = u > 0.25 ? pow(max(0.0, 1.0 - (u - 0.25) / 0.75), 1.4) : 1.0
        let flutter = 0.90 + 0.10 * sin(2.0 * Double.pi * flutterHz * (Double(i) / SAMPLE_RATE) + flutterPhase)
        let noise = rng.nextDouble() * 2.0 - 1.0
        out[i] = Float((airBp.process(noise) * 0.90 + bodyBp.process(noise) * 0.50) * atk * rel * flutter)
    }
    return out
}

func synthCleanArrowImpact(kind: String, rng: inout SeededRNG) -> [Float] {
    let dur = kind == "armor" ? 0.13 : 0.11
    let n = Int((dur * SAMPLE_RATE).rounded())
    var out = [Float](repeating: 0, count: n)

    if kind == "armor" {
        var clinkBp = Biquad(); clinkBp.setBandpass(freq: rng.uniform(2300, 3200), q: 2.8)
        var bodyBp = Biquad(); bodyBp.setBandpass(freq: rng.uniform(850, 1200), q: 1.8)
        for i in 0..<n {
            let t = Double(i) / SAMPLE_RATE
            let noise = rng.nextDouble() * 2.0 - 1.0
            let ping = sin(2.0 * Double.pi * 2240 * t) * 0.30 * exp(-t / 0.020)
            let clack = clinkBp.process(noise) * exp(-t / 0.013) * 1.3
            let thud = bodyBp.process(noise) * exp(-t / 0.018) * 1.0
            out[i] = Float(tanh((ping + clack + thud) * 1.05))
        }
    } else {
        var turfBp = Biquad(); turfBp.setBandpass(freq: kind == "wood" ? rng.uniform(500, 680) : rng.uniform(270, 410), q: 1.4)
        var snapHp = Biquad(); snapHp.setBandpass(freq: 1650, q: 1.1)
        var phase = 0.0
        let f0 = kind == "wood" ? rng.uniform(125, 155) : rng.uniform(82, 108)
        for i in 0..<n {
            let t = Double(i) / SAMPLE_RATE
            let f = 40.0 + (f0 - 40.0) * exp(-t / 0.020)
            phase += f / SAMPLE_RATE
            let thump = sin(2.0 * Double.pi * phase) * exp(-t / 0.028)
            let noise = rng.nextDouble() * 2.0 - 1.0
            let thuck = turfBp.process(noise) * exp(-t / 0.015) * 1.25
            let tick = snapHp.process(noise) * exp(-t / 0.005) * (kind == "wood" ? 0.45 : 0.20)
            out[i] = Float(tanh((thump * 0.78 + thuck + tick) * 1.1))
        }
    }
    return out
}

func generateSingleArrow(seed: UInt64, bowFreq: Double, fStart: Double, fEnd: Double) -> StereoBuffer {
    var rng = SeededRNG(seed: seed)
    var buf = StereoBuffer(count: Int(0.75 * SAMPLE_RATE))
    buf.addMono(synthCleanBowSnap(bowFreq: bowFreq, rng: &rng), pan: -0.08, gain: 0.88, offsetSamples: Int(0.015 * SAMPLE_RATE))
    buf.addMono(synthCleanArrowWhoosh(whooshDur: 0.22, fStart: fStart, fEnd: fEnd, rng: &rng), pan: 0.0, gain: 0.76, offsetSamples: Int(0.045 * SAMPLE_RATE))
    buf.addMono(synthCleanArrowImpact(kind: "mud", rng: &rng), pan: 0.08, gain: 0.65, offsetSamples: Int(0.46 * SAMPLE_RATE))
    buf = addFieldReverb(buf, taps: [(0.045, 0.12, 3200), (0.095, 0.07, 2200)])
    buf = cleanBandShape(buf, highpassHz: 60, lowpassHz: 12800)
    buf.fadeOut(seconds: 0.08)
    buf.normalize(targetPeak: 0.85)
    return buf
}

func generateArrowVolley() -> StereoBuffer {
    var rng = SeededRNG(seed: 1415)
    var buf = StereoBuffer(count: Int(1.85 * SAMPLE_RATE))
    let n = 14
    for k in 0..<n {
        let u = Double(k) / Double(n - 1)
        let tLaunch = 0.02 + u * 0.44 + rng.uniform(-0.02, 0.02)
        let pan = Float(-0.82 + u * 1.64 + rng.uniform(-0.1, 0.1))
        let kind = (k == 4 || k == 10 || k == 12) ? "armor" : (k % 3 == 0 ? "wood" : "mud")

        let rel = synthCleanBowSnap(bowFreq: rng.uniform(132, 174), rng: &rng)
        let whoosh = synthCleanArrowWhoosh(whooshDur: rng.uniform(0.18, 0.26), fStart: rng.uniform(2000, 2700), fEnd: rng.uniform(760, 1100), rng: &rng)
        let flightTime = rng.uniform(0.55, 0.86)
        let imp = synthCleanArrowImpact(kind: kind, rng: &rng)

        buf.addMono(rel, pan: pan * 0.7, gain: Float(rng.uniform(0.32, 0.45)), offsetSamples: Int((tLaunch * SAMPLE_RATE).rounded()))
        buf.addMono(whoosh, pan: pan, gain: Float(rng.uniform(0.35, 0.50)), offsetSamples: Int(((tLaunch + 0.03) * SAMPLE_RATE).rounded()))
        buf.addMono(imp, pan: max(-0.9, min(0.9, pan)), gain: Float(rng.uniform(0.45, 0.68)), offsetSamples: Int(((tLaunch + flightTime) * SAMPLE_RATE).rounded()))
    }
    buf = addFieldReverb(buf, taps: [(0.048, 0.13, 3000), (0.105, 0.08, 2100)])
    buf = cleanBandShape(buf, highpassHz: 60, lowpassHz: 12600)
    buf.fadeOut(seconds: 0.16)
    buf.normalize(targetPeak: 0.87)
    return buf
}

func generateSling(seed: UInt64, pitchMult: Double) -> StereoBuffer {
    var rng = SeededRNG(seed: seed)
    var buf = StereoBuffer(count: Int(0.55 * SAMPLE_RATE))
    let totalN = buf.count
    var mono = [Float](repeating: 0, count: totalN)
    var bp = Biquad()
    var snapBp = Biquad()
    snapBp.setBandpass(freq: 2200 * pitchMult, q: 1.3)

    for i in 0..<totalN {
        let t = Double(i) / SAMPLE_RATE
        let noise = rng.nextDouble() * 2.0 - 1.0
        var s = 0.0
        if t < 0.24 {
            // Two smooth spinning leather cord swirls
            let swirl = pow(max(0.0, sin(2.0 * Double.pi * 4.2 * t)), 1.5)
            if i % 16 == 0 {
                bp.setBandpass(freq: (750 + 650 * swirl) * pitchMult, q: 1.2)
            }
            s += bp.process(noise) * swirl * 0.65
        } else if t < 0.46 {
            // Crisp leather snap & stone zip
            let u = (t - 0.24) / 0.22
            if i % 16 == 0 {
                bp.setBandpass(freq: (3000 - 1900 * u) * pitchMult, q: 1.25)
            }
            let zipEnv = sin(u * Double.pi)
            let snap = snapBp.process(noise) * exp(-(t - 0.24) / 0.010) * 1.15
            s += bp.process(noise) * zipEnv * 0.85 + snap
        }
        mono[i] = Float(tanh(s * 1.1))
    }
    buf.addMono(mono, pan: 0.0, gain: 0.9)
    buf = addFieldReverb(buf, taps: [(0.042, 0.10, 3200)])
    buf = cleanBandShape(buf, highpassHz: 70, lowpassHz: 12500)
    buf.fadeOut(seconds: 0.06)
    buf.normalize(targetPeak: 0.84)
    return buf
}

func synthCleanSwordClash(baseFreq: Double, scrapeGain: Double, rng: inout SeededRNG) -> [Float] {
    let durSec = 0.18
    let n = Int((durSec * SAMPLE_RATE).rounded())
    var out = [Float](repeating: 0, count: n)
    let modes: [(Double, Double, Double)] = [
        (1.00, 0.42, 0.042),
        (1.37, 0.50, 0.036),
        (1.89, 0.58, 0.030),
        (2.41, 0.48, 0.025),
        (3.13, 0.38, 0.020),
        (4.07, 0.28, 0.016),
    ]
    let phases = modes.map { _ in rng.uniform(0.0, 2.0 * Double.pi) }
    var impactBp = Biquad(); impactBp.setBandpass(freq: rng.uniform(2100, 3100), q: 1.3)
    var scrapeBp = Biquad()
    var scrapeLp = Biquad(); scrapeLp.setLowpass(freq: 10500, q: 0.7)
    let scrapeF1 = rng.uniform(4400, 5900)
    let scrapeF2 = rng.uniform(2500, 3500)
    var shockPhase = 0.0

    for i in 0..<n {
        let t = Double(i) / SAMPLE_RATE
        if i % 16 == 0 {
            let u = min(1.0, t / 0.085)
            scrapeBp.setBandpass(freq: scrapeF1 + (scrapeF2 - scrapeF1) * u, q: 1.65)
        }
        var steel = 0.0
        for (idx, m) in modes.enumerated() {
            let f = baseFreq * m.0
            if f < 13000 {
                let mod = 0.18 * sin(2.0 * Double.pi * 165.0 * t)
                steel += sin(2.0 * Double.pi * f * t + mod + phases[idx]) * m.1 * exp(-t / m.2)
            }
        }
        let fShock = 72.0 + 125.0 * exp(-t / 0.012)
        shockPhase += fShock / SAMPLE_RATE
        let hiltThump = sin(2.0 * Double.pi * shockPhase) * exp(-t / 0.016) * 0.44

        let noise = rng.nextDouble() * 2.0 - 1.0
        let click = impactBp.process(noise) * exp(-t / 0.0045) * 2.2
        let scrapeEnv = t < 0.006 ? (t / 0.006) : exp(-(t - 0.006) / 0.025)
        let scrape = scrapeLp.process(scrapeBp.process(noise)) * scrapeEnv * scrapeGain

        out[i] = Float(tanh((steel * 0.24 + hiltThump + click + scrape) * 1.12))
    }
    return out
}

func synthCleanShieldBash(rng: inout SeededRNG) -> [Float] {
    let n = Int((0.16 * SAMPLE_RATE).rounded())
    var out = [Float](repeating: 0, count: n)
    var woodBp = Biquad(); woodBp.setBandpass(freq: rng.uniform(350, 470), q: 1.9)
    var rimBp = Biquad(); rimBp.setBandpass(freq: rng.uniform(1020, 1380), q: 2.0)
    var phase = 0.0
    for i in 0..<n {
        let t = Double(i) / SAMPLE_RATE
        let f = 50.0 + 108.0 * exp(-t / 0.020)
        phase += f / SAMPLE_RATE
        let body = sin(2.0 * Double.pi * phase) * exp(-t / 0.032)
        let noise = rng.nextDouble() * 2.0 - 1.0
        let wood = woodBp.process(noise) * exp(-t / 0.022)
        let rim = rimBp.process(noise) * exp(-t / 0.011)
        out[i] = Float(tanh((body * 0.90 + wood * 1.10 + rim * 0.60) * 1.1))
    }
    return out
}

func synthCleanArmorRattle(rng: inout SeededRNG) -> [Float] {
    let n = Int((0.09 * SAMPLE_RATE).rounded())
    var out = [Float](repeating: 0, count: n)
    var bp1 = Biquad(); bp1.setBandpass(freq: rng.uniform(1650, 2400), q: 2.4)
    var bp2 = Biquad(); bp2.setBandpass(freq: rng.uniform(3800, 5200), q: 2.0)
    for i in 0..<n {
        let t = Double(i) / SAMPLE_RATE
        let noise = rng.nextDouble() * 2.0 - 1.0
        let tap = exp(-t / 0.012) + 0.65 * exp(-max(0.0, t - 0.024) / 0.014) * (t >= 0.024 ? 1.0 : 0.0)
        out[i] = Float(tanh((bp1.process(noise) * 0.78 + bp2.process(noise) * 0.55) * tap))
    }
    return out
}

func generateClashVariant(_ idx: Int) -> StereoBuffer {
    var rng = SeededRNG(seed: UInt64(300 + idx))
    var buf = StereoBuffer(count: Int(0.45 * SAMPLE_RATE))
    switch idx {
    case 1:
        buf.addMono(synthCleanSwordClash(baseFreq: 1850, scrapeGain: 1.45, rng: &rng), pan: -0.06, gain: 0.88, offsetSamples: Int(0.01 * SAMPLE_RATE))
    case 2:
        buf.addMono(synthCleanSwordClash(baseFreq: 2260, scrapeGain: 1.55, rng: &rng), pan: 0.08, gain: 0.86, offsetSamples: Int(0.01 * SAMPLE_RATE))
    case 3:
        buf.addMono(synthCleanShieldBash(rng: &rng), pan: -0.05, gain: 0.92, offsetSamples: Int(0.01 * SAMPLE_RATE))
        buf.addMono(synthCleanSwordClash(baseFreq: 1620, scrapeGain: 1.0, rng: &rng), pan: 0.12, gain: 0.52, offsetSamples: Int(0.04 * SAMPLE_RATE))
    default:
        buf.addMono(synthCleanSwordClash(baseFreq: 1980, scrapeGain: 1.40, rng: &rng), pan: -0.14, gain: 0.80, offsetSamples: Int(0.01 * SAMPLE_RATE))
        buf.addMono(synthCleanArmorRattle(rng: &rng), pan: 0.12, gain: 0.50, offsetSamples: Int(0.045 * SAMPLE_RATE))
        buf.addMono(synthCleanSwordClash(baseFreq: 2340, scrapeGain: 1.35, rng: &rng), pan: 0.18, gain: 0.72, offsetSamples: Int(0.085 * SAMPLE_RATE))
    }
    buf = addFieldReverb(buf, taps: [(0.042, 0.12, 3400), (0.088, 0.07, 2300)])
    buf = cleanBandShape(buf, highpassHz: 60, lowpassHz: 12800)
    buf.fadeOut(seconds: 0.07)
    buf.normalize(targetPeak: 0.86)
    return buf
}

func generateStakesSFX() -> StereoBuffer {
    var rng = SeededRNG(seed: 14159)
    var buf = StereoBuffer(count: Int(1.25 * SAMPLE_RATE))

    func malletHit(pitch: Double) -> [Float] {
        let n = Int(0.24 * SAMPLE_RATE)
        var out = [Float](repeating: 0, count: n)
        var woodBp = Biquad(); woodBp.setBandpass(freq: pitch * 3.1, q: 2.8)
        var mudBp = Biquad(); mudBp.setBandpass(freq: 290, q: 1.4)
        var phase = 0.0
        for i in 0..<n {
            let t = Double(i) / SAMPLE_RATE
            let f = 55.0 + pitch * exp(-t / 0.022)
            phase += f / SAMPLE_RATE
            let body = sin(2.0 * Double.pi * phase) * exp(-t / 0.045)
            let noise = rng.nextDouble() * 2.0 - 1.0
            let wood = woodBp.process(noise) * exp(-t / 0.016) * 1.35
            let mud = mudBp.process(noise) * exp(-t / 0.028) * 0.90
            out[i] = Float(tanh((body * 0.95 + wood + mud) * 1.15))
        }
        return out
    }

    buf.addMono(malletHit(pitch: 128), pan: -0.15, gain: 0.88, offsetSamples: Int(0.03 * SAMPLE_RATE))
    buf.addMono(malletHit(pitch: 112), pan: 0.18, gain: 0.92, offsetSamples: Int(0.42 * SAMPLE_RATE))
    buf.addMono(malletHit(pitch: 118), pan: -0.05, gain: 0.72, offsetSamples: Int(0.78 * SAMPLE_RATE))

    buf = addFieldReverb(buf, taps: [(0.055, 0.13, 2800), (0.115, 0.08, 1900)])
    buf = cleanBandShape(buf, highpassHz: 45, lowpassHz: 11800)
    buf.fadeOut(seconds: 0.12)
    buf.normalize(targetPeak: 0.86)
    return buf
}

func generateChargeSFX() throws -> StereoBuffer {
    var rng = SeededRNG(seed: 2160)
    let totalSec = 2.1
    var buf = StereoBuffer(count: Int((totalSec * SAMPLE_RATE).rounded()))

    // Bright cavalry horn triad (D4 -> F4 -> A4)
    let hornBuf = try renderDLS(bpm: 120, totalSeconds: totalSec, reverbWetMix: 22, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.76, pan: 0.0, notes: [
            .init(startBeat: 0.08, durationBeats: 0.45, note: 62, velocity: 100),
            .init(startBeat: 0.48, durationBeats: 0.45, note: 65, velocity: 106),
            .init(startBeat: 0.88, durationBeats: 1.50, note: 69, velocity: 112),
        ]),
        DLSTrack(name: "Trumpet", program: 56, isPercussion: false, volume: 0.44, pan: 0.16, notes: [
            .init(startBeat: 0.88, durationBeats: 1.45, note: 69, velocity: 96),
        ]),
    ])
    buf.mixIn(hornBuf, gain: 0.72, offsetSamples: 0)

    // Rhythmic galloping hoofbeats on turf
    func hoofThud(freq: Double) -> [Float] {
        let n = Int(0.085 * SAMPLE_RATE)
        var out = [Float](repeating: 0, count: n)
        var earthBp = Biquad(); earthBp.setBandpass(freq: rng.uniform(240, 380), q: 1.4)
        var phase = 0.0
        for i in 0..<n {
            let t = Double(i) / SAMPLE_RATE
            let f = 46.0 + freq * exp(-t / 0.016)
            phase += f / SAMPLE_RATE
            let body = sin(2.0 * Double.pi * phase) * exp(-t / 0.022)
            let turf = earthBp.process(rng.nextDouble() * 2.0 - 1.0) * exp(-t / 0.014) * 1.15
            out[i] = Float(tanh((body * 0.85 + turf) * 1.15))
        }
        return out
    }

    let gallopTimes: [Double] = [0.05, 0.16, 0.26, 0.45, 0.56, 0.66, 0.85, 0.96, 1.06, 1.25, 1.36, 1.46, 1.65, 1.76]
    for (idx, t) in gallopTimes.enumerated() {
        let pan = Float(-0.45 + (Double(idx) / Double(gallopTimes.count)) * 0.90 + rng.uniform(-0.1, 0.1))
        let swell = Float(0.45 + 0.40 * sin((Double(idx) / Double(gallopTimes.count)) * Double.pi))
        buf.addMono(hoofThud(freq: rng.uniform(82, 118)), pan: pan, gain: swell, offsetSamples: Int(t * SAMPLE_RATE))
    }

    buf = addFieldReverb(buf, taps: [(0.055, 0.13, 3000), (0.115, 0.08, 2100)])
    buf = cleanBandShape(buf, highpassHz: 45, lowpassHz: 12500)
    buf.fadeOut(seconds: 0.20)
    buf.normalize(targetPeak: 0.86)
    return buf
}

func generateStartHornSFX() throws -> StereoBuffer {
    let totalSec = 2.6
    var buf = try renderDLS(bpm: 120, totalSeconds: totalSec, reverbWetMix: 26, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.92, pan: -0.10, notes: [
            .init(startBeat: 0.06, durationBeats: 0.72, note: 50, velocity: 98),
            .init(startBeat: 0.78, durationBeats: 2.20, note: 57, velocity: 112),
        ]),
        DLSTrack(name: "Tuba", program: 58, isPercussion: false, volume: 0.62, pan: 0.08, notes: [
            .init(startBeat: 0.06, durationBeats: 0.72, note: 38, velocity: 90),
            .init(startBeat: 0.78, durationBeats: 2.20, note: 45, velocity: 96),
        ]),
        DLSTrack(name: "Timp", program: 47, isPercussion: false, volume: 0.78, pan: -0.18, notes: [
            .init(startBeat: 0.06, durationBeats: 1.2, note: 38, velocity: 102),
            .init(startBeat: 0.78, durationBeats: 1.6, note: 45, velocity: 106),
        ]),
    ])
    buf = cleanBandShape(buf, highpassHz: 45, lowpassHz: 12500)
    buf.fadeOut(seconds: 0.35)
    buf.normalize(targetPeak: 0.85)
    return buf
}

func synthCleanRallyChorus(durationSec: Double, voiceCount: Int, rng: inout SeededRNG) -> StereoBuffer {
    let totalSamples = Int((durationSec * SAMPLE_RATE).rounded())
    var buf = StereoBuffer(count: totalSamples)

    for v in 0..<voiceCount {
        let onset = rng.uniform(0.0, 0.20)
        let vDur = rng.uniform(1.0, 1.55)
        let vSamples = Int((vDur * SAMPLE_RATE).rounded())
        let baseF0 = rng.uniform(108.0, 190.0)
        let pan = Float(-0.88 + (Double(v) / Double(max(1, voiceCount - 1))) * 1.76)

        var f1 = Biquad(); var f2 = Biquad(); var f3 = Biquad()
        var chestLp = Biquad(); chestLp.setLowpass(freq: 3800, q: 0.7)
        var breathBp = Biquad(); breathBp.setBandpass(freq: rng.uniform(1400, 2400), q: 1.0)

        var phase = rng.nextDouble()
        var voiceBuf = [Float](repeating: 0, count: vSamples)
        let vibRate = rng.uniform(5.0, 6.8)
        let f1Start = rng.uniform(700, 800); let f1End = rng.uniform(480, 560)
        let f2Start = rng.uniform(1160, 1320); let f2End = rng.uniform(860, 1000)
        let f3Base = rng.uniform(2350, 2600)

        for i in 0..<vSamples {
            let t = Double(i) / SAMPLE_RATE
            let u = t / vDur
            let rise = 1.0 + 0.20 * sin(min(1.0, u / 0.22) * Double.pi * 0.5)
            let drop = 0.24 * pow(max(0.0, u - 0.35) / 0.65, 1.2)
            let vib = 1.0 + 0.012 * sin(2.0 * Double.pi * vibRate * t)
            let f0 = max(75.0, baseF0 * (rise - drop) * vib)

            phase += f0 / SAMPLE_RATE
            phase -= floor(phase)

            // Smooth warm glottal wave (gentler saturation -> cleaner crowd roar)
            let glottal = tanh((2.0 * phase - 1.0) * 1.55) + 0.48 * sin(2.0 * Double.pi * phase)
            let breathAtk = exp(-t / 0.075) * 0.72 + 0.16
            let breath = breathBp.process(rng.nextDouble() * 2.0 - 1.0) * breathAtk

            if i % 16 == 0 {
                let sweep = max(0.0, min(1.0, (u - 0.14) / 0.55))
                f1.setBandpass(freq: f1Start + (f1End - f1Start) * sweep, q: 4.2)
                f2.setBandpass(freq: f2Start + (f2End - f2Start) * sweep, q: 4.6)
                f3.setBandpass(freq: f3Base - 160.0 * sweep, q: 5.2)
            }

            let src = glottal + breath
            let rawVocal = f1.process(src) * 0.92 + f2.process(src) * 0.65 + f3.process(src) * 0.32
            let vocal = chestLp.process(tanh(rawVocal * 0.95))

            let atk = min(1.0, t / 0.055)
            let rel = u > 0.52 ? max(0.0, 1.0 - (u - 0.52) / 0.48) : 1.0
            voiceBuf[i] = Float(vocal * atk * pow(rel, 1.25))
        }

        buf.addMono(voiceBuf, pan: pan, gain: 0.14, offsetSamples: Int((onset * SAMPLE_RATE).rounded()))
    }
    return buf
}

func generateCleanRallySFX() throws -> StereoBuffer {
    let totalSec = 4.1
    let bpm = 120.0
    var dlsBuf = try renderDLS(bpm: bpm, totalSeconds: totalSec, reverbWetMix: 24, tracks: [
        DLSTrack(name: "FrenchHorn", program: 60, isPercussion: false, volume: 0.88, pan: -0.10, notes: [
            .init(startBeat: 0.06, durationBeats: 0.55, note: 50, velocity: 102),
            .init(startBeat: 0.60, durationBeats: 0.60, note: 57, velocity: 112),
            .init(startBeat: 1.20, durationBeats: 2.10, note: 62, velocity: 118),
        ]),
        DLSTrack(name: "Brass", program: 61, isPercussion: false, volume: 0.58, pan: 0.16, notes: [
            .init(startBeat: 0.60, durationBeats: 0.60, note: 57, velocity: 84),
            .init(startBeat: 1.20, durationBeats: 2.00, note: 62, velocity: 98),
            .init(startBeat: 1.35, durationBeats: 1.85, note: 69, velocity: 82),
        ]),
        DLSTrack(name: "Tuba", program: 58, isPercussion: false, volume: 0.58, pan: 0.0, notes: [
            .init(startBeat: 0.06, durationBeats: 0.55, note: 38, velocity: 92),
            .init(startBeat: 1.20, durationBeats: 2.00, note: 38, velocity: 104),
        ]),
        DLSTrack(name: "ChoirAah", program: 52, isPercussion: false, volume: 0.36, pan: 0.0, notes: [
            .init(startBeat: 1.80, durationBeats: 2.00, note: 50, velocity: 80),
            .init(startBeat: 1.80, durationBeats: 2.00, note: 57, velocity: 76),
        ]),
        DLSTrack(name: "Timpani", program: 47, isPercussion: false, volume: 0.78, pan: -0.20, notes: [
            .init(startBeat: 0.06, durationBeats: 0.8, note: 38, velocity: 102),
            .init(startBeat: 1.75, durationBeats: 1.2, note: 38, velocity: 114),
            .init(startBeat: 2.65, durationBeats: 1.2, note: 38, velocity: 106),
        ]),
        DLSTrack(name: "Percussion", program: 0, isPercussion: true, volume: 0.66, pan: 0.14, notes: [
            .init(startBeat: 1.75, durationBeats: 0.7, note: 36, velocity: 112),
            .init(startBeat: 1.75, durationBeats: 1.8, note: 49, velocity: 88),
        ]),
    ])

    var rng = SeededRNG(seed: 480)
    let shout1 = synthCleanRallyChorus(durationSec: 1.6, voiceCount: 36, rng: &rng)
    let shout2 = synthCleanRallyChorus(durationSec: 1.7, voiceCount: 40, rng: &rng)
    dlsBuf.mixIn(shout1, gain: 1.05, offsetSamples: Int(0.85 * SAMPLE_RATE))
    dlsBuf.mixIn(shout2, gain: 1.15, offsetSamples: Int(1.85 * SAMPLE_RATE))

    dlsBuf.addMono(synthCleanShieldBash(rng: &rng), pan: -0.45, gain: 0.50, offsetSamples: Int(0.95 * SAMPLE_RATE))
    dlsBuf.addMono(synthCleanShieldBash(rng: &rng), pan: 0.42, gain: 0.52, offsetSamples: Int(1.90 * SAMPLE_RATE))

    dlsBuf = addFieldReverb(dlsBuf, taps: [(0.068, 0.16, 3000), (0.135, 0.10, 2200)])
    dlsBuf = cleanBandShape(dlsBuf, highpassHz: 50, lowpassHz: 12200)
    dlsBuf.fadeOut(seconds: 0.35)
    dlsBuf.normalize(targetPeak: 0.87)
    return dlsBuf
}

func generateRoutEnemySFX() throws -> StereoBuffer {
    var buf = try renderDLS(bpm: 120, totalSeconds: 1.6, reverbWetMix: 22, tracks: [
        DLSTrack(name: "Brass", program: 61, isPercussion: false, volume: 0.84, pan: 0.0, notes: [
            .init(startBeat: 0.04, durationBeats: 0.35, note: 57, velocity: 96),
            .init(startBeat: 0.36, durationBeats: 1.10, note: 62, velocity: 108),
            .init(startBeat: 0.36, durationBeats: 1.10, note: 69, velocity: 92),
        ]),
        DLSTrack(name: "Perc", program: 0, isPercussion: true, volume: 0.70, pan: 0.12, notes: [
            .init(startBeat: 0.04, durationBeats: 0.15, note: 38, velocity: 82),
            .init(startBeat: 0.36, durationBeats: 0.35, note: 38, velocity: 98),
        ]),
    ])
    buf = cleanBandShape(buf, highpassHz: 55, lowpassHz: 12500)
    buf.fadeOut(seconds: 0.25)
    buf.normalize(targetPeak: 0.84)
    return buf
}

func generateRoutPlayerSFX() throws -> StereoBuffer {
    var buf = try renderDLS(bpm: 120, totalSeconds: 1.8, reverbWetMix: 24, tracks: [
        DLSTrack(name: "Horn", program: 60, isPercussion: false, volume: 0.86, pan: 0.0, notes: [
            .init(startBeat: 0.04, durationBeats: 0.55, note: 53, velocity: 94),
            .init(startBeat: 0.58, durationBeats: 1.30, note: 50, velocity: 88),
        ]),
        DLSTrack(name: "Perc", program: 0, isPercussion: true, volume: 0.68, pan: -0.1, notes: [
            .init(startBeat: 0.04, durationBeats: 0.45, note: 41, velocity: 86),
            .init(startBeat: 0.58, durationBeats: 0.65, note: 41, velocity: 78),
        ]),
    ])
    buf = cleanBandShape(buf, highpassHz: 50, lowpassHz: 12000)
    buf.fadeOut(seconds: 0.30)
    buf.normalize(targetPeak: 0.82)
    return buf
}

// MARK: - Main

do {
    try FileManager.default.createDirectory(atPath: WAV_TMP_DIR, withIntermediateDirectories: true)

    let bpm = 108.0
    let loopSamples = 1_568_000 // exact 64 beats at 108 BPM * 44100 Hz
    let overlapSamples = 22_050 // 0.5s beat-locked overhang for click-free loop crossfading
    let renderSec = 132.0 * (60.0 / bpm)

    print("[1/18] Rendering music-calm (16-bar seamless Flavour A)...")
    var calmFull = try renderDLS(bpm: bpm, totalSeconds: renderSec, reverbWetMix: 28, tracks: make16BarScore(isClash: false))
    calmFull = pixelate(calmFull, downsampleFactor: 2, bits: 11, lowpassHz: 7400, wet: 0.72, seed: 101)
    var calmLoop = calmFull.sliced(start: loopSamples, length: loopSamples + overlapSamples)
    calmLoop.normalize(targetPeak: 0.72)
    try writeWav(buffer: calmLoop, to: "\(WAV_TMP_DIR)/music-calm.wav")

    print("[2/18] Rendering music-clash (16-bar seamless Flavour A)...")
    var clashFull = try renderDLS(bpm: bpm, totalSeconds: renderSec, reverbWetMix: 28, tracks: make16BarScore(isClash: true))
    clashFull = pixelate(clashFull, downsampleFactor: 2, bits: 11, lowpassHz: 7400, wet: 0.72, seed: 102)
    var clashLoop = clashFull.sliced(start: loopSamples, length: loopSamples + overlapSamples)
    clashLoop.normalize(targetPeak: 0.88)
    try writeWav(buffer: clashLoop, to: "\(WAV_TMP_DIR)/music-clash.wav")

    print("[3-5/18] Rendering Flavour A stingers...")
    try writeWav(buffer: try generateVictoryStinger(), to: "\(WAV_TMP_DIR)/stinger-victory.wav")
    try writeWav(buffer: try generateDefeatStinger(), to: "\(WAV_TMP_DIR)/stinger-defeat.wav")
    try writeWav(buffer: try generateBeatStinger(), to: "\(WAV_TMP_DIR)/stinger-beat.wav")

    print("[6-18/18] Rendering cleaner 44.1 kHz battlefield SFX...")
    try writeWav(buffer: generateSingleArrow(seed: 101, bowFreq: 146, fStart: 2350, fEnd: 880), to: "\(WAV_TMP_DIR)/sfx-arrow-1.wav")
    try writeWav(buffer: generateSingleArrow(seed: 102, bowFreq: 162, fStart: 2550, fEnd: 960), to: "\(WAV_TMP_DIR)/sfx-arrow-2.wav")
    try writeWav(buffer: generateSingleArrow(seed: 103, bowFreq: 136, fStart: 2150, fEnd: 820), to: "\(WAV_TMP_DIR)/sfx-arrow-3.wav")
    try writeWav(buffer: generateArrowVolley(), to: "\(WAV_TMP_DIR)/sfx-arrow-volley.wav")

    try writeWav(buffer: generateSling(seed: 201, pitchMult: 1.0), to: "\(WAV_TMP_DIR)/sfx-sling-1.wav")
    try writeWav(buffer: generateSling(seed: 202, pitchMult: 1.12), to: "\(WAV_TMP_DIR)/sfx-sling-2.wav")

    try writeWav(buffer: generateClashVariant(1), to: "\(WAV_TMP_DIR)/sfx-clash-1.wav")
    try writeWav(buffer: generateClashVariant(2), to: "\(WAV_TMP_DIR)/sfx-clash-2.wav")
    try writeWav(buffer: generateClashVariant(3), to: "\(WAV_TMP_DIR)/sfx-clash-3.wav")
    try writeWav(buffer: generateClashVariant(4), to: "\(WAV_TMP_DIR)/sfx-clash-4.wav")

    try writeWav(buffer: generateStakesSFX(), to: "\(WAV_TMP_DIR)/sfx-stakes.wav")
    try writeWav(buffer: try generateChargeSFX(), to: "\(WAV_TMP_DIR)/sfx-charge.wav")
    try writeWav(buffer: try generateStartHornSFX(), to: "\(WAV_TMP_DIR)/sfx-start-horn.wav")
    try writeWav(buffer: try generateCleanRallySFX(), to: "\(WAV_TMP_DIR)/sfx-rally.wav")
    try writeWav(buffer: try generateRoutEnemySFX(), to: "\(WAV_TMP_DIR)/sfx-rout-enemy.wav")
    try writeWav(buffer: try generateRoutPlayerSFX(), to: "\(WAV_TMP_DIR)/sfx-rout-player.wav")

    print("Rendered 21 WAVs cleanly to \(WAV_TMP_DIR)")
} catch {
    fputs("ERROR: \(error)\n", stderr)
    exit(1)
}
