import type { AlarmSoundStyle } from "../types";

const ENCOURAGING_MESSAGES = [
  "Szuper vagy, megcsináltad!",
  "Bravó! Egy apró lépés, máris előrébb vagy.",
  "Így tovább! A legnehezebb rész az elindulás volt.",
  "Megvan! Minden egyes apró pipa számít.",
  "Szép munka! Adj magadnak egy nyugodt mosolyt.",
  "Pontos találat! Máris mozgásba lendültél.",
  "Nagyszerű! Egy dologgal kevesebb nyomja a fejed.",
];

export function pickEncouragingMessage(lastMessage?: string): string {
  const pool = ENCOURAGING_MESSAGES.filter((msg) => msg !== lastMessage);
  const index = Math.floor(Math.random() * pool.length);
  return pool[index] ?? ENCOURAGING_MESSAGES[0];
}

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export async function ensureAudioResumed(): Promise<AudioContext | null> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    // Silent 1-sample buffer unlock for iOS/Android mobile browsers
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playSoftChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const startChime = () => {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6 pleasant warm chime
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.11 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.7);
      });
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(startChime).catch(() => {});
    } else {
      startChime();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export interface AlarmSoundOption {
  id: AlarmSoundStyle;
  label: string;
  description: string;
}

export const ALARM_SOUND_OPTIONS: AlarmSoundOption[] = [
  {
    id: "tibetan_gong",
    label: "Lágy tibeti gong",
    description: "Mély, nyugtató, fokozatosan elhalkuló rezgés – kíméletesebb napokra",
  },
  {
    id: "digital_alarm",
    label: "Klasszikus digitális ébresztőóra",
    description: "Éles, pattogó „bip-bip-bip” sorozat",
  },
  {
    id: "spaceship_siren",
    label: "Űrhajó vészsziréna",
    description: "Hullámzó, egyre emelkedő frekvenciájú, brutál figyelemfelkeltő sziréna",
  },
  {
    id: "retro_arcade",
    label: "Vidám játéktermi (Retro) dallam",
    description: "Gyors, dopamin-barát csilingelés",
  },
];

export function getAlarmSoundLabel(style?: AlarmSoundStyle): string {
  return (
    ALARM_SOUND_OPTIONS.find((opt) => opt.id === style)?.label ??
    "Alapértelmezett hang"
  );
}

let activeAlarmMasterGain: GainNode | null = null;
let activeAlarmOscillators: OscillatorNode[] = [];

export function stopActiveAlarmAudio(): void {
  try {
    activeAlarmOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    });
    activeAlarmOscillators = [];
    if (activeAlarmMasterGain) {
      activeAlarmMasterGain.disconnect();
      activeAlarmMasterGain = null;
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function playUrgentAlarmPattern(
  style: AlarmSoundStyle = "spaceship_siren",
  volume = 0.75,
): Promise<void> {
  try {
    const ctx = await ensureAudioResumed();
    if (!ctx) return;

    stopActiveAlarmAudio();

    const safeVol = Math.min(1, Math.max(0.1, volume));
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(safeVol, ctx.currentTime);
    masterGain.connect(ctx.destination);
    activeAlarmMasterGain = masterGain;

    const now = ctx.currentTime;
    const createdOscs: OscillatorNode[] = [];

    if (style === "tibetan_gong") {
      // Deep calming singing-bowl / gong resonance with warm beating harmonics and slow decay
      const partials = [
        { freq: 196.0, gain: 0.42, dur: 2.3 },
        { freq: 197.6, gain: 0.3, dur: 2.3 },
        { freq: 294.0, gain: 0.18, dur: 1.9 },
        { freq: 392.0, gain: 0.12, dur: 1.6 },
        { freq: 528.0, gain: 0.08, dur: 1.3 },
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(p.freq, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(p.gain, now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);

        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + p.dur + 0.05);
        createdOscs.push(osc);
      });
    } else if (style === "digital_alarm") {
      // Classic sharp quartz alarm: two bursts of crisp "bip-bip-bip-bip"
      const beepStarts = [0, 0.14, 0.28, 0.42, 0.78, 0.92, 1.06, 1.2];
      beepStarts.forEach((offset) => {
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(2200, now + offset);

        harmonic.type = "sine";
        harmonic.frequency.setValueAtTime(4400, now + offset);

        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.26, now + offset + 0.008);
        g.gain.setValueAtTime(0.24, now + offset + 0.068);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.085);

        osc.connect(g);
        harmonic.connect(g);
        g.connect(masterGain);

        osc.start(now + offset);
        harmonic.start(now + offset);
        osc.stop(now + offset + 0.095);
        harmonic.stop(now + offset + 0.095);
        createdOscs.push(osc, harmonic);
      });
    } else if (style === "retro_arcade") {
      // Upbeat 8-bit chiptune dopamine fanfare
      const notes = [
        { freq: 523.25, start: 0, dur: 0.09 }, // C5
        { freq: 659.25, start: 0.095, dur: 0.09 }, // E5
        { freq: 783.99, start: 0.19, dur: 0.09 }, // G5
        { freq: 1046.5, start: 0.285, dur: 0.14 }, // C6
        { freq: 783.99, start: 0.45, dur: 0.09 }, // G5
        { freq: 1046.5, start: 0.55, dur: 0.09 }, // C6
        { freq: 1318.51, start: 0.65, dur: 0.12 }, // E6
        { freq: 1567.98, start: 0.78, dur: 0.28 }, // G6
      ];
      notes.forEach(({ freq, start, dur }) => {
        const oscLead = ctx.createOscillator();
        const oscBass = ctx.createOscillator();
        const g = ctx.createGain();

        oscLead.type = "square";
        oscLead.frequency.setValueAtTime(freq, now + start);

        oscBass.type = "triangle";
        oscBass.frequency.setValueAtTime(freq * 0.5, now + start);

        g.gain.setValueAtTime(0.0001, now + start);
        g.gain.exponentialRampToValueAtTime(0.24, now + start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

        oscLead.connect(g);
        oscBass.connect(g);
        g.connect(masterGain);

        oscLead.start(now + start);
        oscBass.start(now + start);
        oscLead.stop(now + start + dur + 0.02);
        oscBass.stop(now + start + dur + 0.02);
        createdOscs.push(oscLead, oscBass);
      });
    } else {
      // "spaceship_siren": Escalating, undulating sci-fi emergency siren
      const sweeps = [
        { start: 0, dur: 0.68, f1: 420, f2: 1220, f3: 640 },
        { start: 0.72, dur: 0.78, f1: 580, f2: 1580, f3: 920 },
        { start: 1.54, dur: 0.62, f1: 720, f2: 1840, f3: 1760 },
      ];
      sweeps.forEach(({ start, dur, f1, f2, f3 }) => {
        const oscMain = ctx.createOscillator();
        const oscSub = ctx.createOscillator();
        const g = ctx.createGain();

        oscMain.type = "sawtooth";
        oscMain.frequency.setValueAtTime(f1, now + start);
        oscMain.frequency.exponentialRampToValueAtTime(f2, now + start + dur * 0.65);
        oscMain.frequency.exponentialRampToValueAtTime(f3, now + start + dur);

        oscSub.type = "square";
        oscSub.frequency.setValueAtTime(f1 * 0.5, now + start);
        oscSub.frequency.exponentialRampToValueAtTime(f2 * 0.5, now + start + dur * 0.65);
        oscSub.frequency.exponentialRampToValueAtTime(f3 * 0.5, now + start + dur);

        g.gain.setValueAtTime(0.0001, now + start);
        g.gain.exponentialRampToValueAtTime(0.26, now + start + 0.03);
        g.gain.setValueAtTime(0.26, now + start + dur - 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

        oscMain.connect(g);
        oscSub.connect(g);
        g.connect(masterGain);

        oscMain.start(now + start);
        oscSub.start(now + start);
        oscMain.stop(now + start + dur + 0.03);
        oscSub.stop(now + start + dur + 0.03);
        createdOscs.push(oscMain, oscSub);
      });
    }

    activeAlarmOscillators = createdOscs;
  } catch {
    // Ignore audio context restrictions
  }
}

export function triggerAlarmVibration(): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([450, 140, 450, 140, 750]);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function stopAlarmVibration(): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore
  }
}
