import React, { useEffect, useRef, useState } from "react";
import { Camera, Send, X } from "lucide-react";
import type { ChatMessage } from "../types";

interface ChatDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  isTypingReply: boolean;
  isLiveConnected: boolean;
  cameraActive: boolean;
  onSendMessage: (text: string) => void;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  open,
  onClose,
  messages,
  isTypingReply,
  isLiveConnected,
  cameraActive,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState("");
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, isTypingReply]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft);
    setDraft("");
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex flex-col bg-[#FAF7F2] border-t border-stone-200 shadow-2xl rounded-t-3xl h-[68dvh] md:inset-y-4 md:right-4 md:left-auto md:w-[390px] md:h-auto md:rounded-2xl md:border"
      role="dialog"
      aria-label="Conversation with Marin Kitagawa"
    >
      {/* Mobile drag affordance */}
      <div className="md:hidden w-10 h-1 rounded-full bg-stone-300 mx-auto mt-2.5 mb-1 shrink-0" />

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg"
            alt="Marin Kitagawa"
            className="w-9 h-9 rounded-full object-cover border border-rose-200 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-stone-900 truncate">
              Marin Kitagawa
            </h2>
            <p className="text-xs text-stone-500 truncate">
              {isLiveConnected ? "Voice call active" : "Text & voice ready"}
              {cameraActive ? " · Camera visible" : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
          aria-label="Close chat"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <p className="font-display text-sm font-semibold text-stone-800">
              Say hi to Marin!
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500">
              Start a real-time voice call from the bottom bar or type a message below. You can also turn on your camera so she can see what you are showing her.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMarin = msg.role === "marin";
            const timeLabel = new Date(msg.timestamp).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMarin ? "items-start" : "items-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isMarin
                      ? "bg-white text-stone-800 border border-stone-200/80 shadow-xs"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {msg.hasImage && (
                    <div className="flex items-center gap-1.5 text-[11px] opacity-85 mb-1">
                      <Camera className="w-3 h-3" />
                      <span>Shared camera view</span>
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                </div>
                <div className="mt-1 px-1 flex items-center gap-1.5 text-[11px] text-stone-400 font-mono-tabular">
                  <span>{isMarin ? "Marin" : "You"}</span>
                  {isMarin && msg.emotion && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.emotion}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{timeLabel}</span>
                </div>
              </div>
            );
          })
        )}

        {isTypingReply && (
          <div className="flex items-start">
            <div className="rounded-2xl px-4 py-2.5 text-sm bg-white text-stone-500 border border-stone-200/80">
              Marin is replying...
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-stone-200/80 bg-white rounded-b-2xl flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            isLiveConnected ? "Type while on call..." : "Message Marin..."
          }
          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-stone-100 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isTypingReply}
          className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-rose-600 text-white font-medium text-sm flex items-center justify-center hover:bg-rose-700 disabled:opacity-40 transition-colors shrink-0"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
