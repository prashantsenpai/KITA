import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AvatarEmotion,
  AvatarGesture,
  ChatMessage,
  CompanionSettings,
  LiveConnectionState,
  MemoryNote,
} from "../types";
import { detectEmotionFromText, detectGestureFromText } from "../utils/emotion";
import type { VowelWeights } from "../avatar/MarinVrmScene";

function float32To16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  let samples: Float32Array;
  if (inputSampleRate === 16000) {
    samples = input;
  } else {
    const ratio = inputSampleRate / 16000;
    const targetLength = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(targetLength);
    for (let i = 0; i < targetLength; i++) {
      const srcIdx = i * ratio;
      const i0 = Math.floor(srcIdx);
      const i1 = Math.min(input.length - 1, i0 + 1);
      const frac = srcIdx - i0;
      samples[i] = input[i0] * (1 - frac) + input[i1] * frac;
    }
  }

  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

interface UseMarinLiveOptions {
  settings: CompanionSettings;
  memoryNotes: MemoryNote[];
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onAddMemoryFacts: (facts: string[]) => void;
}

export function useMarinLive({
  settings,
  memoryNotes,
  messages,
  onAddMessage,
  onAddMemoryFacts,
}: UseMarinLiveOptions) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>("idle");
  const [micActive, setMicActive] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTypingReply, setIsTypingReply] = useState(false);
  const [emotion, setEmotion] = useState<AvatarEmotion>("happy");
  const [gesture, setGesture] = useState<AvatarGesture>("idle");
  const [liveSubtitle, setLiveSubtitle] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mouthOpenRef = useRef(0);
  const vowelWeightsRef = useRef<VowelWeights>({ aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 });
  const faceLookTargetRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoIntervalRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceTrackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFaceFrameRef = useRef<Uint8ClampedArray | null>(null);
  const prevMotionFrameRef = useRef<Uint8ClampedArray | null>(null);
  const lastVisionTriggerRef = useRef(0);
  const consecutiveWaveFramesRef = useRef(0);
  const greetedCameraRef = useRef(false);
  const visionInFlightRef = useRef(false);
  const gestureTimeoutRef = useRef<number | null>(null);
  const lipSyncRafRef = useRef(0);
  const isMountedRef = useRef(true);

  const inputTranscriptBufRef = useRef("");
  const outputTranscriptBufRef = useRef("");
  const turnsSinceExtractRef = useRef(0);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const memoryNotesRef = useRef(memoryNotes);
  memoryNotesRef.current = memoryNotes;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const micActiveRef = useRef(micActive);
  micActiveRef.current = micActive;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const connectionStateRef = useRef(connectionState);
  connectionStateRef.current = connectionState;
  const facingModeRef = useRef(facingMode);
  facingModeRef.current = facingMode;

  const triggerGesture = useCallback(
    (nextGesture: AvatarGesture, nextEmotion?: AvatarEmotion, durationMs = 3600) => {
      if (gestureTimeoutRef.current) {
        window.clearTimeout(gestureTimeoutRef.current);
        gestureTimeoutRef.current = null;
      }
      if (nextEmotion) {
        setEmotion(nextEmotion);
      }
      setGesture(nextGesture);
      if (nextGesture !== "idle") {
        gestureTimeoutRef.current = window.setTimeout(() => {
          setGesture((prev) => (prev === nextGesture ? "idle" : prev));
          gestureTimeoutRef.current = null;
        }, durationMs);
      }
    },
    []
  );

  const stopOutputPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    mouthOpenRef.current = 0;
    vowelWeightsRef.current = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    setIsSpeaking(false);
  }, []);

  const commitPendingTranscripts = useCallback(
    (which: "input" | "output" | "both") => {
      if ((which === "input" || which === "both") && inputTranscriptBufRef.current.trim()) {
        const text = inputTranscriptBufRef.current.trim();
        inputTranscriptBufRef.current = "";
        const userGesture = detectGestureFromText(text, "user");
        if (userGesture === "hide_face") {
          triggerGesture("hide_face", "blushing", 4000);
        } else if (userGesture === "wave") {
          triggerGesture("wave", "happy", 3000);
        }
        onAddMessage({
          id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: "user",
          text,
          timestamp: Date.now(),
        });
      }

      if ((which === "output" || which === "both") && outputTranscriptBufRef.current.trim()) {
        const text = outputTranscriptBufRef.current.trim();
        outputTranscriptBufRef.current = "";
        const detected = detectEmotionFromText(text);
        setEmotion(detected);
        const marinGesture = detectGestureFromText(text, "marin");
        if (marinGesture) {
          triggerGesture(marinGesture, detected, 3400);
        }
        onAddMessage({
          id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: "marin",
          text,
          timestamp: Date.now(),
          emotion: detected,
        });

        turnsSinceExtractRef.current += 1;
        if (settingsRef.current.memoryEnabled && turnsSinceExtractRef.current >= 2) {
          turnsSinceExtractRef.current = 0;
          const recent = messagesRef.current.slice(-5).map((m) => ({
            role: m.role,
            text: m.text,
          }));
          recent.push({ role: "marin", text });
          fetch("/api/memory/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              turns: recent,
              existingFacts: memoryNotesRef.current.map((n) => n.fact),
            }),
          })
            .then((r) => (r.ok ? r.json() : { facts: [] }))
            .then((data: { facts?: string[] }) => {
              if (data.facts && data.facts.length > 0) {
                onAddMemoryFacts(data.facts);
              }
            })
            .catch(() => {
              // non-fatal background extraction
            });
        }
      }
    },
    [onAddMessage, onAddMemoryFacts, triggerGesture]
  );

  const playPcm24kChunk = useCallback((base64Data: string) => {
    const ctx = outputAudioCtxRef.current;
    const analyser = analyserRef.current;
    if (!ctx || !analyser) return;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const float32 = base64Pcm24kToFloat32(base64Data);
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }

    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;
    activeSourcesRef.current.add(source);
    setIsSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSpeaking(false);
        mouthOpenRef.current = 0;
        vowelWeightsRef.current = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
      }
    };
  }, []);

  const startLipSyncLoop = useCallback(() => {
    cancelAnimationFrame(lipSyncRafRef.current);
    const fftLen = 512;
    const timeData = new Float32Array(fftLen);
    const freqData = new Uint8Array(fftLen / 2);

    const avgBand = (start: number, end: number) => {
      let sum = 0;
      for (let i = start; i <= end; i++) {
        sum += freqData[i];
      }
      return sum / ((end - start + 1) * 255);
    };

    const loop = () => {
      const analyser = analyserRef.current;
      if (analyser && activeSourcesRef.current.size > 0) {
        analyser.getFloatTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const s = timeData[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const gated = Math.max(0, rms - 0.006);
        const targetOpen =
          gated > 0 ? Math.min(1, Math.pow(gated * 13.5, 0.65)) : 0;

        mouthOpenRef.current =
          targetOpen > mouthOpenRef.current
            ? mouthOpenRef.current * 0.3 + targetOpen * 0.7
            : mouthOpenRef.current * 0.54 + targetOpen * 0.46;

        if (targetOpen === 0 && mouthOpenRef.current < 0.014) {
          mouthOpenRef.current = 0;
        }

        if (mouthOpenRef.current < 0.02) {
          const prev = vowelWeightsRef.current;
          vowelWeightsRef.current = {
            aa: prev.aa * 0.45,
            ih: prev.ih * 0.45,
            ou: prev.ou * 0.45,
            ee: prev.ee * 0.45,
            oh: prev.oh * 0.45,
          };
        } else {
          analyser.getByteFrequencyData(freqData);
          const bLow = avgBand(6, 13);     // ~280-610 Hz
          const bMid = avgBand(14, 28);    // ~655-1310 Hz
          const bFront = avgBand(29, 62);  // ~1360-2905 Hz
          const bBright = avgBand(63, 96); // ~2950-4500 Hz

          // Winner-take-most sharpened formants so each syllable forms a distinct, clearly visible vowel
          const sAa = Math.pow(Math.max(0.05, bMid * 1.55 - bFront * 0.14), 2.1);
          const sOh = Math.pow(Math.max(0.02, bLow * 0.9 + bMid * 0.45 - bBright * 0.18), 2.1);
          const sOu = Math.pow(Math.max(0.01, bLow * 1.2 - bMid * 0.2), 2.1);
          const sEe = Math.pow(Math.max(0.01, bFront * 1.2 - bLow * 0.18), 2.1);
          const sIh = Math.pow(Math.max(0.01, bBright * 0.95 + bFront * 0.42 - bMid * 0.2), 2.1);

          const maxS = Math.max(sAa, sOh, sOu, sEe, sIh, 0.0001);
          // Ensure jaw opens cleanly (aa >= 0.42) on voiced energy while dominant viseme peaks near 0.9
          const normAa = Math.max(0.42, (sAa / maxS) * 0.95);
          const normOh = (sOh / maxS) * 0.85;
          const normOu = (sOu / maxS) * 0.72;
          const normEe = (sEe / maxS) * 0.78;
          const normIh = (sIh / maxS) * 0.65;

          const prev = vowelWeightsRef.current;
          vowelWeightsRef.current = {
            aa: prev.aa * 0.35 + normAa * 0.65,
            oh: prev.oh * 0.35 + normOh * 0.65,
            ou: prev.ou * 0.35 + normOu * 0.65,
            ee: prev.ee * 0.35 + normEe * 0.65,
            ih: prev.ih * 0.35 + normIh * 0.65,
          };
        }
      } else {
        mouthOpenRef.current *= 0.48;
        if (mouthOpenRef.current < 0.01) mouthOpenRef.current = 0;
        const prev = vowelWeightsRef.current;
        vowelWeightsRef.current = {
          aa: prev.aa < 0.01 ? 0 : prev.aa * 0.45,
          ih: prev.ih < 0.01 ? 0 : prev.ih * 0.45,
          ou: prev.ou < 0.01 ? 0 : prev.ou * 0.45,
          ee: prev.ee < 0.01 ? 0 : prev.ee * 0.45,
          oh: prev.oh < 0.01 ? 0 : prev.oh * 0.45,
        };
      }
      lipSyncRafRef.current = requestAnimationFrame(loop);
    };
    lipSyncRafRef.current = requestAnimationFrame(loop);
  }, []);

  const cleanupLiveResources = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    stopOutputPlayback();
    cancelAnimationFrame(lipSyncRafRef.current);
    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
      analyserRef.current = null;
    }
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    commitPendingTranscripts("both");
    setMicActive(false);
  }, [commitPendingTranscripts, stopOutputPlayback]);

  const disconnectLive = useCallback(() => {
    cleanupLiveResources();
    setConnectionState("idle");
    setLiveSubtitle("");
  }, [cleanupLiveResources]);

  const connectLive = useCallback(async () => {
    if (connectionState === "connecting" || connectionState === "connected") {
      return;
    }

    setErrorMessage(null);
    setConnectionState("connecting");

    try {
      // Request mic permission first
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;

      // Setup 24kHz Output AudioContext + Analyser + gentle warmth/softening EQ
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await outputCtx.resume();
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.28;

      const warmthLow = outputCtx.createBiquadFilter();
      warmthLow.type = "lowshelf";
      warmthLow.frequency.value = 240;
      warmthLow.gain.value = 1.5;

      const softenHigh = outputCtx.createBiquadFilter();
      softenHigh.type = "highshelf";
      softenHigh.frequency.value = 5600;
      softenHigh.gain.value = -2.8;

      analyser.connect(warmthLow);
      warmthLow.connect(softenHigh);
      softenHigh.connect(outputCtx.destination);

      outputAudioCtxRef.current = outputCtx;
      analyserRef.current = analyser;
      nextStartTimeRef.current = 0;
      startLipSyncLoop();

      // Setup 16kHz Input AudioContext (resamples cleanly if device enforces 44.1/48kHz)
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      await inputCtx.resume();
      inputAudioCtxRef.current = inputCtx;

      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: "init",
            voiceName: settingsRef.current.voiceName,
            userName: settingsRef.current.userName,
            memoryEnabled: settingsRef.current.memoryEnabled,
            memoryNotes: memoryNotesRef.current,
            recentHistory: messagesRef.current.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
            })),
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            data?: string;
            text?: string;
            gesture?: AvatarGesture;
            emotion?: AvatarEmotion;
            message?: string;
            reason?: string;
          };

          if (msg.type === "ready") {
            setConnectionState("connected");
            setMicActive(true);
            triggerGesture("wave", "happy", 2400);

            // Wire mic processor once Live session is ready
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(2048, 1, 1);
            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;

            processor.onaudioprocess = (e) => {
              if (
                !micActiveRef.current ||
                !wsRef.current ||
                wsRef.current.readyState !== WebSocket.OPEN
              ) {
                return;
              }
              const channel = e.inputBuffer.getChannelData(0);
              let sumSq = 0;
              for (let i = 0; i < channel.length; i++) {
                sumSq += channel[i] * channel[i];
              }
              const micRms = Math.sqrt(sumSq / channel.length);
              // Suppress soft speaker bleed while Marin is talking so she doesn't reply to herself
              if (isSpeakingRef.current && micRms < 0.018) {
                return;
              }
              const base64 = float32To16kPcmBase64(channel, inputCtx.sampleRate);
              wsRef.current.send(JSON.stringify({ type: "audio", data: base64 }));
            };

            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
            processorRef.current = processor;
          } else if (msg.type === "avatarAction") {
            triggerGesture(
              msg.gesture || "idle",
              msg.emotion,
              msg.gesture === "hide_face" ? 4200 : 3400
            );
          } else if (msg.type === "audio" && msg.data) {
            commitPendingTranscripts("input");
            playPcm24kChunk(msg.data);
          } else if (msg.type === "inputTranscript" && msg.text) {
            inputTranscriptBufRef.current += msg.text;
          } else if (msg.type === "outputTranscript" && msg.text) {
            outputTranscriptBufRef.current += msg.text;
            const currentText = outputTranscriptBufRef.current.trim();
            setLiveSubtitle(currentText);
            const detected = detectEmotionFromText(currentText);
            setEmotion(detected);
            const detectedGesture = detectGestureFromText(currentText, "marin");
            if (detectedGesture === "hide_face") {
              triggerGesture(detectedGesture, detected, 3400);
            }
          } else if (msg.type === "interrupted") {
            stopOutputPlayback();
            commitPendingTranscripts("output");
            setLiveSubtitle("");
          } else if (msg.type === "turnComplete") {
            commitPendingTranscripts("both");
          } else if (msg.type === "error") {
            setErrorMessage(msg.message || "Live connection error.");
            setConnectionState("error");
            cleanupLiveResources();
          } else if (msg.type === "closed") {
            disconnectLive();
          }
        } catch (err) {
          console.error("Failed parsing live ws message:", err);
        }
      };

      ws.onerror = () => {
        setErrorMessage("WebSocket connection to Marin failed.");
        setConnectionState("error");
        cleanupLiveResources();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          disconnectLive();
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Microphone permission is required for live voice chat.";
      setErrorMessage(msg);
      setConnectionState("error");
      cleanupLiveResources();
    }
  }, [
    cleanupLiveResources,
    commitPendingTranscripts,
    connectionState,
    disconnectLive,
    playPcm24kChunk,
    startLipSyncLoop,
    stopOutputPlayback,
    triggerGesture,
  ]);

  const toggleMicMute = useCallback(() => {
    if (connectionState !== "connected") {
      connectLive();
      return;
    }
    setMicActive((prev) => {
      const next = !prev;
      if (micStreamRef.current) {
        micStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = next;
        });
      }
      return next;
    });
  }, [connectLive, connectionState]);

  const stopCamera = useCallback(() => {
    if (videoIntervalRef.current) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevMotionFrameRef.current = null;
    prevFaceFrameRef.current = null;
    consecutiveWaveFramesRef.current = 0;
    greetedCameraRef.current = false;
    faceLookTargetRef.current = { x: 0, y: 0, active: false };
    setCameraActive(false);
  }, []);

  const captureCameraFrameBase64 = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;

    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement("canvas");
    }
    const canvas = offscreenCanvasRef.current;
    const maxW = 512;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.split(",")[1] || null;
  }, []);

  // Lightweight 32x24 frame-difference detector to notice waving/hand movement in front of camera
  const measureCameraMotion = useCallback((): number => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return 0;

    if (!motionCanvasRef.current) {
      motionCanvasRef.current = document.createElement("canvas");
      motionCanvasRef.current.width = 32;
      motionCanvasRef.current.height = 24;
    }
    const ctx = motionCanvasRef.current.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 0;

    ctx.drawImage(video, 0, 0, 32, 24);
    const curr = ctx.getImageData(0, 0, 32, 24).data;
    const prev = prevMotionFrameRef.current;
    let diffRatio = 0;

    if (prev && prev.length === curr.length) {
      let movedPixels = 0;
      const total = 32 * 24;
      for (let i = 0; i < curr.length; i += 4) {
        const lumaCurr = curr[i] * 0.3 + curr[i + 1] * 0.59 + curr[i + 2] * 0.11;
        const lumaPrev = prev[i] * 0.3 + prev[i + 1] * 0.59 + prev[i + 2] * 0.11;
        if (Math.abs(lumaCurr - lumaPrev) > 22) {
          movedPixels += 1;
        }
      }
      diffRatio = movedPixels / total;
    }

    prevMotionFrameRef.current = new Uint8ClampedArray(curr);
    return diffRatio;
  }, []);

  const triggerPassiveVisionReaction = useCallback(
    async (base64: string, reason: "camera_opened" | "motion_detected") => {
      if (visionInFlightRef.current) return;
      visionInFlightRef.current = true;
      try {
        const res = await fetch("/api/vision-react", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: base64,
            reason,
            userName: settingsRef.current.userName,
            memoryEnabled: settingsRef.current.memoryEnabled,
            memoryNotes: memoryNotesRef.current,
            recentHistory: messagesRef.current.slice(-8).map((m) => ({
              role: m.role,
              text: m.text,
            })),
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          shouldReact?: boolean;
          reply?: string;
          emotion?: AvatarEmotion;
          gesture?: AvatarGesture;
        };
        if (data.shouldReact && data.reply) {
          const nextEmotion = data.emotion || "happy";
          const nextGesture = data.gesture || "wave";
          triggerGesture(nextGesture, nextEmotion, nextGesture === "hide_face" ? 4200 : 3400);
          setLiveSubtitle(data.reply);
          onAddMessage({
            id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: "marin",
            text: data.reply,
            timestamp: Date.now(),
            emotion: nextEmotion,
          });
        }
      } catch {
        // non-fatal vision poll
      } finally {
        visionInFlightRef.current = false;
      }
    },
    [onAddMessage, triggerGesture]
  );

  const startCamera = useCallback(
    async (mode: "user" | "environment" = facingMode) => {
      setErrorMessage(null);
      try {
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (!isMountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        prevMotionFrameRef.current = null;
        prevFaceFrameRef.current = null;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Camera permission denied or unavailable."
        );
        stopCamera();
      }
    },
    [facingMode, stopCamera]
  );

  const toggleCamera = useCallback(() => {
    if (cameraActive) {
      stopCamera();
    } else {
      startCamera(facingMode);
    }
  }, [cameraActive, facingMode, startCamera, stopCamera]);

  const flipCamera = useCallback(() => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  }, [cameraActive, facingMode, startCamera]);

  // Attach stream whenever videoRef mounts while cameraActive is true
  useEffect(() => {
    if (cameraActive && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Real-time 15 FPS face-position tracking so Marin's eyes and head follow the user on camera
  useEffect(() => {
    if (!cameraActive) {
      faceLookTargetRef.current = { x: 0, y: 0, active: false };
      return;
    }

    type NativeFaceDetector = {
      detect: (source: HTMLVideoElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
    };
    const FaceDetectorCtor = (
      window as unknown as {
        FaceDetector?: new (opts: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
      }
    ).FaceDetector;
    const detector = FaceDetectorCtor
      ? new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 1 })
      : null;

    if (!faceTrackCanvasRef.current) {
      faceTrackCanvasRef.current = document.createElement("canvas");
      faceTrackCanvasRef.current.width = 48;
      faceTrackCanvasRef.current.height = 36;
    }
    const ctx = faceTrackCanvasRef.current.getContext("2d", { willReadFrequently: true });

    let cancelled = false;
    let rafId = 0;
    let lastTick = 0;
    let detecting = false;

    const updateSmoothedLook = (rawU: number, rawV: number) => {
      const isMirrored = facingModeRef.current === "user";
      const screenU = isMirrored ? 1 - rawU : rawU;
      const targetX = Math.max(-0.95, Math.min(0.95, (screenU - 0.5) * 2.1));
      const targetY = Math.max(-0.9, Math.min(0.9, (0.44 - rawV) * 2.1));

      const prev = faceLookTargetRef.current;
      const nx = prev.active ? prev.x * 0.72 + targetX * 0.28 : targetX;
      const ny = prev.active ? prev.y * 0.72 + targetY * 0.28 : targetY;
      faceLookTargetRef.current = { x: nx, y: ny, active: true };
    };

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(tick);
      if (now - lastTick < 66 || detecting) return;
      lastTick = now;

      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      if (detector) {
        detecting = true;
        detector
          .detect(video)
          .then((faces) => {
            if (cancelled) return;
            if (faces.length > 0) {
              const b = faces[0].boundingBox;
              const u = (b.x + b.width * 0.5) / video.videoWidth;
              const v = (b.y + b.height * 0.45) / video.videoHeight;
              updateSmoothedLook(u, v);
            }
          })
          .catch(() => {
            // ignore occasional frame detection error
          })
          .finally(() => {
            detecting = false;
          });
        return;
      }

      if (!ctx) return;
      const W = 48;
      const H = 36;
      ctx.drawImage(video, 0, 0, W, H);
      const curr = ctx.getImageData(0, 0, W, H).data;
      const prev = prevFaceFrameRef.current;

      let sumW = 0;
      let sumX = 0;
      let sumY = 0;

      for (let y = 0; y < H - 4; y++) {
        const yBias = 1.35 - (y / H) * 0.65;
        for (let x = 0; x < W; x++) {
          const idx = (y * W + x) * 4;
          const r = curr[idx];
          const g = curr[idx + 1];
          const b = curr[idx + 2];

          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          const isSkin =
            luma > 42 &&
            cb >= 76 &&
            cb <= 130 &&
            cr >= 132 &&
            cr <= 178 &&
            r > b;

          let motionBoost = 0;
          if (prev) {
            const diff =
              Math.abs(r - prev[idx]) +
              Math.abs(g - prev[idx + 1]) +
              Math.abs(b - prev[idx + 2]);
            if (diff > 42) motionBoost = 0.9;
          }

          if (isSkin || motionBoost > 0) {
            const w = ((isSkin ? 1.5 : 0) + motionBoost) * yBias;
            sumW += w;
            sumX += x * w;
            sumY += y * w;
          }
        }
      }
      prevFaceFrameRef.current = new Uint8ClampedArray(curr);

      if (sumW > 18) {
        updateSmoothedLook(sumX / (sumW * W), sumY / (sumW * H));
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      faceLookTargetRef.current = { x: 0, y: 0, active: false };
    };
  }, [cameraActive]);

  // Real-time Camera Vision Loop:
  // 1) Greets once shortly after camera turns on
  // 2) Streams 1 FPS frames when Live WS is active AND watches for clear hand-waves
  // 3) Runs motion-triggered /api/vision-react even if voice call isn't started yet
  useEffect(() => {
    if (videoIntervalRef.current) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }

    if (!cameraActive || !settings.cameraAutoStream) {
      return;
    }

    consecutiveWaveFramesRef.current = 0;

    let initialTimer: number | null = null;
    if (!greetedCameraRef.current) {
      greetedCameraRef.current = true;
      initialTimer = window.setTimeout(() => {
        const base64 = captureCameraFrameBase64();
        measureCameraMotion();
        if (!base64) return;
        lastVisionTriggerRef.current = Date.now();

        const ws = wsRef.current;
        if (
          ws &&
          ws.readyState === WebSocket.OPEN &&
          connectionStateRef.current === "connected"
        ) {
          ws.send(JSON.stringify({ type: "video", data: base64 }));
          ws.send(
            JSON.stringify({
              type: "text",
              text: "[Camera just turned on. Greet briefly in 1 short sentence if you see the user; wave if they wave.]",
            })
          );
        } else {
          triggerPassiveVisionReaction(base64, "camera_opened");
        }
      }, 550);
    }

    videoIntervalRef.current = window.setInterval(() => {
      const base64 = captureCameraFrameBase64();
      if (!base64) return;
      const motion = measureCameraMotion();
      const now = Date.now();

      if (motion > 0.24) {
        consecutiveWaveFramesRef.current += 1;
      } else {
        consecutiveWaveFramesRef.current = 0;
      }

      const ws = wsRef.current;
      if (
        ws &&
        ws.readyState === WebSocket.OPEN &&
        connectionStateRef.current === "connected"
      ) {
        // Keep streaming silent 1 FPS frames for visual context without prompting speech
        ws.send(JSON.stringify({ type: "video", data: base64 }));

        if (
          consecutiveWaveFramesRef.current >= 2 &&
          !isSpeakingRef.current &&
          now - lastVisionTriggerRef.current > 25000
        ) {
          lastVisionTriggerRef.current = now;
          consecutiveWaveFramesRef.current = 0;
          ws.send(
            JSON.stringify({
              type: "text",
              text: "[Noticeable hand gesture on camera. Reply in 1 short sentence ONLY if the user is clearly waving or holding something up to show you; otherwise stay silent.]",
            })
          );
        }
      } else if (
        motion > 0.26 &&
        consecutiveWaveFramesRef.current >= 2 &&
        now - lastVisionTriggerRef.current > 25000
      ) {
        lastVisionTriggerRef.current = now;
        consecutiveWaveFramesRef.current = 0;
        triggerPassiveVisionReaction(base64, "motion_detected");
      }
    }, 1000);

    return () => {
      if (initialTimer) window.clearTimeout(initialTimer);
      consecutiveWaveFramesRef.current = 0;
      if (videoIntervalRef.current) {
        window.clearInterval(videoIntervalRef.current);
        videoIntervalRef.current = null;
      }
    };
  }, [
    cameraActive,
    captureCameraFrameBase64,
    measureCameraMotion,
    settings.cameraAutoStream,
    triggerPassiveVisionReaction,
  ]);

  // Sync memory/settings updates mid-session if Live WS is open
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && connectionState === "connected") {
      ws.send(
        JSON.stringify({
          type: "contextUpdate",
          userName: settings.userName,
          memoryEnabled: settings.memoryEnabled,
          memoryNotes,
          recentHistory: messages.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        })
      );
    }
  }, [settings.memoryEnabled, settings.userName, memoryNotes]);

  const sendTextMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const snapshot = cameraActive ? captureCameraFrameBase64() : null;
      onAddMessage({
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: "user",
        text,
        timestamp: Date.now(),
        hasImage: Boolean(snapshot),
      });

      const userGesture = detectGestureFromText(text, "user");
      if (userGesture === "hide_face") {
        triggerGesture("hide_face", "blushing", 4000);
      } else if (userGesture === "wave") {
        triggerGesture("wave", "happy", 3000);
      }

      // If Live voice session is connected, inject directly into Live API!
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && connectionState === "connected") {
        if (snapshot) {
          ws.send(JSON.stringify({ type: "video", data: snapshot }));
        }
        ws.send(JSON.stringify({ type: "text", text }));
        if (!userGesture) setEmotion("curious");
        return;
      }

      // Otherwise use fast Interactions API text chat
      setIsTypingReply(true);
      if (!userGesture) setEmotion("curious");
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            imageBase64: snapshot || undefined,
            userName: settingsRef.current.userName,
            memoryEnabled: settingsRef.current.memoryEnabled,
            memoryNotes: memoryNotesRef.current,
            recentHistory: messagesRef.current.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
            })),
          }),
        });
        const rawBody = await res.text();
        let data: {
          reply?: string;
          emotion?: AvatarEmotion;
          gesture?: AvatarGesture;
          memoryFact?: string;
          error?: string;
        } = {};
        if (rawBody) {
          try {
            data = JSON.parse(rawBody) as typeof data;
          } catch {
            if (!res.ok) {
              throw new Error("Marin had a temporary connection hiccup. Please try again.");
            }
          }
        }

        if (!res.ok) {
          throw new Error(data.error || "Failed to chat with Marin.");
        }

        const nextEmotion = data.emotion || detectEmotionFromText(data.reply || "");
        const nextGesture =
          data.gesture && data.gesture !== "idle"
            ? data.gesture
            : detectGestureFromText(data.reply || "", "marin") ||
              (nextEmotion === "blushing" ? "hide_face" : "idle");

        triggerGesture(
          nextGesture,
          nextEmotion,
          nextGesture === "hide_face" ? 4200 : 3400
        );
        setLiveSubtitle(data.reply || "");

        onAddMessage({
          id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: "marin",
          text: data.reply || "Ehehe~!",
          timestamp: Date.now(),
          emotion: nextEmotion,
        });

        if (settingsRef.current.memoryEnabled && data.memoryFact?.trim()) {
          onAddMemoryFacts([data.memoryFact.trim()]);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Failed to reach Marin.");
      } finally {
        setIsTypingReply(false);
      }
    },
    [
      cameraActive,
      captureCameraFrameBase64,
      connectionState,
      onAddMemoryFacts,
      onAddMessage,
      triggerGesture,
    ]
  );

  // Auto-clear stale subtitle 5.5s after speaking/typing stops
  useEffect(() => {
    if (!liveSubtitle || isSpeaking || isTypingReply) return;
    const timer = window.setTimeout(() => {
      setLiveSubtitle("");
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [liveSubtitle, isSpeaking, isTypingReply]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (gestureTimeoutRef.current) {
        window.clearTimeout(gestureTimeoutRef.current);
      }
      disconnectLive();
      stopCamera();
    };
  }, [disconnectLive, stopCamera]);

  return {
    connectionState,
    micActive,
    cameraActive,
    facingMode,
    isSpeaking,
    isTypingReply,
    emotion,
    setEmotion,
    gesture,
    triggerGesture,
    liveSubtitle,
    errorMessage,
    setErrorMessage,
    mouthOpenRef,
    vowelWeightsRef,
    faceLookTargetRef,
    videoRef,
    connectLive,
    disconnectLive,
    toggleMicMute,
    toggleCamera,
    flipCamera,
    sendTextMessage,
  };
}
