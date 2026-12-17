import { useCallback, useEffect, useRef, useState } from 'react';

const stopStream = (stream) => stream?.getTracks().forEach((track) => track.stop());

const CAMERA_ERRORS = {
  NotAllowedError: 'لازم تسمح للموقع باستخدام الكاميرا من إعدادات المتصفح',
  NotFoundError: 'مفيش كاميرا متوصلة بالجهاز ده',
  NotReadableError: 'الكاميرا مستخدمة في برنامج تاني',
};

/**
 * Live camera inside the page (works on phones and laptops, over HTTPS or localhost).
 *   const camera = useCamera();
 *   <video ref={camera.videoRef} />  camera.start()  await camera.capture() → File
 */
export function useCamera({ facingMode = 'environment' } = {}) {
  const streamRef = useRef(null);
  const videoElRef = useRef(null);
  const wanted = useRef(0); // the latest start(): an older one, or one stopped meanwhile, lets its camera go
  const [status, setStatus] = useState('idle'); // idle | starting | ready | error
  const [error, setError] = useState('');

  const attach = useCallback((video) => {
    if (!video || !streamRef.current) return;
    video.srcObject = streamRef.current;
    video.play?.().catch(() => {});
  }, []);

  /** Callback ref: works whether the <video> mounts before or after the stream starts. */
  const videoRef = useCallback(
    (node) => {
      videoElRef.current = node;
      attach(node);
    },
    [attach],
  );

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(window.isSecureContext ? 'المتصفح ده مش بيدعم الكاميرا' : 'الكاميرا بتشتغل بس على رابط آمن (https)');
      setStatus('error');
      return;
    }
    wanted.current += 1;
    const mine = wanted.current;
    setStatus('starting');
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      if (wanted.current !== mine) return stopStream(stream);
      stopStream(streamRef.current);
      streamRef.current = stream;
      attach(videoElRef.current);
      setStatus('ready');
    } catch (err) {
      if (wanted.current !== mine) return;
      setError(CAMERA_ERRORS[err?.name] ?? 'تعذر تشغيل الكاميرا');
      setStatus('error');
    }
  }, [attach, facingMode]);

  const stop = useCallback(() => {
    wanted.current += 1;
    stopStream(streamRef.current);
    streamRef.current = null;
    setStatus('idle');
  }, []);

  /** Grabs the current frame as a JPEG File. */
  const capture = useCallback(async ({ quality = 0.9 } = {}) => {
    const video = videoElRef.current;
    if (!video?.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return blob ? new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }) : null;
  }, []);

  // Always release the camera when the component goes away.
  useEffect(() => {
    const streamHolder = streamRef;
    const latest = wanted;
    return () => {
      latest.current += 1;
      stopStream(streamHolder.current);
    };
  }, []);

  return { videoRef, status, error, start, stop, capture };
}
