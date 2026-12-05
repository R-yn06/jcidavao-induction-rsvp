import { useEffect, useRef, useState } from 'react';

type Controls = { stop: () => void };

/** Short beep and vibration so door staff know a code was read. */
function feedback() {
  try { navigator.vibrate?.(60); } catch { /* not supported */ }
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.09); o.onended = () => void ctx.close();
  } catch { /* audio blocked */ }
}

function cameraError(e: unknown) {
  const name = (e as { name?: string })?.name ?? '';
  if (!window.isSecureContext) return 'The camera needs a secure (https) connection.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera access was blocked. Allow the camera for this site in your browser settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.';
  return 'Could not start the camera. Please try again.';
}

/**
 * Live QR scanner using the device camera (back camera by default).
 * Calls onCode once per ticket: a code that stays in view is not read again until it has been out of view for 3 seconds.
 */
export default function CameraScanner({ onCode, paused = false }: { onCode: (code: string) => void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(() => { try { return localStorage.getItem('jci-scan-camera'); } catch { return null; } });
  const last = useRef<{ code: string; at: number; seen: number }>({ code: '', at: 0, seen: 0 });
  const onCodeRef = useRef(onCode);
  const pausedRef = useRef(paused);
  onCodeRef.current = onCode;
  pausedRef.current = paused;

  useEffect(() => {
    let controls: Controls | undefined;
    let alive = true;
    setStarting(true); setError('');
    (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 120 });
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } },
        };
        if (!video.current) return;
        const c = await reader.decodeFromConstraints(constraints, video.current, (result) => {
          if (!result || pausedRef.current) return;
          const code = result.getText().trim();
          const now = Date.now();
          if (!code) return;
          if (code === last.current.code && now - last.current.seen < 3000) { last.current.seen = now; return; }   // still in view
          if (now - last.current.at < 1200) return;                                                               // brief pause between tickets
          last.current = { code, at: now, seen: now };
          feedback();
          onCodeRef.current(code);
        });
        if (!alive) { c.stop(); return; }
        controls = c;
        setStarting(false);
        // Device labels are only available after permission is granted.
        const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        if (alive) setCameras(list);
      } catch (e) {
        if (alive) { setError(cameraError(e)); setStarting(false); }
      }
    })();
    return () => { alive = false; controls?.stop(); };
  }, [deviceId]);

  function pick(id: string) {
    setDeviceId(id || null);
    try { if (id) localStorage.setItem('jci-scan-camera', id); else localStorage.removeItem('jci-scan-camera'); } catch { /* ignore */ }
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
        {!error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
            <div className="h-3/5 w-3/5 max-w-[16rem] rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
          </div>)}
        {starting && !error && <p className="absolute inset-x-0 bottom-3 text-center text-sm text-white">Starting camera…</p>}
        {paused && !error && <p className="absolute inset-x-0 bottom-3 text-center text-sm text-white">Checking…</p>}
        {error && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white" role="alert">{error}</p>}
      </div>
      {cameras.length > 1 && (
        <select className="input" value={deviceId ?? ''} onChange={(e) => pick(e.target.value)} aria-label="Camera">
          <option value="">Back camera (default)</option>
          {cameras.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
        </select>)}
      <p className="text-xs text-muted">Hold the QR code inside the frame. Each code is checked once; you will hear a beep when it is read.</p>
    </div>
  );
}
