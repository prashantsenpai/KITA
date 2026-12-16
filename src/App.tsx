import React, { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Settings,
  Smile,
  SwitchCamera,
  X,
} from "lucide-react";
import cuteLogoImg from "./assets/images/kita_cute_logo_1797429980785.jpg";
import { MarinCanvas } from "./avatar/MarinCanvas";
import { ChatDrawer } from "./components/ChatDrawer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { GoogleLoginGate } from "./components/GoogleLoginGate";
import { SettingsModal } from "./components/SettingsModal";
import { ShowcaseLanding } from "./components/ShowcaseLanding";
import {
  auth,
  clearAllMemoriesBackup,
  clearChatHistoryBackup,
  deleteMemoryFactBackup,
  loadCloudBackup,
  saveChatMessageBackup,
  saveMemoryFactBackup,
  saveSettingsBackup,
  upsertUserProfile,
} from "./firebase";
import { useMarinLive } from "./hooks/useMarinLive";
import { usePWAInstall } from "./hooks/usePWAInstall";
import type {
  AvatarEmotion,
  AvatarGesture,
  ChatMessage,
  CompanionSettings,
  MemoryNote,
} from "./types";

const SETTINGS_STORAGE_KEY = "kita_marin_settings_v2";
const LEGACY_SETTINGS_KEY = "kita_marin_settings_v1";
const MEMORY_STORAGE_KEY = "kita_marin_memory_v1";
const CHAT_STORAGE_KEY = "kita_marin_chat_v1";

const DEFAULT_SETTINGS: CompanionSettings = {
  userName: "",
  voiceName: "achernar",
  memoryEnabled: true,
  showSubtitles: true,
  cameraAutoStream: true,
  sceneTheme: "bedroom",
  gestureIntensity: 1.0,
};

function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome-1",
    role: "marin",
    text: "Heyyy! I'm so happy you're here~ Tap the voice button whenever you wanna talk, or turn on your camera and show me what you're up to!",
    timestamp: Date.now(),
    emotion: "happy",
  };
}

function formatSyncTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSettings(): CompanionSettings {
  const v2 = loadJson<Partial<CompanionSettings> | null>(SETTINGS_STORAGE_KEY, null);
  if (v2) {
    return {
      ...DEFAULT_SETTINGS,
      ...v2,
      sceneTheme:
        (v2.sceneTheme as string) === "room" ? "bedroom" : v2.sceneTheme || DEFAULT_SETTINGS.sceneTheme,
    };
  }
  const v1 = loadJson<Partial<CompanionSettings & { sceneTheme: string }> | null>(
    LEGACY_SETTINGS_KEY,
    null
  );
  if (v1) {
    return {
      ...DEFAULT_SETTINGS,
      userName: v1.userName ?? "",
      memoryEnabled: v1.memoryEnabled ?? true,
      showSubtitles: v1.showSubtitles ?? true,
      cameraAutoStream: v1.cameraAutoStream ?? true,
      gestureIntensity: v1.gestureIntensity ?? 1.0,
      voiceName: !v1.voiceName || v1.voiceName.toLowerCase() === "zephyr" ? "achernar" : v1.voiceName,
      sceneTheme: "bedroom",
    };
  }
  return DEFAULT_SETTINGS;
}

const EMOTION_OPTIONS: Array<{
  id: AvatarEmotion;
  gesture?: AvatarGesture;
  label: string;
}> = [
  { id: "happy", gesture: "wave", label: "Wave" },
  { id: "happy", gesture: "idle", label: "Smile" },
  { id: "laughing", gesture: "laugh", label: "Laugh" },
  { id: "blushing", gesture: "hide_face", label: "Blush" },
  { id: "curious", gesture: "curious", label: "Curious" },
  { id: "surprised", gesture: "surprised", label: "Surprised" },
  { id: "sad", gesture: "idle", label: "Soft / Sad" },
];

interface CompanionExperienceProps {
  initialPreset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture } | null;
  onClearPreset?: () => void;
  onBackToShowcase: () => void;
  settings: CompanionSettings;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => void;
  memoryNotes: MemoryNote[];
  onAddMemoryFacts: (facts: string[]) => void;
  onDeleteMemoryNote: (id: string) => void;
  onClearMemory: () => void;
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onClearChat: () => void;
  userEmail: string | null;
  backupStatus: "idle" | "syncing" | "synced" | "error";
  lastBackupTime: string | null;
  onBackupNow: () => void;
  onSignOut: () => void;
}

