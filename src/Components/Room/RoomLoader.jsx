import { useEffect, useRef, useState } from "react";
import { useProgress } from "@react-three/drei";

function statusMessage(pct) {
  if (pct < 25) return "Setting up the 3D room & lights…";
  if (pct < 55) return "Arranging desks, monitors & curtains…";
  if (pct < 82) return "Preparing Nitesh & Rakesh…";
  if (pct < 100) return "Writing the whiteboard notes…";
  return "Welcome to the studio";
}

export function RoomLoader() {
  const { progress, active, loaded, total } = useProgress();
  const maxPctRef = useRef(0);
  const [displayPct, setDisplayPct] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);

  // Keep progress strictly monotonic (useProgress can dip when extra FBX/GLB assets queue)
  useEffect(() => {
    const raw = !active && (loaded > 0 || maxPctRef.current > 0) ? 100 : Math.min(99, Math.round(progress));
    if (raw > maxPctRef.current) {
      maxPctRef.current = raw;
      setDisplayPct(raw);
    }
  }, [progress, active, loaded]);

  // Safety fallback if everything was already cached before mount
  useEffect(() => {
    if (!active && total === 0) {
      const id = setTimeout(() => {
        maxPctRef.current = 100;
        setDisplayPct(100);
      }, 450);
      return () => clearTimeout(id);
    }
  }, [active, total]);

  // Smooth fade-out once 100% ready & first frame settles
  useEffect(() => {
    if (displayPct < 100 || active) return;
    const holdTimer = setTimeout(() => setExiting(true), 280);
    const hideTimer = setTimeout(() => setGone(true), 880);
    return () => {
      clearTimeout(holdTimer);
      clearTimeout(hideTimer);
    };
  }, [displayPct, active]);

  if (gone) return null;

  return (
    <div
      className={`studioLoader ${exiting ? "exiting" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={`Loading 3D studio ${displayPct}%`}
    >
      <div className="loaderGlow blue" aria-hidden="true" />
      <div className="loaderGlow gold" aria-hidden="true" />

      <div className="loaderCard">
        <div className="loaderOrb" aria-hidden="true">
          <span className="orbRing outer" />
          <span className="orbRing inner" />
          <div className="orbCore">
            <img src="/logo/logo.jpeg" alt="" className="orbPhoto" />
          </div>
        </div>

        <h1 className="loaderTitle">Nitesh &amp; Rakesh</h1>
        <p className="loaderSub">Interactive 3D Studio</p>

        <div className="loaderBarWrap">
          <div className="loaderBarTrack">
            <div className="loaderBarFill" style={{ width: `${displayPct}%` }} />
          </div>
          <span className="loaderPct">{displayPct}%</span>
        </div>

        <p className="loaderStatus">{statusMessage(displayPct)}</p>
      </div>

      <span className="loaderTip">Scroll to explore · Drag gently to look around</span>
    </div>
  );
}
