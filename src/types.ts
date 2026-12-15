export type AvatarEmotion =
  | "neutral"
  | "happy"
  | "laughing"
  | "blushing"
  | "curious"
  | "surprised"
  | "sad"
  | "loving";

export type AvatarGesture =
  | "idle"
  | "wave"
  | "hide_face"
  | "shy"
  | "curious"
  | "surprised"
  | "laugh"
  | "nod";

export type SceneTheme = "bedroom" | "park" | "sunset";

export interface VoiceOption {
  id: string;
  displayName: string;
  description: string;
  pitch?: string;
  accent?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "marin";
  text: string;
  timestamp: number;
  emotion?: AvatarEmotion;
  hasImage?: boolean;
}

export interface MemoryNote {
  id: string;
  fact: string;
  createdAt: string;
}

export interface CompanionSettings {
  userName: string;
  voiceName: string;
  memoryEnabled: boolean;
  showSubtitles: boolean;
  cameraAutoStream: boolean;
  sceneTheme: SceneTheme;
  gestureIntensity: number;
}

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "error";