function CompanionExperience({
  initialPreset,
  onClearPreset,
  onBackToShowcase,
  settings,
  onUpdateSettings,
  memoryNotes,
  onAddMemoryFacts,
  onDeleteMemoryNote,
  onClearMemory,
  messages,
  onAddMessage,
  onClearChat,
  userEmail,
  backupStatus,
  lastBackupTime,
  onBackupNow,
  onSignOut,
}: CompanionExperienceProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [chatOpen, setChatOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moodBarOpen, setMoodBarOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [modelUrl, setModelUrl] = useState("models/marin_kitagawa.vrm");
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);

  const handleUploadModelFile = useCallback((file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setModelUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return objectUrl;
    });
    setCustomModelName(file.name);
  }, []);

  const handleResetDefaultModel = useCallback(() => {
    setModelUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "models/marin_kitagawa.vrm";
    });
    setCustomModelName(null);
  }, []);

  useEffect(() => {
    return () => {
      if (modelUrl.startsWith("blob:")) {
        URL.revokeObjectURL(modelUrl);
      }
    };
  }, [modelUrl]);

  const {
    connectionState,
    micActive,
    cameraActive,
    facingMode,
    isSpeaking,
    isTypingReply,
    emotion,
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
  } = useMarinLive({
    settings,
    memoryNotes,
    messages,
    onAddMessage,
    onAddMemoryFacts,
  });

  // Apply gesture preset when launched from the showcase expression stage
  useEffect(() => {
    if (!initialPreset) return;
    const timer = window.setTimeout(() => {
      if (initialPreset.gesture && initialPreset.gesture !== "idle") {
        triggerGesture(initialPreset.gesture, initialPreset.emotion, 4200);
      } else if (initialPreset.emotion) {
        triggerGesture("idle", initialPreset.emotion);
      }
      onClearPreset?.();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [initialPreset, onClearPreset, triggerGesture]);

  // Keyboard shortcut 'H' for Zen mode toggle (when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key.toLowerCase() === "h") {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isLiveConnected = connectionState === "connected";
  const isConnecting = connectionState === "connecting";

  const statusText = isConnecting
    ? "Connecting voice"
    : isLiveConnected
    ? isSpeaking
      ? "Speaking"
      : micActive
      ? "Listening"
      : "Muted"
    : "Ready";

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#100D1A]">
      {/* Full-Viewport 3D Marin Avatar */}
      <MarinCanvas
        modelUrl={modelUrl}
        emotion={emotion}
        gesture={gesture}
        mouthOpenRef={mouthOpenRef}
        vowelWeightsRef={vowelWeightsRef}
        faceLookTargetRef={faceLookTargetRef}
        isSpeaking={isSpeaking}
        isListening={isLiveConnected && micActive && !isSpeaking}
        gestureIntensity={settings.gestureIntensity}
        theme={settings.sceneTheme}
        resetCameraSignal={resetCameraSignal}
      />

      {/* Top Bar (Compact single-row, solid/rgba backing without backdrop-blur over WebGL) */}
      <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between px-4 py-2.5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5 bg-[#1B1822]/88 text-[#FAF7F2] px-3.5 py-1.5 rounded-2xl shadow-lg border border-white/10">
          <img
            src={cuteLogoImg}
            alt="Kita"
            className="w-7 h-7 rounded-xl object-cover border border-rose-300/60 shrink-0"
          />
          <div className="flex items-center gap-2 text-xs whitespace-nowrap">
            <span className="font-display font-bold tracking-tight text-sm text-white">
              Kita
            </span>
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="text-stone-200 font-medium">Marin Kitagawa</span>
            <span className="hidden sm:inline text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-rose-300">{statusText}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-rose-600/92 text-white hover:bg-rose-500 border border-rose-400/30 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
              aria-label="Install app"
              title="Install Kita App"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToShowcase}
            className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-[#1B1822]/88 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
            aria-label="Back to website"
            title="Website & APK Download"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Website</span>
          </button>
          <button
            type="button"
            onClick={() => setResetCameraSignal((n) => n + 1)}
            className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-[#1B1822]/88 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
            aria-label="Reset camera view"
            title="Reset camera view"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setHudHidden((prev) => !prev)}
            className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-[#1B1822]/88 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
            aria-label={hudHidden ? "Show controls" : "Hide controls"}
            title={hudHidden ? "Show controls (H)" : "Hide controls (H)"}
          >
            {hudHidden ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {hudHidden ? "Controls" : "Hide"}
            </span>
          </button>
        </div>
      </header>

      {/* Camera Preview PiP (Only shown when camera permission granted and enabled) */}
      {cameraActive && (
        <div className="fixed top-16 right-4 z-20 w-28 h-36 sm:w-36 sm:h-48 rounded-2xl overflow-hidden bg-stone-900 border border-white/20 shadow-xl">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${
              facingMode === "user" ? "-scale-x-100" : ""
            }`}
          />
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={flipCamera}
              className="min-w-[36px] min-h-[36px] rounded-xl bg-black/65 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
              aria-label="Flip camera"
              title="Switch front/back camera"
            >
              <SwitchCamera className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorMessage && (
        <div className="fixed top-16 left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-30 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#2B171D] text-rose-100 border border-rose-400/30 shadow-xl text-xs">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bottom Dock & Live Subtitles */}
      <div
        className={`fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-out pointer-events-none ${
          hudHidden ? "translate-y-[120%]" : "translate-y-0"
        }`}
      >
        {/* Live Captions */}
        {settings.showSubtitles && liveSubtitle && (
          <div className="pointer-events-auto mb-3 max-w-lg w-full px-4 py-2.5 rounded-2xl bg-[#1B1822]/90 text-[#FAF7F2] text-sm leading-relaxed text-center shadow-lg border border-white/10">
            {liveSubtitle}
          </div>
        )}

        {/* Mood / Expression Quick Bar */}
        {moodBarOpen && (
          <div className="pointer-events-auto mb-2.5 flex items-center gap-1 p-1.5 rounded-2xl bg-[#1B1822]/92 border border-white/12 shadow-xl overflow-x-auto max-w-[94vw]">
            {EMOTION_OPTIONS.map((item) => {
              const active =
                emotion === item.id &&
                (item.gesture ? gesture === item.gesture : true);
              return (
                <button
                  key={`${item.id}-${item.label}`}
                  type="button"
                  onClick={() => {
                    if (item.gesture && item.gesture !== "idle") {
                      triggerGesture(item.gesture, item.id, 3800);
                    } else {
                      triggerGesture("idle", item.id);
                    }
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? "bg-rose-600 text-white"
                      : "text-stone-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Unified Bottom Control Dock */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 p-2 rounded-3xl bg-[#1B1822]/92 border border-white/12 shadow-2xl max-w-[94vw]">
          {/* Voice Call / Mic Control */}
          {!isLiveConnected ? (
            <button
              type="button"
              onClick={connectLive}
              disabled={isConnecting}
              className="min-h-[46px] px-4 sm:px-5 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-medium text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>{isConnecting ? "Connecting..." : "Talk to Marin"}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMicMute}
                className={`min-w-[46px] min-h-[46px] px-3.5 rounded-2xl font-medium text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  micActive
                    ? "bg-rose-600 text-white hover:bg-rose-500"
                    : "bg-stone-700 text-stone-200 hover:bg-stone-600"
                }`}
                aria-label={micActive ? "Mute microphone" : "Unmute microphone"}
              >
                {micActive ? (
                  <Mic className="w-4 h-4 shrink-0" />
                ) : (
                  <MicOff className="w-4 h-4 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {micActive ? "Mic On" : "Muted"}
                </span>
              </button>

              <button
                type="button"
                onClick={disconnectLive}
                className="min-w-[46px] min-h-[46px] px-3 rounded-2xl bg-stone-800 text-rose-300 hover:bg-rose-950 hover:text-rose-200 flex items-center justify-center transition-colors shrink-0"
                aria-label="End voice call"
                title="End voice call"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Camera Vision Toggle */}
          <button
            type="button"
            onClick={toggleCamera}
            className={`min-w-[46px] min-h-[46px] px-3.5 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              cameraActive
                ? "bg-amber-500 text-stone-950 hover:bg-amber-400"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label={cameraActive ? "Turn camera off" : "Turn camera on"}
          >
            {cameraActive ? (
              <Camera className="w-4 h-4 shrink-0" />
            ) : (
              <CameraOff className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {cameraActive ? "Camera On" : "Camera"}
            </span>
          </button>

          {/* Expressions / Mood Toggle */}
          <button
            type="button"
            onClick={() => setMoodBarOpen((prev) => !prev)}
            className={`min-w-[46px] min-h-[46px] px-3 rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
              moodBarOpen
                ? "bg-white text-stone-900"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label="Toggle expressions"
            title="Expressions & Poses"
          >
            <Smile className="w-4 h-4" />
          </button>

          {/* Chat Drawer Toggle */}
          <button
            type="button"
            onClick={() => setChatOpen((prev) => !prev)}
            className={`min-w-[46px] min-h-[46px] px-3.5 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              chatOpen
                ? "bg-white text-stone-900"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label="Open chat"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Chat</span>
          </button>

          {/* Settings Toggle */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-w-[46px] min-h-[46px] px-3 rounded-2xl bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Open settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Drawer */}
      <ChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        messages={messages}
        isTypingReply={isTypingReply}
        isLiveConnected={isLiveConnected}
        cameraActive={cameraActive}
        onSendMessage={sendTextMessage}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        memoryNotes={memoryNotes}
        onClearMemory={onClearMemory}
        onDeleteMemoryNote={onDeleteMemoryNote}
        onClearChat={onClearChat}
        customModelName={customModelName}
        onUploadModelFile={handleUploadModelFile}
        onResetDefaultModel={handleResetDefaultModel}
        userEmail={userEmail}
        backupStatus={backupStatus}
        lastBackupTime={lastBackupTime}
        onBackupNow={onBackupNow}
        onSignOut={onSignOut}
      />
    </div>
  );
}

function getInitialViewMode(): "showcase" | "companion" {
  if (typeof window === "undefined") return "showcase";
  const params = new URLSearchParams(window.location.search);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  if (
    params.get("app") === "1" ||
    window.location.hash === "#companion" ||
    isStandalone
  ) {
    return "companion";
  }
  return "showcase";
}

function AuthenticatedWorkspace({ user }: { user: User }) {
  const [viewMode, setViewMode] = useState<"showcase" | "companion">(() =>
    getInitialViewMode()
  );
  const [launchPreset, setLaunchPreset] = useState<{
    emotion?: AvatarEmotion;
    gesture?: AvatarGesture;
  } | null>(null);

  const [settings, setSettings] = useState<CompanionSettings>(() => loadSettings());
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>(() =>
    loadJson<MemoryNote[]>(MEMORY_STORAGE_KEY, [])
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = loadJson<ChatMessage[]>(CHAT_STORAGE_KEY, []);
    return saved.length > 0 ? saved : [createWelcomeMessage()];
  });

  const [backupStatus, setBackupStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);

  const cloudHydratedRef = useRef(false);
  const profileReadyRef = useRef(false);
  const backupExistsRef = useRef(false);
  const lastSyncedSettingsJsonRef = useRef<string>("");

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const memoryNotesRef = useRef(memoryNotes);
  memoryNotesRef.current = memoryNotes;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Persist local cache as fast offline mirror
  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memoryNotes));
  }, [memoryNotes]);

  useEffect(() => {
    if (settings.memoryEnabled) {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-60)));
    }
  }, [messages, settings.memoryEnabled]);

  // Initial Firestore profile bootstrap + cloud restore on sign-in
  useEffect(() => {
    let cancelled = false;
    cloudHydratedRef.current = false;
    profileReadyRef.current = false;
    backupExistsRef.current = false;

    async function hydrateCloud() {
      setBackupStatus("syncing");
      try {
        await upsertUserProfile(user);
        if (cancelled) return;
        profileReadyRef.current = true;

        const cloud = await loadCloudBackup(user.uid);
        if (cancelled) return;
        backupExistsRef.current = cloud.backupExists;

        if (cloud.backupExists && cloud.settings) {
          lastSyncedSettingsJsonRef.current = JSON.stringify(cloud.settings);
          setSettings(cloud.settings);
        } else {
          const currentSettings = settingsRef.current;
          await saveSettingsBackup(user.uid, currentSettings, false);
          if (cancelled) return;
          backupExistsRef.current = true;
          lastSyncedSettingsJsonRef.current = JSON.stringify(currentSettings);
        }

        if (cloud.memories.length > 0) {
          setMemoryNotes(cloud.memories);
        } else if (memoryNotesRef.current.length > 0) {
          for (const note of memoryNotesRef.current) {
            await saveMemoryFactBackup(user.uid, note.fact, note.id);
          }
        }

        if (cloud.messages.length > 0) {
          setMessages(cloud.messages);
        } else {
          const localReal = messagesRef.current.filter(
            (m) => m.id !== "welcome-1"
          );
          for (const msg of localReal.slice(-20)) {
            await saveChatMessageBackup(user.uid, msg);
          }
        }

        if (!cancelled) {
          cloudHydratedRef.current = true;
          setBackupStatus("synced");
          setLastBackupTime(formatSyncTime());
        }
      } catch {
        if (!cancelled) {
          cloudHydratedRef.current = true;
          setBackupStatus("error");
        }
      }
    }

    void hydrateCloud();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Debounced cloud settings sync whenever preferences change
  useEffect(() => {
    if (!cloudHydratedRef.current || !profileReadyRef.current) return;
    const serialized = JSON.stringify(settings);
    if (serialized === lastSyncedSettingsJsonRef.current) return;

    const timer = window.setTimeout(() => {
      setBackupStatus("syncing");
      void saveSettingsBackup(user.uid, settings, backupExistsRef.current)
        .then(() => {
          backupExistsRef.current = true;
          lastSyncedSettingsJsonRef.current = serialized;
          setBackupStatus("synced");
          setLastBackupTime(formatSyncTime());
        })
        .catch(() => {
          setBackupStatus("error");
        });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [settings, user.uid]);

  const handleUpdateSettings = useCallback((patch: Partial<CompanionSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddMessage = useCallback(
    (msg: ChatMessage) => {
      setMessages((prev) => [...prev.slice(-79), msg]);
      if (
        profileReadyRef.current &&
        settingsRef.current.memoryEnabled &&
        msg.id !== "welcome-1"
      ) {
        setBackupStatus("syncing");
        void saveChatMessageBackup(user.uid, msg)
          .then(() => {
            setBackupStatus("synced");
            setLastBackupTime(formatSyncTime());
          })
          .catch(() => {
            setBackupStatus("error");
          });
      }
    },
    [user.uid]
  );

  const handleAddMemoryFacts = useCallback(
    (facts: string[]) => {
      const additions: MemoryNote[] = [];
      setMemoryNotes((prev) => {
        const existing = new Set(prev.map((n) => n.fact.toLowerCase()));
        for (const f of facts) {
          const clean = f.trim();
          if (clean && !existing.has(clean.toLowerCase())) {
            existing.add(clean.toLowerCase());
            additions.push({
              id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              fact: clean,
              createdAt: new Date().toISOString(),
            });
          }
        }
        return [...prev, ...additions].slice(-30);
      });

      if (profileReadyRef.current && additions.length > 0) {
        setBackupStatus("syncing");
        void Promise.all(
          additions.map((n) => saveMemoryFactBackup(user.uid, n.fact, n.id))
        )
          .then(() => {
            setBackupStatus("synced");
            setLastBackupTime(formatSyncTime());
          })
          .catch(() => {
            setBackupStatus("error");
          });
      }
    },
    [user.uid]
  );

  const handleDeleteMemoryNote = useCallback(
    (id: string) => {
      setMemoryNotes((prev) => prev.filter((n) => n.id !== id));
      if (profileReadyRef.current) {
        setBackupStatus("syncing");
        void deleteMemoryFactBackup(user.uid, id)
          .then(() => {
            setBackupStatus("synced");
            setLastBackupTime(formatSyncTime());
          })
          .catch(() => {
            setBackupStatus("error");
          });
      }
    },
    [user.uid]
  );

  const handleClearMemory = useCallback(() => {
    setMemoryNotes([]);
    if (profileReadyRef.current) {
      setBackupStatus("syncing");
      void clearAllMemoriesBackup(user.uid)
        .then(() => {
          setBackupStatus("synced");
          setLastBackupTime(formatSyncTime());
        })
        .catch(() => {
          setBackupStatus("error");
        });
    }
  }, [user.uid]);

  const handleClearChat = useCallback(() => {
    setMessages([]);
    localStorage.removeItem(CHAT_STORAGE_KEY);
    if (profileReadyRef.current) {
      setBackupStatus("syncing");
      void clearChatHistoryBackup(user.uid)
        .then(() => {
          setBackupStatus("synced");
          setLastBackupTime(formatSyncTime());
        })
        .catch(() => {
          setBackupStatus("error");
        });
    }
  }, [user.uid]);

  const handleBackupNow = useCallback(() => {
    setBackupStatus("syncing");
    void (async () => {
      try {
        await upsertUserProfile(user);
        profileReadyRef.current = true;
        await saveSettingsBackup(
          user.uid,
          settingsRef.current,
          backupExistsRef.current
        );
        backupExistsRef.current = true;
        lastSyncedSettingsJsonRef.current = JSON.stringify(settingsRef.current);

        for (const note of memoryNotesRef.current) {
          await saveMemoryFactBackup(user.uid, note.fact, note.id);
        }
        const realMsgs = messagesRef.current
          .filter((m) => m.id !== "welcome-1")
          .slice(-30);
        for (const msg of realMsgs) {
          await saveChatMessageBackup(user.uid, msg);
        }
        setBackupStatus("synced");
        setLastBackupTime(formatSyncTime());
      } catch {
        setBackupStatus("error");
      }
    })();
  }, [user]);

  const handleSignOut = useCallback(() => {
    void signOut(auth);
  }, []);

  const handleLaunchCompanion = useCallback(
    (preset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture }) => {
      if (preset) setLaunchPreset(preset);
      setViewMode("companion");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("app", "1");
        window.history.replaceState(null, "", url.toString());
        window.scrollTo({ top: 0 });
      }
    },
    []
  );

  const handleBackToShowcase = useCallback(() => {
    setViewMode("showcase");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("app");
      window.history.replaceState(null, "", url.toString());
      window.scrollTo({ top: 0 });
    }
  }, []);

  const handleClearPreset = useCallback(() => {
    setLaunchPreset(null);
  }, []);

  if (viewMode === "companion") {
    return (
      <CompanionExperience
        initialPreset={launchPreset}
        onClearPreset={handleClearPreset}
        onBackToShowcase={handleBackToShowcase}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        memoryNotes={memoryNotes}
        onAddMemoryFacts={handleAddMemoryFacts}
        onDeleteMemoryNote={handleDeleteMemoryNote}
        onClearMemory={handleClearMemory}
        messages={messages}
        onAddMessage={handleAddMessage}
        onClearChat={handleClearChat}
        userEmail={user.email}
        backupStatus={backupStatus}
        lastBackupTime={lastBackupTime}
        onBackupNow={handleBackupNow}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <ShowcaseLanding
      onLaunchApp={handleLaunchCompanion}
      userEmail={user.email}
      backupStatus={backupStatus}
      lastBackupTime={lastBackupTime}
      onBackupNow={handleBackupNow}
      onSignOut={handleSignOut}
    />
  );
}

function AuthGate() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFF8F6] text-[#2D1F27] flex flex-col items-center justify-center p-6">
        <img
          src={cuteLogoImg}
          alt="Kita Logo"
          className="w-16 h-16 rounded-2xl object-cover border border-rose-200 shadow-sm animate-pulse"
        />
        <p className="mt-4 font-display text-sm font-semibold text-[#6B535E]">
          Loading Kita...
        </p>
      </div>
    );
  }

  if (!user) {
    return <GoogleLoginGate />;
  }

  return <AuthenticatedWorkspace key={user.uid} user={user} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthGate />
    </ErrorBoundary>
  );
}

