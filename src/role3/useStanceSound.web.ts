import { useCallback, useEffect, useRef } from "react";

export function useStanceSound() {
  const context = useRef<AudioContext | null>(null);
  const clicks = useRef<OscillatorNode[]>([]);
  const stop = useCallback(() => {
    clicks.current.forEach((click) => {
      click.stop();
      click.disconnect();
    });
    clicks.current = [];
  }, []);
  const play = useCallback(() => {
    stop();
    // Synthesize locally during the click: no download or delayed autoplay.
    const ctx = context.current || new AudioContext();
    context.current = ctx;
    void ctx.resume().catch(() => undefined);
    for (let i = 0; i < 38; i++) {
      const at = ctx.currentTime + 1.9 * (1 - Math.cbrt(1 - i / 38));
      const click = ctx.createOscillator();
      const gain = ctx.createGain();
      click.frequency.setValueAtTime(1700, at);
      click.frequency.exponentialRampToValueAtTime(900, at + 0.025);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.075, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.025);
      click.connect(gain);
      gain.connect(ctx.destination);
      click.onended = () => { click.disconnect(); gain.disconnect(); };
      click.start(at);
      click.stop(at + 0.03);
      clicks.current.push(click);
    }
  }, [stop]);
  useEffect(() => () => {
    stop();
    void context.current?.close().catch(() => undefined);
    context.current = null;
  }, [stop]);
  return { play, stop };
}
