import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type {
  AvatarEmotion,
  ChatMessage,
  CompanionSettings,
  MemoryNote,
  SceneTheme,
} from "./types";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

void testConnection();

const VALID_THEMES: SceneTheme[] = ["bedroom", "park", "sunset"];
const VALID_EMOTIONS: AvatarEmotion[] = [
  "happy",
  "laughing",
  "blushing",
  "curious",
  "surprised",
  "sad",
  "loving",
  "neutral",
];

function sanitizeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName = (user.displayName || "Kita Friend").slice(0, 120);
  const email = (user.email || "").slice(0, 254);
  const photoURL = (user.photoURL || "").slice(0, 512);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudBackup(uid: string): Promise<{
  settings: CompanionSettings | null;
  memories: MemoryNote[];
  messages: ChatMessage[];
  backupExists: boolean;
}> {
  const backupPath = `users/${uid}/backups/main`;
  let settings: CompanionSettings | null = null;
  let backupExists = false;

  try {
    const snap = await getDoc(doc(db, "users", uid, "backups", "main"));
    if (snap.exists()) {
      backupExists = true;
      const d = snap.data();
      const theme = VALID_THEMES.includes(d.sceneTheme as SceneTheme)
        ? (d.sceneTheme as SceneTheme)
        : "bedroom";
      const gi =
        typeof d.gestureIntensity === "number"
          ? Math.max(0.3, Math.min(1.4, d.gestureIntensity))
          : 1.0;

      settings = {
        userName: typeof d.userName === "string" ? d.userName.slice(0, 80) : "",
        voiceName:
          typeof d.voiceName === "string" && d.voiceName
            ? d.voiceName.slice(0, 64)
            : "achernar",
        memoryEnabled:
          typeof d.memoryEnabled === "boolean" ? d.memoryEnabled : true,
        showSubtitles:
          typeof d.showSubtitles === "boolean" ? d.showSubtitles : true,
        cameraAutoStream:
          typeof d.cameraAutoStream === "boolean" ? d.cameraAutoStream : true,
        sceneTheme: theme,
        gestureIntensity: gi,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, backupPath);
  }

  const memoriesPath = `users/${uid}/memories`;
  const memories: MemoryNote[] = [];
  try {
    const mq = query(
      collection(db, "users", uid, "memories"),
      where("ownerId", "==", uid),
      limit(30)
    );
    const mSnap = await getDocs(mq);
    mSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as Timestamp | undefined;
      const iso =
        ts && typeof ts.toDate === "function"
          ? ts.toDate().toISOString()
          : new Date().toISOString();
      if (typeof d.fact === "string" && d.fact.trim()) {
        memories.push({
          id: docSnap.id,
          fact: d.fact.slice(0, 200),
          createdAt: iso,
        });
      }
    });
    memories.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, memoriesPath);
  }

  const messagesPath = `users/${uid}/messages`;
  const messages: ChatMessage[] = [];
  try {
    const cq = query(
      collection(db, "users", uid, "messages"),
      where("ownerId", "==", uid),
      limit(60)
    );
    const cSnap = await getDocs(cq);
    cSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        (d.role === "user" || d.role === "marin") &&
        typeof d.text === "string" &&
        d.text.trim()
      ) {
        const emotion = VALID_EMOTIONS.includes(d.emotion as AvatarEmotion)
          ? (d.emotion as AvatarEmotion)
          : "neutral";
        messages.push({
          id: docSnap.id,
          role: d.role,
          text: d.text.slice(0, 2000),
          emotion,
          hasImage: Boolean(d.hasImage),
          timestamp:
            typeof d.timestampMs === "number" ? d.timestampMs : Date.now(),
        });
      }
    });
    messages.sort((a, b) => a.timestamp - b.timestamp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, messagesPath);
  }

  return { settings, memories, messages, backupExists };
}

export async function saveSettingsBackup(
  uid: string,
  settings: CompanionSettings,
  knownExists?: boolean
): Promise<boolean> {
  const path = `users/${uid}/backups/main`;
  const ref = doc(db, "users", uid, "backups", "main");
  const payload = {
    userName: (settings.userName || "").slice(0, 80),
    voiceName: (settings.voiceName || "achernar").slice(0, 64),
    memoryEnabled: Boolean(settings.memoryEnabled),
    showSubtitles: Boolean(settings.showSubtitles),
    cameraAutoStream: Boolean(settings.cameraAutoStream),
    sceneTheme: VALID_THEMES.includes(settings.sceneTheme)
      ? settings.sceneTheme
      : "bedroom",
    gestureIntensity: Math.max(
      0.3,
      Math.min(1.4, Number(settings.gestureIntensity) || 1.0)
    ),
    updatedAt: serverTimestamp(),
  };

  try {
    let exists = knownExists;
    if (exists === undefined) {
      const snap = await getDoc(ref);
      exists = snap.exists();
    }
    if (!exists) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMemoryFactBackup(
  uid: string,
  fact: string,
  preferredId?: string
): Promise<MemoryNote | null> {
  const cleanFact = fact.trim().slice(0, 200);
  if (!cleanFact) return null;

  const docId = sanitizeDocId(
    preferredId || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    "mem"
  );
  const path = `users/${uid}/memories/${docId}`;
  try {
    await setDoc(doc(db, "users", uid, "memories", docId), {
      ownerId: uid,
      fact: cleanFact,
      createdAt: serverTimestamp(),
    });
    return {
      id: docId,
      fact: cleanFact,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMemoryFactBackup(
  uid: string,
  memoryId: string
): Promise<void> {
  const docId = sanitizeDocId(memoryId, "mem");
  const path = `users/${uid}/memories/${docId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "memories", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllMemoriesBackup(uid: string): Promise<void> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(
      collection(db, "users", uid, "memories"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveChatMessageBackup(
  uid: string,
  msg: ChatMessage
): Promise<void> {
  const cleanText = msg.text.trim().slice(0, 2000);
  if (!cleanText) return;

  const docId = sanitizeDocId(msg.id, "msg");
  const path = `users/${uid}/messages/${docId}`;
  const emotion =
    msg.emotion && VALID_EMOTIONS.includes(msg.emotion)
      ? msg.emotion
      : "neutral";
  try {
    await setDoc(doc(db, "users", uid, "messages", docId), {
      ownerId: uid,
      role: msg.role === "user" ? "user" : "marin",
      text: cleanText,
      emotion,
      hasImage: Boolean(msg.hasImage),
      timestampMs: Number.isFinite(msg.timestamp) ? Math.max(0, msg.timestamp) : Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatHistoryBackup(uid: string): Promise<void> {
  const path = `users/${uid}/messages`;
  try {
    const q = query(
      collection(db, "users", uid, "messages"),
      where("ownerId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
