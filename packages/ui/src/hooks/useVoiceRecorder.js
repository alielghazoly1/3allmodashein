import { useCallback, useEffect, useRef, useState } from 'react';
import { UPLOAD_LIMITS } from '@3allmoda/shared';

/** Best format each browser records well: Chrome/Edge/Firefox → Opus, Safari/iPhone → MP4 (AAC). */
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm'];
const BITRATE = 32_000; // clear voice, ~240 KB per minute
const LIVE_BARS = 40;
const WAVEFORM_BARS = 48;
const MIN_SECONDS = 0.8;
const TICK_MS = 100;

export const VOICE_ERRORS = Object.freeze({
  unsupported: 'المتصفح ده مش بيدعم تسجيل الصوت — جرب كروم أو سفاري بآخر تحديث.',
  insecure: 'تسجيل الصوت بيشتغل بس لما الموقع يكون مفتوح بلينك آمن (https).',
  denied: 'المايك مقفول للموقع — اسمح بالمايك من إعدادات المتصفح (علامة القفل جنب اللينك) وجرب تاني.',
  noMic: 'مفيش مايك متوصل بالجهاز ده.',
  busy: 'المايك مستخدم في برنامج تاني دلوقتي — اقفله وجرب تاني.',
  tooShort: 'التسجيل قصير جداً — دوس على المايك واتكلم، وبعدين ابعت.',
  failed: 'حصلت مشكلة في التسجيل — جرب تاني.',
});

const permissionError = (name) => {
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return VOICE_ERRORS.denied;
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return VOICE_ERRORS.noMic;
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return VOICE_ERRORS.busy;
  return VOICE_ERRORS.failed;
};

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

export const voiceFileName = (mimeType = '') => `voice.${/mp4|m4a|aac/.test(mimeType) ? 'm4a' : /ogg/.test(mimeType) ? 'ogg' : 'webm'}`;

/** Loudness samples → WAVEFORM_BARS bars (0–100), scaled to the loudest moment. */
function toWaveform(samples) {
  if (!samples.length) return [];
  const peak = Math.max(...samples, 1);
  return Array.from({ length: WAVEFORM_BARS }, (_, i) => {
    const start = Math.floor((i * samples.length) / WAVEFORM_BARS);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / WAVEFORM_BARS));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += samples[j] ?? 0;
    return Math.round(Math.min(100, (sum / (end - start) / peak) * 100));
  });
}

/** Stops the microphone and the level meter of a recording session. */
function releaseSession(session) {
  if (!session) return;
  clearInterval(session.timer);
  for (const track of session.stream?.getTracks() ?? []) track.stop();
  session.context?.close().catch(() => {});
}

/** Unmount: drop whatever is being recorded and free the memory. */
function disposeAll(sessionRef, urlRef) {
  const session = sessionRef.current;
  if (session) {
    session.discard = true;
    if (session.recorder.state !== 'inactive') session.recorder.stop();
    releaseSession(session);
    sessionRef.current = null;
  }
  if (urlRef.current) URL.revokeObjectURL(urlRef.current);
}

/**
 * Records a voice note in the browser.
 *   const voice = useVoiceRecorder();
 *   voice.start()            → asks for the microphone, then records (status 'recording')
 *   await voice.stop()       → { blob, url, duration, waveform, mimeType, fileName } (status 'recorded')
 *   voice.cancel()           → throws the recording away
 *   voice.levels / elapsed   → live meter and timer for the UI; voice.error → why it failed, in Arabic
 * Stops by itself at the maximum length (2 minutes).
 */
