/**
 * 打卡提示音：用 Web Audio 合成一声柔和的「叮」，无需外部音频资源。
 * 浏览器/OTools webview 都有 AudioContext；被自动播放策略拦截时静默忽略。
 */
let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (context) return context;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
    return context;
  } catch {
    return null;
  }
}

function tone(ac: AudioContext, freq: number, start: number, duration: number, volume: number): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** 两声上行的清脆提示音（E5 → G5），总时长约 0.35s。 */
export function playCheckInSound(): void {
  const ac = audioContext();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();
  const start = ac.currentTime + 0.01;
  tone(ac, 659.25, start, 0.16, 0.12);
  tone(ac, 783.99, start + 0.11, 0.22, 0.1);
}
