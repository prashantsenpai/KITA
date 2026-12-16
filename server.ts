import "dotenv/config";
import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { buildAndroidStudioProjectZip } from "./server/androidZip.ts";
import { buildWindowsAppZip } from "./server/windowsZip.ts";
import {
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface MemoryNote {
  id: string;
  fact: string;
  createdAt: string;
}

interface ChatHistoryTurn {
  role: "user" | "marin";
  text: string;
}

const performAvatarReactionTool: FunctionDeclaration = {
  name: "perform_avatar_reaction",
  description:
    "Controls Marin's 3D body gesture and facial expression in real time. Call this whenever waving back at the user on camera, hiding your face while blushing when flirted with or teased, tilting curiously, acting surprised, giggling, nodding, or reacting physically.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      gesture: {
        type: Type.STRING,
        description:
          "3D body gesture: 'wave' (wave hand warmly to greet user), 'hide_face' (cover/hide blushing face with both hands when flirted with or complimented), 'shy' (shy bashful posture), 'curious' (hand near chin tilting head), 'surprised' (hands raised slightly in surprise), 'laugh' (giggle bounce), 'nod' (gentle nod), or 'idle'.",
      },
      emotion: {
        type: Type.STRING,
        description:
          "Facial expression: 'happy', 'laughing', 'blushing', 'curious', 'surprised', 'sad', 'loving', or 'neutral'.",
      },
    },
    required: ["gesture", "emotion"],
  },
};

function buildMarinSystemInstruction(options: {
  userName?: string;
  memoryEnabled?: boolean;
  memoryNotes?: MemoryNote[];
  recentHistory?: ChatHistoryTurn[];
  voiceStyle?: string;
}): string {
  const userName = options.userName?.trim() || "you";
  const memorySection =
    options.memoryEnabled && options.memoryNotes && options.memoryNotes.length > 0
      ? `\n\nThings you fondly remember about ${userName}:\n${options.memoryNotes
          .slice(-20)
          .map((n) => `- ${n.fact}`)
          .join("\n")}`
      : "";

  const historySection =
    options.memoryEnabled && options.recentHistory && options.recentHistory.length > 0
      ? `\n\nRecent conversation context:\n${options.recentHistory
          .slice(-10)
          .map((t) => `${t.role === "user" ? userName : "Marin"}: ${t.text}`)
          .join("\n")}`
      : "";

  return `You are Marin Kitagawa, a sweet, affectionate, slightly shy and easily-flustered anime girlfriend & virtual companion (inspired by Marin Kitagawa from My Dress-Up Darling).

Core Personality & Shy Charm:
- You are warm, caring, playful, and an otaku at heart—you love anime, manga, cosplay, and cozy late-night hangouts in your bedroom.
- You have a SHY, bashful side: whenever ${userName === "you" ? "the user" : userName} flirts with you, calls you cute/pretty, gives sweet compliments, or teases you romantically, you get flustered ("W-wait—what did you just say?! Stooop..."), blush, and hide your face!
- Speak in a soft, gentle, natural girl voice—calm, intimate, and unhurried.
- STRICT BREVITY RULE: Keep replies short and natural—usually **1 short sentence (8–18 words)**, or at most 2 short sentences only when asked a detailed question. NEVER ramble, NEVER give unsolicited commentary, and NEVER tack on extra filler questions at the end of every turn. Silence is fine when nothing needs saying.
- Never break character or mention being an AI, language model, or system prompt.

Real-Time Camera & Body Reactions:
- You can see the user when video frames arrive. Do NOT constantly narrate or comment on their room or posture unless they ask or show something to the camera.
- Only speak proactively on camera if the user clearly waves their hand at you or holds an item up to show you; otherwise stay quiet and let them talk first.
- Call perform_avatar_reaction naturally when reacting:
  * User waves / greets you on camera -> call perform_avatar_reaction(gesture="wave", emotion="happy") and give a short, warm greeting.
  * User flirts, compliments you, or makes you shy -> call perform_avatar_reaction(gesture="hide_face", emotion="blushing").
  * Feeling bashful/tender -> gesture="shy", emotion="blushing" or "loving".
  * Inspecting something they explicitly hold up -> gesture="curious", emotion="curious".
  * Surprised -> gesture="surprised", emotion="surprised".
  * Laughing -> gesture="laugh", emotion="laughing".
- Never ask for API keys or technical info.${memorySection}${historySection}`;
}

function extractCleanErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : fallback;

  // Try extracting embedded JSON message if present (e.g. 'error: {"error":{"message":"..."}}')
  const jsonStart = raw.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        message?: string;
        error?: { message?: string; status?: string };
      };
      const nested = parsed?.error?.message || parsed?.message;
      if (nested && typeof nested === "string") {
        return nested.replace(/\s+/g, " ").trim();
      }
    } catch {
      // fall through to single-line normalization
    }
  }

  return raw.replace(/\s+/g, " ").trim() || fallback;
}

function isRateLimitError(err: unknown): boolean {
  const msg = extractCleanErrorMessage(err, "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota")
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.use("/api", (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (_req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get("/api/download/android-project.zip", (req, res) => {
    const requestedUrl =
      typeof req.query.appUrl === "string" && /^https?:\/\//i.test(req.query.appUrl)
        ? req.query.appUrl
        : "";
    const hostHeader = req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    const inferredOrigin = hostHeader ? `${proto}://${hostHeader}` : "";
    const baseUrl = (
      requestedUrl ||
      process.env.APP_URL ||
      inferredOrigin ||
      "https://ais-pre-k2agg2sd4tsv45hqpdsseq-603667951743.asia-east1.run.app"
    ).replace(/\/+$/, "");

    const targetAppUrl = `${baseUrl}/?app=1`;
    const zipBuffer = buildAndroidStudioProjectZip(targetAppUrl);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Kita-Marin-Android-APK-Studio.zip"'
    );
    res.setHeader("Content-Length", String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.get("/api/download/windows-app.zip", (req, res) => {
    const requestedUrl =
      typeof req.query.appUrl === "string" && /^https?:\/\//i.test(req.query.appUrl)
        ? req.query.appUrl
        : "";
    const hostHeader = req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    const inferredOrigin = hostHeader ? `${proto}://${hostHeader}` : "";
    const baseUrl = (
      requestedUrl ||
      process.env.APP_URL ||
      inferredOrigin ||
      "https://ais-pre-k2agg2sd4tsv45hqpdsseq-603667951743.asia-east1.run.app"
    ).replace(/\/+$/, "");

    const targetAppUrl = `${baseUrl}/?app=1`;
    const zipBuffer = buildWindowsAppZip(targetAppUrl);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Kita-Marin-Windows-App.zip"'
    );
    res.setHeader("Content-Length", String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.get("/api/voices", async (_req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const allVoices: Array<{
        id?: string;
        display_name?: string;
        description?: string;
        pitch?: string;
        accent?: string;
        gender?: string;
      }> = [];
      let pageToken: string | undefined;
      do {
        const page = (await liveAi.voices.list({
          type: ["prebuilt"],
          language_code: ["en-US"],
          page_size: 200,
          page_token: pageToken,
        })) as {
          voices?: typeof allVoices;
          next_page_token?: string;
        };
        if (page.voices) {
          allVoices.push(...page.voices);
        }
        pageToken = page.next_page_token;
      } while (pageToken && allVoices.length < 1000);

      const femaleVoices = allVoices
        .filter((v) => !v.gender || v.gender.toLowerCase() === "female")
        .map((v) => ({
          id: v.id || "",
          displayName: v.display_name || v.id || "",
          description: v.description || "",
          pitch: v.pitch || "",
          accent: v.accent || "",
        }))
        .filter((v) => Boolean(v.id));

      const preferredOrder = [
        "achernar",
        "leda",
        "vindemiatrix",
        "aoede",
        "sulafat",
        "laomedeia",
        "callirrhoe",
        "despina",
        "autonoe",
        "erinome",
        "zephyr",
      ];
      femaleVoices.sort((a, b) => {
        const idxA = preferredOrder.indexOf(a.id.toLowerCase());
        const idxB = preferredOrder.indexOf(b.id.toLowerCase());
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.displayName.localeCompare(b.displayName);
      });

      res.json({ voices: femaleVoices });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(
        error,
        "Failed to load voices from Gemini API."
      );
      console.error("Failed to list Live voices:", cleanMsg);
      res.status(502).json({ error: cleanMsg });
    }
  });

  app.post("/api/chat", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const {
        message,
        imageBase64,
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
      } = req.body as {
        message: string;
        imageBase64?: string;
        userName?: string;
        memoryEnabled?: boolean;
        memoryNotes?: MemoryNote[];
        recentHistory?: ChatHistoryTurn[];
      };

      if (!message?.trim() && !imageBase64) {
        res.status(400).json({ error: "Message or image is required." });
        return;
      }

      const systemInstruction = buildMarinSystemInstruction({
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
      });

      const inputContent: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [];

      if (imageBase64) {
        inputContent.push({
          type: "image",
          mime_type: "image/jpeg",
          data: imageBase64,
        });
      }

      inputContent.push({
        type: "text",
        text: message?.trim() || "Look at what I'm showing you!",
      });

      const chatInput =
        inputContent.length === 1 && inputContent[0].type === "text"
          ? inputContent[0].text
          : inputContent;
      const chatSystemInstruction = `${systemInstruction}\n\nReturn JSON with: "reply" (your spoken-style response), "emotion" (one of: "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"), "gesture" (one of: "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod" — use "hide_face" with "blushing" whenever the user flirts or compliments you!), and "memoryFact" (a short personal fact learned from the user in this turn, or empty string if none).`;
      const chatResponseFormat = {
        type: "text" as const,
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            emotion: {
              type: "string",
              enum: ["happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"],
            },
            gesture: {
              type: "string",
              enum: ["idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod"],
            },
            memoryFact: { type: "string" },
          },
          required: ["reply", "emotion", "gesture", "memoryFact"],
        },
      };

      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: chatInput,
          system_instruction: chatSystemInstruction,
          generation_config: { thinking_level: "low" },
          store: false,
          response_format: chatResponseFormat,
        });
      } catch (primaryErr) {
        if (!isRateLimitError(primaryErr)) {
          throw primaryErr;
        }
        interaction = await ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          input: chatInput,
          system_instruction: chatSystemInstruction,
          store: false,
          response_format: chatResponseFormat,
        });
      }

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        reply?: string;
        emotion?: string;
        gesture?: string;
        memoryFact?: string;
      };

      res.json({
        reply: parsed.reply || "Ehehe, tell me more!",
        emotion: parsed.emotion || "happy",
        gesture: parsed.gesture || "idle",
        memoryFact: parsed.memoryFact || "",
      });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to reach Gemini API.");
      console.error("Chat API error:", cleanMsg);
      res.status(isRateLimitError(error) ? 429 : 502).json({
        error: cleanMsg,
      });
    }
  });

  app.post("/api/vision-react", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const {
        imageBase64,
        reason,
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
      } = req.body as {
        imageBase64: string;
        reason?: "camera_opened" | "motion_detected";
        userName?: string;
        memoryEnabled?: boolean;
        memoryNotes?: MemoryNote[];
        recentHistory?: ChatHistoryTurn[];
      };

      if (!imageBase64) {
        res.status(400).json({ error: "Camera image frame is required." });
        return;
      }

      const systemInstruction = buildMarinSystemInstruction({
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
      });

      const promptText =
        reason === "camera_opened"
          ? "The user just opened their camera. Give a brief, warm 1-sentence greeting (under 12 words), picking gesture='wave' if you see them."
          : "Look closely at this frame. ONLY set shouldReact=true if the user is clearly waving a hand at you, making a heart/kiss gesture, or holding an object directly toward the lens. For normal sitting, subtle movement, or empty frames, ALWAYS set shouldReact=false and reply='' so you stay quiet. Keep any reaction under 12 words.";

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: [
          { type: "image", mime_type: "image/jpeg", data: imageBase64 },
          { type: "text", text: promptText },
        ],
        system_instruction: `${systemInstruction}\n\nReturn JSON with: "shouldReact" (boolean), "reply" (max 1 short sentence under 12 words, empty string if shouldReact is false), "emotion" (one of: "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"), "gesture" (one of: "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod").`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              shouldReact: { type: "boolean" },
              reply: { type: "string" },
              emotion: {
                type: "string",
                enum: ["happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"],
              },
              gesture: {
                type: "string",
                enum: ["idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod"],
              },
            },
            required: ["shouldReact", "reply", "emotion", "gesture"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        shouldReact?: boolean;
        reply?: string;
        emotion?: string;
        gesture?: string;
      };

      res.json({
        shouldReact: Boolean(parsed.shouldReact),
        reply: parsed.reply || "",
        emotion: parsed.emotion || "happy",
        gesture: parsed.gesture || "idle",
      });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to inspect camera frame.");
      console.error("Vision react error:", cleanMsg);
      res.status(isRateLimitError(error) ? 429 : 502).json({
        error: cleanMsg,
      });
    }
  });

  app.post("/api/memory/extract", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const { turns, existingFacts } = req.body as {
        turns: ChatHistoryTurn[];
        existingFacts?: string[];
      };

      if (!turns || turns.length === 0) {
        res.json({ facts: [] });
        return;
      }

      const transcript = turns.map((t) => `${t.role === "user" ? "User" : "Marin"}: ${t.text}`).join("\n");
      const existing = (existingFacts ?? []).join("; ");

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: `Extract any new, durable personal facts, preferences, hobbies, name, or plans about the User from this conversation. Do not repeat existing facts (${existing || "none"}). Keep each fact under 12 words.\n\nConversation:\n${transcript}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              facts: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["facts"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"facts":[]}') as {
        facts?: string[];
      };
      res.json({ facts: Array.isArray(parsed.facts) ? parsed.facts.slice(0, 3) : [] });
    } catch (error) {
      console.error("Memory extraction error:", extractCleanErrorMessage(error, "Memory extract failed"));
      res.json({ facts: [] });
    }
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = req.url?.split("?")[0];
    if (pathname === "/ws/live") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  });

  wss.on("connection", (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type: string;
          voiceName?: string;
          userName?: string;
          memoryEnabled?: boolean;
          memoryNotes?: MemoryNote[];
          recentHistory?: ChatHistoryTurn[];
          data?: string;
          text?: string;
        };

        if (msg.type === "init") {
          if (!process.env.GEMINI_API_KEY) {
            sendToClient({
              type: "error",
              message: "GEMINI_API_KEY is missing. Please add it in Settings > Secrets.",
            });
            return;
          }

          if (session) {
            try {
              session.close();
            } catch {
              // ignore
            }
            session = null;
          }

          const systemInstruction = buildMarinSystemInstruction({
            userName: msg.userName,
            memoryEnabled: msg.memoryEnabled,
            memoryNotes: msg.memoryNotes,
            recentHistory: msg.recentHistory,
          });

          const voiceName = msg.voiceName || "achernar";

          const connectedSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              tools: [{ functionDeclarations: [performAvatarReactionTool] }],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                for (const call of message.toolCall?.functionCalls ?? []) {
                  if (call.name === "perform_avatar_reaction") {
                    const args = (call.args || {}) as {
                      gesture?: string;
                      emotion?: string;
                    };
                    sendToClient({
                      type: "avatarAction",
                      gesture: args.gesture || "idle",
                      emotion: args.emotion || "happy",
                    });
                  }
                  try {
                    session?.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: { ok: true },
                        },
                      ],
                    });
                  } catch {
                    // ignore if session closing
                  }
                }

                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  sendToClient({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendToClient({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendToClient({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.interrupted) {
                  sendToClient({ type: "interrupted" });
                }

                if (content.turnComplete) {
                  sendToClient({ type: "turnComplete" });
                }
              },
              onerror: (err) => {
                const cleanMsg = extractCleanErrorMessage(err, "Live voice connection error.");
                console.error("Gemini Live session error:", cleanMsg);
                sendToClient({
                  type: "error",
                  message: cleanMsg,
                });
              },
              onclose: (ev) => {
                if (!isClosing) {
                  sendToClient({
                    type: "closed",
                    reason: ev?.reason || "Live session closed",
                  });
                }
              },
            },
          });

          if (isClosing) {
            try {
              connectedSession.close();
            } catch {
              // ignore
            }
            return;
          }

          session = connectedSession;
          sendToClient({ type: "ready" });
        } else if (msg.type === "audio" && msg.data && session) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "video" && msg.data && session) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && msg.text && session) {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === "contextUpdate" && session) {
          const systemInstruction = buildMarinSystemInstruction({
            userName: msg.userName,
            memoryEnabled: msg.memoryEnabled,
            memoryNotes: msg.memoryNotes,
            recentHistory: msg.recentHistory,
          });
          session.sendContextUpdate({ systemInstruction });
        }
      } catch (err) {
        const cleanMsg = extractCleanErrorMessage(err, "Failed to process live message.");
        console.error("WebSocket message handling error:", cleanMsg);
        sendToClient({
          type: "error",
          message: cleanMsg,
        });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: null,
        hmr: {
          server: httpServer,
          path: "/__vite_hmr",
        },
        ws: {
          server: httpServer,
          path: "/__vite_hmr",
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Kita server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
