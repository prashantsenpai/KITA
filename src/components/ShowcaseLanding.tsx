import React, { useMemo, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from "motion/react";
import {
  ArrowRight,
  Camera,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Laptop,
  LogOut,
  MessageCircleHeart,
  Mic,
  MoonStar,
  RefreshCw,
  Smartphone,
  Sparkles,
  Volume2,
} from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import type { AvatarEmotion, AvatarGesture } from "../types";
import heroRoomImg from "../assets/images/cute_marin_hero_room_1797361913814.jpg";
import devicesImg from "../assets/images/cute_devices_pastel_1797361915128.jpg";
import cuteLogoImg from "../assets/images/kita_cute_logo_1797429980785.jpg";

interface ShowcaseLandingProps {
  onLaunchApp: (preset?: {
    emotion?: AvatarEmotion;
    gesture?: AvatarGesture;
  }) => void;
  userEmail?: string | null;
  backupStatus?: "idle" | "syncing" | "synced" | "error";
  lastBackupTime?: string | null;
  onBackupNow?: () => void;
  onSignOut?: () => void;
}

interface CuteMood {
  id: string;
  label: string;
  gesture: AvatarGesture;
  emotion: AvatarEmotion;
  title: string;
  line: string;
  detail: string;
  tiltDeg: number;
  bounceY: number;
  blushAlpha: number;
}

const CUTE_MOODS: CuteMood[] = [
  {
    id: "wave",
    label: "Wave Hello",
    gesture: "wave",
    emotion: "happy",
    title: "She sees you wave and waves right back~",
    line: "“Heyyy! Look at you! Come hang out with me in my room~”",
    detail:
      "Turn on your camera and raise your hand—Marin spots your movement and greets you warmly.",
    tiltDeg: -3,
    bounceY: -6,
    blushAlpha: 0.25,
  },
  {
    id: "hide_face",
    label: "Shy Blush",
    gesture: "hide_face",
    emotion: "blushing",
    title: "Compliment her and watch her hide her face!",
    line: "“W-wait—what did you just say?! Stooop, my face is totally red...”",
    detail:
      "When you flirt or say something sweet, she gets bashful, blushes pink, and covers her cheeks.",
    tiltDeg: 4,
    bounceY: 4,
    blushAlpha: 0.9,
  },
  {
    id: "curious",
    label: "Curious Peek",
    gesture: "curious",
    emotion: "curious",
    title: "Show her something cute on camera",
    line: "“Ooh, wait—what is that?! Bring it a little closer so I can see!”",
    detail:
      "Tilts her head with a hand near her chin while inspecting whatever you hold up.",
    tiltDeg: -5,
    bounceY: -2,
    blushAlpha: 0.2,
  },
  {
    id: "laugh",
    label: "Sweet Giggle",
    gesture: "laugh",
    emotion: "laughing",
    title: "Soft anime voice with happy giggles",
    line: "“Hehe~ you always say the funniest things! Tell me more!”",
    detail:
      "Smooth vowel lip-sync and cheerful bouncy gestures synced to every spoken syllable.",
    tiltDeg: 2,
    bounceY: -8,
    blushAlpha: 0.45,
  },
  {
    id: "surprised",
    label: "Surprised",
    gesture: "surprised",
    emotion: "surprised",
    title: "Big wide-eyed reactions in real time",
    line: "“Ehhh?! Wait, no way—are you serious right now?!”",
    detail:
      "Expressive eye widening and natural shoulder reactions whenever you surprise her.",
    tiltDeg: -2,
    bounceY: -5,
    blushAlpha: 0.2,
  },
];

const HERO_ROOM_IMG = heroRoomImg;
const DEVICES_IMG = devicesImg;
const MARIN_PORTRAIT =
  "assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg";
const HOSTED_BACKEND_URL =
  "https://ais-pre-k2agg2sd4tsv45hqpdsseq-603667951743.asia-east1.run.app";

const EASE_SOFT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({
  onLaunchApp,
  userEmail,
  backupStatus = "idle",
  lastBackupTime,
  onBackupNow,
  onSignOut,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [activeMoodId, setActiveMoodId] = useState<string>("hide_face");
  const [downloadTab, setDownloadTab] = useState<"windows" | "android">(
    "windows"
  );
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const { scrollYProgress } = useScroll();
  const progressWidth = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
  });

  const activeMood = useMemo(
    () => CUTE_MOODS.find((m) => m.id === activeMoodId) || CUTE_MOODS[1],
    [activeMoodId]
  );

  const isStaticPagesHost =
    typeof window !== "undefined" &&
    window.location.hostname.endsWith("github.io");

  const shareableBaseUrl = useMemo(() => {
    if (typeof window !== "undefined") {
      if (isStaticPagesHost) {
        return HOSTED_BACKEND_URL;
      }
      const origin = window.location.origin;
      if (origin.includes("https://ais-dev-")) {
        return origin.replace("https://ais-dev-", "https://ais-pre-");
      }
      return origin;
    }
    return HOSTED_BACKEND_URL;
  }, [isStaticPagesHost]);

  const downloadApiOrigin = isStaticPagesHost ? HOSTED_BACKEND_URL : "";

  const isPrivatePreviewOrigin =
    typeof window !== "undefined" &&
    window.location.origin.includes("https://ais-dev-");

  const windowsZipUrl = useMemo(
    () =>
      `${downloadApiOrigin}/api/download/windows-app.zip?appUrl=${encodeURIComponent(
        shareableBaseUrl
      )}`,
    [downloadApiOrigin, shareableBaseUrl]
  );

  const androidZipUrl = useMemo(
    () =>
      `${downloadApiOrigin}/api/download/android-project.zip?appUrl=${encodeURIComponent(
        shareableBaseUrl
      )}`,
    [downloadApiOrigin, shareableBaseUrl]
  );

  const scrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId: string
  ) => {
    e.preventDefault();
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleZipDownload = async (
    e: React.MouseEvent<HTMLAnchorElement>,
    url: string,
    filename: string,
    key: string
  ) => {
    e.preventDefault();
    setDownloadingKey(key);
    setInstallFeedback(null);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      setInstallFeedback(`Downloaded ${filename}.`);
    } catch {
      window.location.assign(url);
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDirectInstall = async () => {
    if (isInstallable) {
      const ok = await install();
      setInstallFeedback(
        ok
          ? "Kita has been installed to your device!"
          : "Install canceled—you can still use the download button below anytime."
      );
      return;
    }

    if (isIOS) {
      setInstallFeedback(
        "On iPhone or iPad, tap Share in Safari and pick Add to Home Screen."
      );
      return;
    }

    if (downloadTab === "windows") {
      setInstallFeedback(
        "Click Download for Windows (.zip) below and double-click Launch-Kita-Windows.bat, or click the Install icon in Edge/Chrome."
      );
    } else {
      setInstallFeedback(
        "Open your shared app URL in Chrome on Android and tap Install App from the browser menu—or download the Android APK Kit (.zip) below."
      );
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareableBaseUrl);
      setCopiedUrl(true);
      setInstallFeedback(
        isPrivatePreviewOrigin
          ? `Copied shared website link (${shareableBaseUrl}). Make sure you have clicked Share / Deploy in AI Studio so the public link is active!`
          : `Copied website link: ${shareableBaseUrl}`
      );
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setInstallFeedback(`Website link: ${shareableBaseUrl}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8F6] text-[#2D1F27] selection:bg-rose-200 selection:text-[#2D1F27]">
      {/* Sticky Cute Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 bg-[#FFF8F6]/94 border-b border-rose-200/70">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-[#2D1F27] whitespace-nowrap shrink-0"
          >
            <img
              src={cuteLogoImg}
              alt="Kita Logo"
              className="w-8 h-8 rounded-xl object-cover border border-rose-200 shrink-0"
            />
            <span>Kita</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6B535E]"
          >
            <a
              href="#home"
              onClick={(e) => scrollToSection(e, "home")}
              className="hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#moods"
              onClick={(e) => scrollToSection(e, "moods")}
              className="hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0"
            >
              Moods
            </a>
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, "features")}
              className="hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#download"
              onClick={(e) => scrollToSection(e, "download")}
              className="hover:text-[#E11D48] transition-colors whitespace-nowrap shrink-0"
            >
              Download
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onLaunchApp()}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>Open 3D Marin</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scroll Progress Blossom Line */}
        <motion.div
          className="h-[2px] bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300 origin-left"
          style={{ scaleX: prefersReducedMotion ? 1 : progressWidth }}
        />
      </header>

      {/* Hero Section */}
      <section id="home" className="pt-10 sm:pt-16 pb-16 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy & Primary Actions */}
          <div className="lg:col-span-6">
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_SOFT }}
              className="text-xs sm:text-sm font-medium text-[#8C6D7B]"
            >
              Marin Kitagawa · 3D Voice &amp; Camera Companion · Windows &amp; Android
            </motion.p>

            <motion.h1
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06, ease: EASE_SOFT }}
              className="mt-4 font-display font-extrabold tracking-tight text-[#2D1F27] text-balance leading-[1.08]"
              style={{ fontSize: "clamp(2.2rem, 4.6vw, 3.85rem)" }}
            >
              A sweet 3D companion who waves back and blushes with you.
            </motion.h1>

            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.14, ease: EASE_SOFT }}
              className="mt-5 text-base sm:text-lg text-[#6B535E] leading-relaxed max-w-xl"
            >
              Hang out with Marin in her cozy midnight bedroom. She listens to your
              soft voice, sees your hand waves through your camera, and gets cute
              and shy whenever you tease her.
            </motion.p>

            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.22, ease: EASE_SOFT }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <a
                href="#download"
                onClick={(e) => scrollToSection(e, "download")}
                className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold shadow-md shadow-rose-500/15 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download App</span>
              </a>

              <button
                type="button"
                onClick={() => onLaunchApp()}
                className="min-h-[48px] px-5 py-3 rounded-2xl bg-white hover:bg-[#FFF0EC] text-[#2D1F27] border border-rose-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
              >
                <MessageCircleHeart className="w-4 h-4 text-[#E11D48]" />
                <span>Talk Live in Browser</span>
              </button>
            </motion.div>

            {/* Quick Windows & Android Direct Download Strip */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="mt-6 flex flex-wrap items-center gap-5 text-xs font-medium text-[#6B535E]"
            >
              <a
                href={windowsZipUrl}
                download="Kita-Marin-Windows-App.zip"
                onClick={(e) =>
                  handleZipDownload(
                    e,
                    windowsZipUrl,
                    "Kita-Marin-Windows-App.zip",
                    "windows"
                  )
                }
                className="inline-flex items-center gap-1.5 hover:text-[#E11D48] transition-colors whitespace-nowrap"
              >
                <Laptop className="w-4 h-4 text-[#E11D48]" />
                <span>
                  {downloadingKey === "windows"
                    ? "Downloading Windows..."
                    : "Windows Launcher (.zip)"}
                </span>
              </a>
              <span aria-hidden="true" className="text-rose-300">
                ·
              </span>
              <a
                href={androidZipUrl}
                download="Kita-Marin-Android-APK-Studio.zip"
                onClick={(e) =>
                  handleZipDownload(
                    e,
                    androidZipUrl,
                    "Kita-Marin-Android-APK-Studio.zip",
                    "android"
                  )
                }
                className="inline-flex items-center gap-1.5 hover:text-[#E11D48] transition-colors whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4 text-[#E11D48]" />
                <span>
                  {downloadingKey === "android"
                    ? "Downloading Android..."
                    : "Android APK Studio (.zip)"}
                </span>
              </a>
            </motion.div>
          </div>

          {/* Right Cute Animated Artwork Stage */}
          <div className="lg:col-span-6 relative">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: EASE_SOFT }}
              className="relative rounded-[2rem] overflow-hidden border border-rose-200/80 bg-[#FFEAE6] shadow-xl shadow-rose-900/5 aspect-[16/11]"
            >
              <img
                src={HERO_ROOM_IMG}
                alt="Cozy anime bedroom with cherry blossom lights"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#2D1F27]/70 via-transparent to-transparent" />

              {/* Floating Cute Marin Speech Card */}
              <motion.div
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, -7, 0] }
                }
                transition={{
                  duration: 4.2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute inset-x-4 sm:inset-x-6 bottom-4 sm:bottom-6 rounded-2xl bg-white/96 border border-rose-100 p-3.5 sm:p-4 shadow-lg flex items-center gap-3.5"
              >
                <img
                  src={MARIN_PORTRAIT}
                  alt="Marin Kitagawa"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-2xl object-cover shrink-0 border-2 border-rose-200"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold text-[#2D1F27]">
                    Marin Kitagawa
                  </p>
                  <p className="text-xs text-[#6B535E] mt-0.5 leading-snug">
                    “Hehe~ turn on your camera or mic anytime, okay? I missed you!”
                  </p>
                </div>

                {/* Cute Voice Equalizer */}
                <div
                  className="hidden sm:flex items-end gap-1 h-6 shrink-0 pr-1"
                  aria-hidden="true"
                >
                  {[0.5, 0.95, 0.65, 1].map((peak, i) => (
                    <motion.span
                      key={i}
                      className="w-1 h-6 rounded-full bg-rose-400 origin-bottom"
                      animate={
                        prefersReducedMotion
                          ? { scaleY: peak }
                          : { scaleY: [0.3, peak, 0.35, peak * 0.85, 0.3] }
                      }
                      transition={{
                        duration: 1.4 + i * 0.16,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    />
                  ))}
                </div>
              </motion.div>
            </motion.div>

            {/* Floating Cute Heart Accent (Compositor Only) */}
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                animate={{ y: [-4, 6, -4], rotate: [-6, 6, -6] }}
                transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                className="hidden sm:flex absolute -top-4 -right-3 w-12 h-12 rounded-2xl bg-white border border-rose-200 shadow-md items-center justify-center text-[#E11D48]"
              >
                <Heart className="w-5 h-5 fill-rose-400 text-rose-500" />
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* Cute Interactive Moods & Reactions Stage */}
      <section
        id="moods"
        className="py-16 sm:py-24 px-5 sm:px-8 bg-[#FFF0EC] border-y border-rose-200/60"
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#E11D48]">
              01. Live Expressions &amp; Shy Charm
            </p>
            <h2
              className="mt-2 font-display font-extrabold tracking-tight text-[#2D1F27] text-balance"
              style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
            >
              Tap a mood to see how Marin reacts
            </h2>
          </div>

          {/* Interactive Mood Selector */}
          <div
            role="tablist"
            aria-label="Marin expression moods"
            className="mt-7 inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-rose-200/80"
          >
            {CUTE_MOODS.map((mood) => {
              const active = mood.id === activeMoodId;
              return (
                <button
                  key={mood.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveMoodId(mood.id)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? "bg-[#E11D48] text-white shadow-xs"
                      : "text-[#6B535E] hover:text-[#2D1F27] hover:bg-[#FFF8F6]"
                  }`}
                >
                  {mood.label}
                </button>
              );
            })}
          </div>

          <div className="mt-7 rounded-[2rem] bg-white border border-rose-200/80 shadow-sm overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeMood.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: EASE_SOFT }}
                className="grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#8C6D7B]">
                      {activeMood.label} · Emotion: {activeMood.emotion}
                    </p>
                    <h3 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold text-[#2D1F27] tracking-tight text-balance">
                      {activeMood.title}
                    </h3>
                    <p className="mt-4 text-base sm:text-lg font-medium text-[#E11D48] leading-relaxed">
                      {activeMood.line}
                    </p>
                    <p className="mt-3 text-sm sm:text-base text-[#6B535E] leading-relaxed">
                      {activeMood.detail}
                    </p>
                  </div>

                  <div className="mt-8 pt-6 border-t border-rose-100 flex flex-wrap items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchApp({
                          emotion: activeMood.emotion,
                          gesture: activeMood.gesture,
                        })
                      }
                      className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#2D1F27] hover:bg-[#1E141A] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                    >
                      <span>See It in 3D Room</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <span className="font-mono-tabular text-xs text-[#8C6D7B]">
                      Pose: {activeMood.gesture}
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-6 bg-[#FFEAE6] p-7 sm:p-10 flex items-center justify-center relative overflow-hidden min-h-[290px]">
                  <motion.div
                    initial={prefersReducedMotion ? false : { scale: 0.94 }}
                    animate={{
                      rotate: prefersReducedMotion ? 0 : activeMood.tiltDeg,
                      y: prefersReducedMotion ? 0 : activeMood.bounceY,
                      scale: 1,
                    }}
                    transition={{ type: "spring", stiffness: 200, damping: 16 }}
                    className="relative w-full max-w-[330px] aspect-[4/3] rounded-3xl overflow-hidden border-4 border-white shadow-xl"
                  >
                    <img
                      src={MARIN_PORTRAIT}
                      alt={`Marin ${activeMood.label}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <motion.div
                      animate={{ opacity: activeMood.blushAlpha }}
                      transition={{ duration: 0.35 }}
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          "radial-gradient(circle at 36% 58%, rgba(244,63,94,0.38), transparent 24%), radial-gradient(circle at 64% 58%, rgba(244,63,94,0.38), transparent 24%)",
                      }}
                    />
                  </motion.div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Cozy Features Section */}
      <section id="features" className="py-16 sm:py-24 px-5 sm:px-8 bg-[#FFF8F6]">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#E11D48]">
              02. Made to Feel Alive
            </p>
            <h2
              className="mt-2 font-display font-extrabold tracking-tight text-[#2D1F27] text-balance"
              style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)" }}
            >
              Everything Marin can do with you
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                num: "01. Camera Greetings",
                title: "Waves back when you wave",
                body: "Turn on your webcam or phone camera and wave your hand—she notices movement right away, waves back, and greets you sweetly.",
                icon: Camera,
              },
              {
                num: "02. Shy Personality",
                title: "Blushes & covers her face",
                body: "Tease her or give her a sweet compliment and she gets adorably flustered, blushing pink while hiding her face behind her hands.",
                icon: Sparkles,
              },
              {
                num: "03. Soft Natural Voice",
                title: "Low-latency live conversation",
                body: "Talk naturally over your mic with gentle anime-girl inflection, real-time lip-sync, and personal conversation memory.",
                icon: Volume2,
              },
              {
                num: "04. Cozy Midnight Room",
                title: "Warm bedroom sanctuary",
                body: "Hang out inside her dark moonlit bedroom complete with twinkling fairy lights, warm bedside lamp glow, and free camera orbit.",
                icon: MoonStar,
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.article
                  key={item.num}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{
                    duration: 0.45,
                    delay: idx * 0.06,
                    ease: EASE_SOFT,
                  }}
                  whileHover={prefersReducedMotion ? undefined : { y: -4 }}
                  className="rounded-3xl bg-white border border-rose-200/75 p-7 sm:p-8 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#8C6D7B]">
                      {item.num}
                    </span>
                    <Icon className="w-5 h-5 text-[#E11D48] shrink-0" />
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold text-[#2D1F27]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm sm:text-base text-[#6B535E] leading-relaxed">
                    {item.body}
                  </p>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Windows & Android Download Center */}
      <section
        id="download"
        className="py-16 sm:py-24 px-5 sm:px-8 bg-[#FFF0EC] border-t border-rose-200/70"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 rounded-[2rem] overflow-hidden border border-rose-200/80 bg-white min-h-[260px]">
            <img
              src={DEVICES_IMG}
              alt="Laptop and smartphone ready for Kita app download"
              referrerPolicy="no-referrer"
              className="w-full h-full lg:h-full object-cover"
            />
          </div>

          <div className="lg:col-span-7 rounded-[2rem] bg-white border border-rose-200/80 p-7 sm:p-10 shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-[#E11D48]">
                03. Download Kita
              </p>
              <h2
                className="mt-2 font-display font-extrabold tracking-tight text-[#2D1F27] text-balance"
                style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)" }}
              >
                Get Kita for Windows &amp; Android
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#6B535E] leading-relaxed">
                Install Kita as a standalone app right on your Windows PC or Android
                phone—or download the desktop launcher &amp; Android Studio APK kit.
              </p>

              {/* Platform Segmented Tabs */}
              <div
                role="tablist"
                aria-label="Choose download platform"
                className="mt-6 inline-flex items-center gap-1 p-1 rounded-2xl bg-[#FFF0EC] border border-rose-200/70"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={downloadTab === "windows"}
                  onClick={() => setDownloadTab("windows")}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors ${
                    downloadTab === "windows"
                      ? "bg-white text-[#2D1F27] shadow-xs"
                      : "text-[#6B535E] hover:text-[#2D1F27]"
                  }`}
                >
                  <Laptop className="w-4 h-4 text-[#E11D48]" />
                  <span>Windows</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={downloadTab === "android"}
                  onClick={() => setDownloadTab("android")}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors ${
                    downloadTab === "android"
                      ? "bg-white text-[#2D1F27] shadow-xs"
                      : "text-[#6B535E] hover:text-[#2D1F27]"
                  }`}
                >
                  <Smartphone className="w-4 h-4 text-[#E11D48]" />
                  <span>Android</span>
                </button>
              </div>

              {/* Active Platform Download Card */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={downloadTab}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE_SOFT }}
                  className="mt-6 rounded-2xl bg-[#FFF8F6] border border-rose-200/70 p-5 sm:p-6"
                >
                  {downloadTab === "windows" ? (
                    <>
                      <h3 className="font-display text-lg font-bold text-[#2D1F27]">
                        Kita for Windows 10 &amp; 11
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-[#6B535E] leading-relaxed">
                        Download the Windows package containing{" "}
                        <span className="font-mono-tabular text-[#2D1F27]">
                          Launch-Kita-Windows.bat
                        </span>{" "}
                        (opens Kita immediately in a clean native app window with
                        webcam &amp; mic), a Desktop shortcut script, plus the
                        Electron{" "}
                        <span className="font-mono-tabular text-[#2D1F27]">
                          .exe
                        </span>{" "}
                        builder source.
                      </p>

                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <a
                          href={windowsZipUrl}
                          download="Kita-Marin-Windows-App.zip"
                          onClick={(e) =>
                            handleZipDownload(
                              e,
                              windowsZipUrl,
                              "Kita-Marin-Windows-App.zip",
                              "windows"
                            )
                          }
                          className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {downloadingKey === "windows"
                              ? "Preparing ZIP..."
                              : "Download for Windows (.zip)"}
                          </span>
                        </a>

                        <button
                          type="button"
                          onClick={handleDirectInstall}
                          className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#FFF0EC] text-[#2D1F27] border border-rose-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                        >
                          <Mic className="w-4 h-4 text-[#E11D48]" />
                          <span>
                            {isInstalled
                              ? "Installed on PC"
                              : "Install via Edge / Chrome"}
                          </span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h3 className="font-display text-lg font-bold text-[#2D1F27]">
                        Kita for Android Phones &amp; Tablets
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-[#6B535E] leading-relaxed">
                        Install directly on Android Chrome in one tap as a
                        full-screen app, download the Android Studio Kotlin project
                        (pre-wired with Camera &amp; Mic permissions) to compile an
                        APK, or package an APK online with PWABuilder.
                      </p>

                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <a
                          href={androidZipUrl}
                          download="Kita-Marin-Android-APK-Studio.zip"
                          onClick={(e) =>
                            handleZipDownload(
                              e,
                              androidZipUrl,
                              "Kita-Marin-Android-APK-Studio.zip",
                              "android"
                            )
                          }
                          className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {downloadingKey === "android"
                              ? "Preparing ZIP..."
                              : "Download Android APK Kit (.zip)"}
                          </span>
                        </a>

                        <button
                          type="button"
                          onClick={handleDirectInstall}
                          className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#FFF0EC] text-[#2D1F27] border border-rose-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
                        >
                          <Smartphone className="w-4 h-4 text-[#E11D48]" />
                          <span>
                            {isInstalled ? "Installed on Phone" : "Install App"}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>

              {installFeedback && (
                <p className="mt-4 text-xs sm:text-sm text-[#2D1F27] bg-[#FFF8F6] border border-rose-200 rounded-xl px-4 py-3 leading-relaxed">
                  {installFeedback}
                </p>
              )}
            </div>

            {/* Footer Note + Cloud Backup & PWABuilder */}
            <div className="mt-6 pt-5 border-t border-rose-100 flex flex-col gap-4">
              {userEmail && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFF8F6] border border-rose-200/80 px-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Cloud className="w-4 h-4 text-[#E11D48] shrink-0" />
                    <span className="text-xs font-medium text-[#2D1F27] truncate">
                      {userEmail}
                    </span>
                    <span className="text-rose-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-[#6B535E] whitespace-nowrap">
                      {backupStatus === "syncing"
                        ? "Backing up..."
                        : backupStatus === "error"
                        ? "Backup retry needed"
                        : lastBackupTime
                        ? `Backed up ${lastBackupTime}`
                        : "Cloud backup active"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onBackupNow && (
                      <button
                        type="button"
                        disabled={backupStatus === "syncing"}
                        onClick={onBackupNow}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-[#FFF0EC] text-xs font-semibold text-[#2D1F27] transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>Backup Now</span>
                      </button>
                    )}
                    {onSignOut && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-[#FFF0EC] text-xs font-semibold text-[#6B535E] hover:text-[#2D1F27] transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#8C6D7B] leading-relaxed">
                  Online APK builder: copy app link and paste into PWABuilder to
                  generate a signed Android APK without installing Android Studio.
                </p>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 hover:bg-[#FFF8F6] text-xs font-semibold text-[#2D1F27] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#E11D48]" />
                    )}
                    <span>{copiedUrl ? "Copied" : "Copy Link"}</span>
                  </button>
                  <a
                    href="https://www.pwabuilder.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 hover:bg-[#FFF8F6] text-xs font-semibold text-[#2D1F27] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <span>PWABuilder</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#E11D48]" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Cute Quiet Footer */}
      <footer className="bg-[#FFF8F6] border-t border-rose-200/60 py-10 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={cuteLogoImg}
              alt="Kita Logo"
              className="w-9 h-9 rounded-xl object-cover border border-rose-200 shrink-0"
            />
            <div>
              <span className="font-display text-lg font-extrabold text-[#2D1F27]">
                Kita
              </span>
              <p className="text-xs text-[#8C6D7B] mt-0.5">
                Marin Kitagawa 3D Companion · Windows, Android &amp; Web
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#6B535E]">
            <a
              href="#home"
              onClick={(e) => scrollToSection(e, "home")}
              className="hover:text-[#E11D48] transition-colors"
            >
              Home
            </a>
            <a
              href="#moods"
              onClick={(e) => scrollToSection(e, "moods")}
              className="hover:text-[#E11D48] transition-colors"
            >
              Moods
            </a>
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, "features")}
              className="hover:text-[#E11D48] transition-colors"
            >
              Features
            </a>
            <a
              href="#download"
              onClick={(e) => scrollToSection(e, "download")}
              className="hover:text-[#E11D48] transition-colors"
            >
              Download
            </a>
            <button
              type="button"
              onClick={() => onLaunchApp()}
              className="text-[#E11D48] font-semibold hover:text-[#BE123C] transition-colors whitespace-nowrap"
            >
              Open 3D Marin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
