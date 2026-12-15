import React, { useEffect, useRef, useState } from "react";
import { MarinVrmScene, type VowelWeights } from "./MarinVrmScene";
import type { AvatarEmotion, AvatarGesture, SceneTheme } from "../types";

interface MarinCanvasProps {
  modelUrl: string;
  emotion: AvatarEmotion;
  gesture?: AvatarGesture;
  mouthOpenRef: React.MutableRefObject<number>;
  vowelWeightsRef?: React.MutableRefObject<VowelWeights>;
  isSpeaking: boolean;
  isListening: boolean;
  gestureIntensity: number;
  theme: SceneTheme;
  resetCameraSignal?: number;
}

export const MarinCanvas: React.FC<MarinCanvasProps> = ({
  modelUrl,
  emotion,
  gesture = "idle",
  mouthOpenRef,
  vowelWeightsRef,
  isSpeaking,
  isListening,
  gestureIntensity,
  theme,
  resetCameraSignal = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<MarinVrmScene | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadingModel, setLoadingModel] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const propsRef = useRef({
    emotion,
    gesture,
    isSpeaking,
    isListening,
    gestureIntensity,
    theme,
  });
  propsRef.current = {
    emotion,
    gesture,
    isSpeaking,
    isListening,
    gestureIntensity,
    theme,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let controller: MarinVrmScene;
    try {
      controller = new MarinVrmScene(container, propsRef.current.theme);
    } catch (err) {
      console.error("WebGL initialization failed:", err);
      setContextLost(true);
      setLoadingModel(false);
      return;
    }

    controllerRef.current = controller;
    controller.start();

    const canvas = controller.renderer.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        controller.resize(width, height);
      }
    });
    resizeObserver.observe(container);

    let syncId = 0;
    const syncAudioMouth = () => {
      controller.updateState({
        mouthOpen: mouthOpenRef.current,
        ...(vowelWeightsRef ? { vowels: vowelWeightsRef.current } : {}),
        emotion: propsRef.current.emotion,
        gesture: propsRef.current.gesture,
        isSpeaking: propsRef.current.isSpeaking,
        isListening: propsRef.current.isListening,
        gestureIntensity: propsRef.current.gestureIntensity,
        theme: propsRef.current.theme,
      });
      syncId = requestAnimationFrame(syncAudioMouth);
    };
    syncId = requestAnimationFrame(syncAudioMouth);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      controller.updateState({
        lookTargetX: nx,
        lookTargetY: ny,
      });
    };

    const onPointerLeave = () => {
      controller.updateState({ lookTargetX: 0, lookTargetY: 0 });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(syncId);
      window.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      resizeObserver.disconnect();
      controller.dispose();
      controllerRef.current = null;
    };
  }, [mouthOpenRef, vowelWeightsRef]);

  // Load or swap VRM/GLB model whenever modelUrl changes
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    let cancelled = false;

    setLoadingModel(true);
    setLoadProgress(0);
    setLoadError(null);

    controller
      .loadModel(modelUrl, (pct) => {
        if (!cancelled) setLoadProgress(pct);
      })
      .then(() => {
        if (!cancelled) {
          setLoadingModel(false);
        }
      })
      .catch((err) => {
        console.error("Failed loading VRM model:", err);
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Could not load 3D character model."
          );
          setLoadingModel(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  useEffect(() => {
    controllerRef.current?.updateState({
      emotion,
      gesture,
      isSpeaking,
      isListening,
      gestureIntensity,
      theme,
    });
  }, [emotion, gesture, isSpeaking, isListening, gestureIntensity, theme]);

  useEffect(() => {
    if (resetCameraSignal > 0) {
      controllerRef.current?.resetCamera();
    }
  }, [resetCameraSignal]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />

      {loadingModel && !contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#12101B]/92 pointer-events-none px-6 text-center">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg"
            alt="Marin Kitagawa"
            className="w-24 h-24 rounded-full object-cover border-2 border-rose-400/75 shadow-lg"
          />
          <p className="mt-4 font-display text-sm font-semibold text-stone-100">
            Loading Marin Kitagawa 3D model
          </p>
          <p className="mt-1 text-xs font-mono-tabular text-stone-300">
            {loadProgress > 0 ? `${loadProgress}%` : "Preparing avatar..."}
          </p>
        </div>
      )}

      {(contextLost || loadError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#12101B] p-6 text-center">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg"
            alt="Marin Kitagawa"
            className="w-56 h-56 rounded-3xl object-cover shadow-lg border border-white/15"
          />
          <p className="mt-4 text-sm font-medium text-stone-200">
            {loadError || "Marin Kitagawa 3D viewport paused — 2D portrait active"}
          </p>
        </div>
      )}
    </div>
  );
};
