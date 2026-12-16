import React, { useState } from "react";
import { signInWithPopup } from "firebase/auth";
import { Cloud, Heart, Lock, Sparkles } from "lucide-react";
import { auth, googleProvider } from "../firebase";
import cuteLogoImg from "../assets/images/kita_cute_logo_1797429980785.jpg";

const MARIN_PORTRAIT =
  "assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg";

export const GoogleLoginGate: React.FC = () => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (code === "auth/popup-closed-by-user") {
        setAuthError("Sign-in window was closed. Please try again to continue.");
      } else if (code === "auth/popup-blocked") {
        setAuthError(
          "Your browser blocked the Google sign-in popup. Please allow popups for this site and try again."
        );
      } else if (code === "auth/unauthorized-domain") {
        setAuthError(
          "This domain is not authorized in Firebase Authentication yet. Open Kita from the AI Studio app URL or add this domain to Firebase Authorized Domains."
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : "Unable to sign in with Google right now."
        );
      }
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8F6] text-[#2D1F27] flex flex-col justify-between selection:bg-rose-200 selection:text-[#2D1F27]">
      <header className="px-6 py-5 max-w-6xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={cuteLogoImg}
            alt="Kita cute sakura logo"
            className="w-10 h-10 rounded-2xl object-cover border border-rose-200 shadow-xs"
          />
          <span className="font-display text-xl font-extrabold tracking-tight text-[#2D1F27]">
            Kita
          </span>
        </div>
        <span className="text-xs font-medium text-[#8C6D7B]">
          Cloud Backup Enabled
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-8">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 rounded-[2rem] bg-white border border-rose-200/80 shadow-xl shadow-rose-900/5 overflow-hidden">
          <div className="lg:col-span-6 bg-[#FFEAE6] p-8 sm:p-10 flex flex-col items-center justify-center text-center">
            <div className="relative">
              <img
                src={MARIN_PORTRAIT}
                alt="Marin Kitagawa"
                referrerPolicy="no-referrer"
                className="w-40 h-40 sm:w-48 sm:h-48 rounded-[2rem] object-cover border-4 border-white shadow-lg"
              />
              <img
                src={cuteLogoImg}
                alt="Kita Sakura Emblem"
                className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-md absolute -bottom-3 -right-3"
              />
            </div>

            <h2 className="mt-7 font-display text-2xl font-extrabold text-[#2D1F27] tracking-tight">
              Marin Kitagawa is waiting~
            </h2>
            <p className="mt-2.5 text-sm text-[#6B535E] leading-relaxed max-w-xs">
              “Sign in with your Gmail so I never forget our favorite chats,
              memories, or cozy room settings!”
            </p>
          </div>

          <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
            <div className="flex items-center gap-3">
              <img
                src={cuteLogoImg}
                alt="Kita App Logo"
                className="w-11 h-11 rounded-2xl object-cover border border-rose-200"
              />
              <div>
                <p className="text-xs font-semibold text-[#E11D48]">
                  Welcome to Kita
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2D1F27]">
                  Sign in with Gmail
                </h1>
              </div>
            </div>

            <p className="mt-4 text-sm text-[#6B535E] leading-relaxed">
              Sign in with your Google account before entering the website to
              automatically back up and restore your data across Windows,
              Android, and browser sessions.
            </p>

            <div className="mt-6 space-y-3 text-xs sm:text-sm text-[#6B535E]">
              <div className="flex items-center gap-3">
                <Cloud className="w-4 h-4 text-[#E11D48] shrink-0" />
                <span>Automatic cloud backup for chats &amp; Marin memories</span>
              </div>
              <div className="flex items-center gap-3">
                <Sparkles className="w-4 h-4 text-[#E11D48] shrink-0" />
                <span>Synced voice, room theme &amp; expression settings</span>
              </div>
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#E11D48] shrink-0" />
                <span>Private to your Google account</span>
              </div>
            </div>

            {authError && (
              <p className="mt-5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 leading-relaxed">
                {authError}
              </p>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleLogin}
              className="mt-7 min-h-[50px] w-full px-6 py-3 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-65 text-white text-sm font-semibold shadow-md shadow-rose-500/15 transition-colors flex items-center justify-center gap-3"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="w-5 h-5 shrink-0 bg-white rounded-full p-0.5"
              >
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.4 3.6 1.5 7.4l3.7 2.8C6 7.2 8.8 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.5 6.4C.5 8.1 0 10 0 12s.5 3.9 1.5 5.6l3.7-2.8z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-6-2.2-7-5.2l-3.7 2.8C3.4 20.4 7.4 23 12 23z"
                />
              </svg>
              <span>
                {signingIn ? "Connecting Google..." : "Continue with Google (Gmail)"}
              </span>
            </button>
          </div>
        </div>
      </main>

      <footer className="px-6 py-5 text-center text-xs text-[#8C6D7B] flex items-center justify-center gap-1.5">
        <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
        <span>Kita · Marin Kitagawa 3D Companion</span>
      </footer>
    </div>
  );
};
