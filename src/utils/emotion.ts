import type { AvatarEmotion, AvatarGesture } from "../types";

export function detectEmotionFromText(text: string): AvatarEmotion {
  const lower = text.toLowerCase();

  if (
    /\b(blush|flustered|shy|embarrass|hide my face|covering my face|stoo+p|w-wait|b-baka|pretty|gorgeous|cute|handsome|hot|sexy|love you|miss you|heart|kiss|darling|babe|crush|marry)\b|😳|🥺|💕|💖|❤️|🙈/.test(
      lower
    )
  ) {
    return "blushing";
  }

  if (
    /\b(haha|hehe|ehehe|lmao|hilarious|giggle|laugh)\b|😂|🤣|😆/.test(lower)
  ) {
    return "laughing";
  }

  if (
    /\b(whoa|woah|no way|seriously\?!|wait what|omg|oh my god|shocked|insane|unbelievable)\b|😲|😮|🤯/.test(
      lower
    )
  ) {
    return "surprised";
  }

  if (
    /\b(sorry|aww|sad|tough|tired|exhausted|rough day|hurts|miss|lonely|hug|unfortunate)\b|😢|😔|💔/.test(
      lower
    )
  ) {
    return "sad";
  }

  if (
    /\b(hmm|curious|wonder|let me see|what's that|what is that|show me|tell me more|wait|really\?|why|how)\b|\?$/.test(
      lower
    )
  ) {
    return "curious";
  }

  if (
    /\b(yay|awesome|amazing|love|excited|so cool|cosplay|anime|manga|obsessed|pumped|happy|smile|yayy|hii+|heyy+)\b|!|✨|🌸|😊/.test(
      lower
    )
  ) {
    return "happy";
  }

  return "happy";
}

export function detectGestureFromText(
  text: string,
  role: "user" | "marin" = "marin"
): AvatarGesture | null {
  const lower = text.toLowerCase();

  if (
    /\b(cute|pretty|beautiful|gorgeous|hot|sexy|adorable|love you|marry me|kiss|date me|crush|handsome|flirt|blush|flustered|hide my face|covering my face|stoo+p|w-wait|stop teasing)\b|😳|🙈|💕|💖|❤️/.test(
      lower
    )
  ) {
    return "hide_face";
  }

  if (
    /\b(wave|waving|waves|hello|hey+|hi+|good morning|good evening|nice to see you|see you)\b|👋/.test(
      lower
    )
  ) {
    return "wave";
  }

  if (role === "marin") {
    if (/\b(haha|hehe|ehehe|giggle|laugh)\b|😂|🤣|😆/.test(lower)) {
      return "laugh";
    }
    if (/\b(whoa|woah|no way|wait what|omg|shocked)\b|😲|😮/.test(lower)) {
      return "surprised";
    }
    if (/\b(shy|nervous|embarrassed|umm+)\b|🥺/.test(lower)) {
      return "shy";
    }
    if (/\b(hmm|let me see|what's that|show me|curious)\b/.test(lower)) {
      return "curious";
    }
  }

  return null;
}
