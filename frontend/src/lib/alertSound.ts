import type { AlertLevel } from './types';

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const AudioCtx =
    window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockAlertAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore autoplay policy rejection until next user gesture
    });
  }
}

function scheduleTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  waveform: OscillatorType,
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = waveform;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Subtle single-note confirmation ping played when the operator turns
 * alert notifications ON, confirming audio is unlocked.
 */
export function playConfirmPing(): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  try {
    scheduleTone(ctx, 698.46, 0, 0.13, 0.09, 'sine');
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

/**
 * Plays a distinct, non-harsh synthesized control-room alert chime:
 * - WARNING: 2-tone ascending warm chime (~320 ms)
 * - CRITICAL: 3-pulse urgent harmonic alert (~580 ms)
 */
export function playAlertChime(level: AlertLevel): void {
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  try {
    if (level === 'WARNING') {
      scheduleTone(ctx, 880.0, 0.0, 0.14, 0.11, 'triangle');
      scheduleTone(ctx, 1108.73, 0.14, 0.18, 0.12, 'triangle');
      return;
    }

    // CRITICAL: unmistakable 3-pulse control-room chime
    scheduleTone(ctx, 1318.51, 0.0, 0.13, 0.15, 'triangle');
    scheduleTone(ctx, 659.25, 0.0, 0.13, 0.07, 'sine');

    scheduleTone(ctx, 1046.5, 0.16, 0.13, 0.14, 'triangle');
    scheduleTone(ctx, 523.25, 0.16, 0.13, 0.07, 'sine');

    scheduleTone(ctx, 1318.51, 0.32, 0.24, 0.16, 'triangle');
    scheduleTone(ctx, 659.25, 0.32, 0.24, 0.08, 'sine');
  } catch {
    // Ignore Web Audio scheduling errors
  }
}
