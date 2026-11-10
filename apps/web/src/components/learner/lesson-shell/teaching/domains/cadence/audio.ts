import type { MusicEvent } from "./view-types";
export function startCadenceAudio(events: MusicEvent[], tempo = 60, unpitched = false): { stop: () => void; finished: Promise<void> } {
  if (!events.length) return { stop: () => undefined, finished: Promise.resolve() };
  const context = new AudioContext();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: () => void = () => undefined;
  const finished = new Promise<void>(resolve => { finish = resolve; });
  let closed = false;
  const stop = () => { if (closed) return; closed = true; clearTimeout(timer); void context.close().catch(() => undefined); finish(); };
  void context.resume().then(() => {
    if (closed) return;
    const start = context.currentTime + 0.05, seconds = 60 / tempo;
    events.forEach(event => {
      if (event.midi === undefined && !unpitched) return;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.frequency.value = event.midi === undefined ? 440 : 440 * Math.pow(2, (event.midi - 69) / 12);
      const at = start + event.atBeat * seconds, duration = event.beats * seconds;
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.04 * (event.velocity ?? 1), at + 0.01); gain.gain.linearRampToValueAtTime(0, at + Math.max(0.02, duration));
      oscillator.connect(gain); gain.connect(context.destination); oscillator.start(at); oscillator.stop(at + Math.max(0.03, duration));
    });
    timer = setTimeout(stop, 100 + Math.max(0, ...events.map(e => e.atBeat * seconds + e.beats * seconds)) * 1000);
  }).catch(stop);
  return { stop, finished };
}
