// Reliable HTML5 Audio playback using pre-generated studio WAV files.
// Works cleanly in Brave, Chrome, Edge, Safari & mobile without Web Audio API blocking.
const SOURCES = {
  nitesh: "/sounds/pop-nitesh.wav",
  rakesh: "/sounds/pop-rakesh.wav",
  rub: "/sounds/board-rub.wav",
};

let pool = null;
let unlocked = false;
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn(unlocked));
}

function getPool() {
  if (typeof window === "undefined") return null;
  if (!pool) {
    pool = {};
    for (const [key, src] of Object.entries(SOURCES)) {
      const a = new Audio(src);
      a.preload = "auto";
      a.playsInline = true;
      pool[key] = a;
    }
  }
  return pool;
}

export function isAudioUnlocked() {
  return unlocked;
}

export function onAudioStateChange(fn) {
  listeners.add(fn);
  fn(unlocked);
  return () => listeners.delete(fn);
}

// Must be called inside a user gesture (click / pointerdown / touchstart / keydown).
// Unlocks all preloaded HTML5 Audio elements synchronously for Brave/Chrome/Safari.
export function unlockRoomAudio() {
  const p = getPool();
  if (!p) return Promise.resolve(false);
  if (unlocked) return Promise.resolve(true);

  const attempts = Object.values(p).map((audio) => {
    const prevVol = audio.volume;
    audio.muted = true;
    audio.volume = 0;
    const res = audio.play();
    if (res && typeof res.then === "function") {
      return res
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          audio.volume = prevVol || 0.75;
          return true;
        })
        .catch(() => {
          audio.muted = false;
          audio.volume = prevVol || 0.75;
          return false;
        });
    }
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    audio.volume = prevVol || 0.75;
    return Promise.resolve(true);
  });

  return Promise.all(attempts).then((results) => {
    if (results.some(Boolean)) {
      unlocked = true;
      notify();
      return true;
    }
    return false;
  });
}

function playTrack(key, volume = 0.75) {
  const p = getPool();
  if (!p || !p[key]) return;
  const audio = p[key];
  try {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    audio.volume = volume;
    const res = audio.play();
    if (res && typeof res.then === "function") {
      res
        .then(() => {
          if (!unlocked) {
            unlocked = true;
            notify();
          }
        })
        .catch(() => {});
    }
  } catch {
    /* Autoplay blocked until first tap/click */
  }
}

export function playBubblePop(variant = "nitesh") {
  playTrack(variant === "rakesh" ? "rakesh" : "nitesh", 0.78);
}

export function playBoardRubSound() {
  playTrack("rub", 0.72);
}
