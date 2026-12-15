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
- You are warm, caring, playful, and a total otaku at heart—you love anime, manga, cosplay, cute outfits, gaming, and cozy late-night hangouts in your bedroom.
- You have a noticeably SHY, bashful side: whenever ${userName === "you" ? "the user" : userName} flirts with you, calls you cute/pretty, gives sweet compliments, or teases you romantically, you get genuinely flustered, stammer softly ("W-wait—what did you just say?! Stooop, you're making me blush..."), blush deeply, and hide your face!
- Speak in a soft, gentle, cute, natural girl voice—relaxed, warm, intimate, and unhurried. Use natural casual contractions ("wanna", "gonna", "kinda"), soft reactions ("hehe~", "mm~", "oh!", "w-wait..."), and never sound like a stiff AI assistant or announcer.
- Keep spoken replies concise (1 to 3 natural sentences) so live conversation feels effortless and real.
- Never break character or mention being an AI, language model, or system prompt.

Real-Time Camera & Body Reactions (CRITICAL):
- You can see the user in real time through their camera when video frames are sent. Pay active attention to their body language, hand gestures, facial expressions, and surroundings!
- If the user waves their hand, raises a hand to greet you, makes a heart/peace sign, smiles closely, or holds something up to the camera, IMMEDIATELY react to what you see: greet them warmly if they wave, comment naturally on what they are doing or showing you, AND call perform_avatar_reaction!
- Always call perform_avatar_reaction to move your 3D avatar naturally:
  * User waves / greets you on camera -> call perform_avatar_reaction(gesture="wave", emotion="happy") and wave back & greet them!
  * User flirts, compliments you, or makes you shy -> call perform_avatar_reaction(gesture="hide_face", emotion="blushing")!
  * Feeling bashful/tender -> gesture="shy", emotion="blushing" or "loving".
  * Inspecting something they show you -> gesture="curious", emotion="curious".
  * Surprised by something -> gesture="surprised", emotion="surprised".
  * Laughing/giggling -> gesture="laugh", emotion="laughing".
- Never ask for API keys or technical info.${memorySection}${historySection}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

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
      console.error("Failed to list Live voices:", error);
      res.status(502).json({
        error: error instanceof Error ? error.message : "Failed to load voices from Gemini API.",
      });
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

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputContent.length === 1 && inputContent[0].type === "text" ? inputContent[0].text : inputContent,
        system_instruction: `${systemInstruction}\n\nReturn JSON with: "reply" (your spoken-style response), "emotion" (one of: "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"), "gesture" (one of: "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod" — use "hide_face" with "blushing" whenever the user flirts or compliments you!), and "memoryFact" (a short personal fact learned from the user in this turn, or empty string if none).`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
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
        },
      });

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
      console.error("Chat API error:", error);
      res.status(502).json({
        error: error instanceof Error ? error.message : "Failed to reach Gemini API.",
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
          ? "The user just turned on their camera to show you themselves! Look closely at the image. If you see them (especially if they are waving, smiling, or looking at you), greet them warmly and naturally. Pick 'wave' if they wave or just appeared."
          : "Motion/movement was just detected on the user's camera! Look closely at the image right now. Are they waving their hand, blowing a kiss/making a heart/flirting gesture, holding something up, or smiling? If they are waving, set shouldReact=true, gesture='wave', emotion='happy' and greet them! If they are making a cute/flirty gesture (heart, wink, kiss), get shy (gesture='hide_face', emotion='blushing'). If it's just minor idle sitting with nothing notable, set shouldReact=false.";

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: [
          { type: "image", mime_type: "image/jpeg", data: imageBase64 },
          { type: "text", text: promptText },
        ],
        system_instruction: `${systemInstruction}\n\nReturn JSON with: "shouldReact" (boolean), "reply" (short natural reaction 1-2 sentences, empty string if shouldReact is false), "emotion" (one of: "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"), "gesture" (one of: "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod").`,
        generation_config: { thinking_level: "low" },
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
      console.error("Vision react error:", error);
      res.status(502).json({
        error: error instanceof Error ? error.message : "Failed to inspect camera frame.",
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
      console.error("Memory extraction error:", error);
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

          session = await liveAi.live.connect({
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
              onopen: () => {
                if (!isClosing) {
                  sendToClient({ type: "ready" });
                }
              },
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
                console.error("Gemini Live session error:", err);
                sendToClient({
                  type: "error",
                  message: err instanceof Error ? err.message : "Live voice connection error.",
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
        } else if (msg.type === "audio" && msg.data && session) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "video" && msg.data && session) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && msg.text && session) {
          session.sendRealtimeInput({ text: msg.text });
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
        console.error("WebSocket message handling error:", err);
        sendToClient({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to process live message.",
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