export function useVoiceRecorder({ maxSeconds = UPLOAD_LIMITS.maxVoiceSeconds } = {}) {
  const [status, setStatus] = useState('idle'); // idle | requesting | recording | recorded
  const [error, setError] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState([]);
  const [recording, setRecording] = useState(null);
  const sessionRef = useRef(null);
  const urlRef = useRef(null);

  useEffect(() => () => disposeAll(sessionRef, urlRef), []);

  const clearRecording = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setRecording(null);
  }, []);

  const start = useCallback(async () => {
    if (sessionRef.current) return;
    setError(null);
    clearRecording();
    if (typeof window === 'undefined' || !window.isSecureContext) return setError(VOICE_ERRORS.insecure);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError(VOICE_ERRORS.unsupported);

    setStatus('requesting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      setStatus('idle');
      return setError(permissionError(err?.name));
    }

    const preferred = pickMimeType();
    let recorder;
    try {
      recorder = new MediaRecorder(stream, { ...(preferred && { mimeType: preferred }), audioBitsPerSecond: BITRATE });
    } catch {
      for (const track of stream.getTracks()) track.stop();
      setStatus('idle');
      return setError(VOICE_ERRORS.unsupported);
    }

    const session = { recorder, stream, chunks: [], samples: [], startedAt: performance.now(), discard: false, resolveStop: null };
    sessionRef.current = session;

    // live level meter (optional — recording works without it)
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      const context = new AudioContextClass();
      context.resume?.();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      Object.assign(session, { context, analyser, buffer: new Uint8Array(analyser.fftSize) });
    } catch {
      /* no meter */
    }

    recorder.ondataavailable = (event) => {
      if (event.data?.size) session.chunks.push(event.data);
    };
    recorder.onstop = () => {
      const seconds = (performance.now() - session.startedAt) / 1000;
      const mimeType = recorder.mimeType || preferred || 'audio/webm';
      const blob = new Blob(session.chunks, { type: mimeType });
      releaseSession(session);
      if (sessionRef.current === session) sessionRef.current = null;
      setElapsed(0);
      setLevels([]);

      let result = null;
      if (session.discard) {
        setStatus('idle');
      } else if (seconds < MIN_SECONDS || !blob.size) {
        setStatus('idle');
        setError(VOICE_ERRORS.tooShort);
      } else {
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        result = {
          blob,
          url,
          mimeType,
          fileName: voiceFileName(mimeType),
          duration: Math.min(seconds, maxSeconds),
          waveform: toWaveform(session.samples),
          reachedLimit: seconds >= maxSeconds - 0.25,
        };
        setRecording(result);
        setStatus('recorded');
      }
      session.resolveStop?.(result);
    };
    recorder.onerror = () => {
      session.discard = true;
      setError(VOICE_ERRORS.failed);
      if (recorder.state !== 'inactive') recorder.stop();
    };

    session.timer = setInterval(() => {
      const seconds = (performance.now() - session.startedAt) / 1000;
      if (session.analyser) {
        session.analyser.getByteTimeDomainData(session.buffer);
        let sum = 0;
        for (const value of session.buffer) {
          const sample = (value - 128) / 128;
          sum += sample * sample;
        }
        const level = Math.min(100, Math.round(Math.sqrt(sum / session.buffer.length) * 320));
        session.samples.push(level);
        setLevels((previous) => [...previous.slice(-(LIVE_BARS - 1)), level]);
      }
      setElapsed(seconds);
      if (seconds >= maxSeconds && recorder.state === 'recording') recorder.stop(); // limit reached → ready to listen & send
    }, TICK_MS);

    recorder.start(250);
    setStatus('recording');
    return undefined;
  }, [clearRecording, maxSeconds]);

  /** Finishes the recording → resolves with it (or null if nothing usable was recorded). */
  const stop = useCallback(
    () =>
      new Promise((resolve) => {
        const session = sessionRef.current;
        if (!session || session.recorder.state === 'inactive') return resolve(null);
        session.resolveStop = resolve;
        session.recorder.stop();
        return undefined;
      }),
    [],
  );

  /** Throws away the recording in progress or the one waiting to be sent. */
  const cancel = useCallback(() => {
    const session = sessionRef.current;
    if (session) {
      session.discard = true;
      if (session.recorder.state !== 'inactive') session.recorder.stop();
    }
    clearRecording();
    setStatus('idle');
  }, [clearRecording]);

  const clearError = useCallback(() => setError(null), []);

  return { status, error, elapsed, levels, recording, start, stop, cancel, clearError, maxSeconds };
}
