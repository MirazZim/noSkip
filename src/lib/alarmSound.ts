// Alarm sounds, synthesised with Web Audio (no audio files). The whole ring is
// scheduled on the audio clock up front, so it plays on time even in a
// background tab where JS timers are throttled.

let ctx: AudioContext | null = null;
let playing: { master: GainNode; oscillators: OscillatorNode[] } | null = null;

function audio(): AudioContext | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx || ctx.state === "closed") ctx = new Ctx();
  return ctx;
}

/**
 * Call from a click (e.g. Start). Browsers only allow sound from a page the
 * user has interacted with; unlocking the context now lets the alarm ring later.
 */
export function primeAudio() {
  try { const c = audio(); if (c?.state === "suspended") void c.resume(); } catch { /* no audio */ }
}

export function stopSound() {
  if (!playing) return;
  for (const o of playing.oscillators) {
    try { o.stop(); } catch { /* already stopped */ }
  }
  try { playing.master.disconnect(); } catch { /* already gone */ }
  playing = null;
}

/** A quick swell to `peak` and fade back to silence (exponential ramps can't touch 0). */
function envelope(p: AudioParam, at: number, len: number, peak: number) {
  p.setValueAtTime(0.0001, at);
  p.exponentialRampToValueAtTime(peak, at + 0.01);
  p.exponentialRampToValueAtTime(0.0001, at + len);
}

function note(c: BaseAudioContext, out: AudioNode, freq: number, at: number, len: number, type: OscillatorType, peak: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  envelope(gain.gain, at, len, peak);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + len + 0.02);
  return osc;
}

/**
 * The strong alarm: bursts of four loud beeps every 1.6 s for `seconds`. Two
 * oscillators run throughout, and every beep is pitch and volume automation on
 * them. A node per beep would mean ~900 nodes for a 90 s ring, which costs
 * about 16× the CPU for the same sound. Returns the oscillators, to stop it early.
 */
export function scheduleStrongAlarm(c: BaseAudioContext, out: AudioNode, t0: number, seconds: number): OscillatorNode[] {
  const square = c.createOscillator(), squareGain = c.createGain();
  const edge = c.createOscillator(), edgeGain = c.createGain();   // an octave up, so it cuts through
  square.type = "square";
  edge.type = "sine";
  squareGain.gain.value = 0;
  edgeGain.gain.value = 0;
  square.connect(squareGain).connect(out);
  edge.connect(edgeGain).connect(out);

  let end = t0;
  for (let burst = 0; burst * 1.6 < seconds; burst++) {
    for (let i = 0; i < 4; i++) {
      const at = t0 + burst * 1.6 + i * 0.16;
      const f = i % 2 ? 1568 : 1175;   // G6 / D6, the pitch of a clock alarm
      square.frequency.setValueAtTime(f, at);
      edge.frequency.setValueAtTime(f * 2, at);
      envelope(squareGain.gain, at, 0.12, 0.22);
      envelope(edgeGain.gain, at, 0.1, 0.12);
      end = at + 0.14;
    }
  }
  for (const o of [square, edge]) {
    o.start(t0);
    o.stop(end);
  }
  return [square, edge];
}

/**
 * strong: an alarm-clock pattern for `seconds`, until stopSound().
 * gentle: two soft bell tones, once.
 */
export function playAlarm(style: "strong" | "gentle", seconds = 60) {
  try {
    stopSound();
    const c = audio();
    if (!c) return;
    void c.resume();
    const master = c.createGain();
    master.connect(c.destination);
    const t0 = c.currentTime + 0.05;
    const oscillators = style === "gentle"
      ? [note(c, master, 880, t0, 1.2, "sine", 0.3), note(c, master, 1318.5, t0 + 0.22, 1.2, "sine", 0.3)]
      : scheduleStrongAlarm(c, master, t0, seconds);
    playing = { master, oscillators };
  } catch { /* no audio */ }
}
