import { useEffect, useRef } from "react";
import { playBubblePop } from "./RoomAudio";

function CloudBubble({ text, tailSide = "left" }) {
  return (
    <div className={`cloudBubble ${tailSide}`}>
      <div className="cloudBody">
        <svg className="cloudSvg" viewBox="0 0 220 92" aria-hidden="true" preserveAspectRatio="none">
          <path
            d="M44 74 C22 74 10 62 10 47 C10 34 20 24 34 22 C39 10 54 4 70 6 C80 2 96 2 108 7 C120 2 138 2 150 8 C166 5 182 12 188 23 C202 25 212 35 212 48 C212 63 199 74 178 74 Z"
            fill="#ffffff"
            stroke="#cbd5e1"
            strokeWidth="2.6"
          />
        </svg>
        <span className="cloudText">{text}</span>
      </div>
      <div className="cloudDots" aria-hidden="true">
        <span className="cDot big" />
        <span className="cDot small" />
      </div>
    </div>
  );
}

export function GreetingClouds({ showNitesh, showRakesh, niteshAnchorRef, rakeshAnchorRef }) {
  const prevNitesh = useRef(false);
  const prevRakesh = useRef(false);

  useEffect(() => {
    if (showNitesh && !prevNitesh.current) {
      playBubblePop("nitesh");
    }
    prevNitesh.current = showNitesh;
  }, [showNitesh]);

  useEffect(() => {
    if (showRakesh && !prevRakesh.current) {
      playBubblePop("rakesh");
    }
    prevRakesh.current = showRakesh;
  }, [showRakesh]);

  return (
    <div className="greetingCloudsLayer" aria-live="polite">
      <div
        ref={rakeshAnchorRef}
        className="cloudAnchor"
        style={{ opacity: showRakesh ? 1 : 0 }}
      >
        {showRakesh && <CloudBubble text="Hi, I am Rakesh 👋" tailSide="right" />}
      </div>
      <div
        ref={niteshAnchorRef}
        className="cloudAnchor"
        style={{ opacity: showNitesh ? 1 : 0 }}
      >
        {showNitesh && <CloudBubble text="Hi, I am Nitesh 👋" tailSide="left" />}
      </div>
    </div>
  );
}
