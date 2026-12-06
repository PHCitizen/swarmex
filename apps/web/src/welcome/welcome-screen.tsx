import { useEffect, useRef } from "react";
import "./welcome.css";

/**
 * The city's front door: a pixel-art main menu over the live city. The city is
 * already running behind it, so this screen is only an overlay - entering it
 * reveals the world that is already there.
 */
export function WelcomeScreen({
  leaving,
  onExplore,
}: {
  leaving: boolean;
  onExplore: () => void;
}) {
  const explore = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!leaving) explore.current?.focus();
  }, [leaving]);

  return (
    <section
      className={`welcome${leaving ? " welcome-leaving" : ""}`}
      aria-labelledby="welcome-wordmark"
    >
      <div className="welcome-skyline" aria-hidden="true">
        <svg viewBox="0 0 320 64" preserveAspectRatio="none">
          <title>SWARMEX skyline</title>
          <g className="welcome-skyline-far">
            <rect x="0" y="30" width="26" height="34" />
            <rect x="30" y="18" width="18" height="46" />
            <rect x="52" y="38" width="30" height="26" />
            <rect x="86" y="22" width="22" height="42" />
            <rect x="112" y="34" width="34" height="30" />
            <rect x="150" y="14" width="20" height="50" />
            <rect x="174" y="40" width="28" height="24" />
            <rect x="206" y="24" width="24" height="40" />
            <rect x="234" y="36" width="32" height="28" />
            <rect x="270" y="20" width="20" height="44" />
            <rect x="294" y="42" width="26" height="22" />
          </g>
          <g className="welcome-skyline-windows">
            <rect x="33" y="24" width="2" height="2" />
            <rect x="40" y="24" width="2" height="2" />
            <rect x="33" y="32" width="2" height="2" />
            <rect x="40" y="40" width="2" height="2" />
            <rect x="89" y="28" width="2" height="2" />
            <rect x="97" y="28" width="2" height="2" />
            <rect x="89" y="38" width="2" height="2" />
            <rect x="153" y="20" width="2" height="2" />
            <rect x="161" y="20" width="2" height="2" />
            <rect x="153" y="30" width="2" height="2" />
            <rect x="209" y="30" width="2" height="2" />
            <rect x="217" y="30" width="2" height="2" />
            <rect x="209" y="40" width="2" height="2" />
            <rect x="273" y="26" width="2" height="2" />
            <rect x="281" y="26" width="2" height="2" />
            <rect x="273" y="38" width="2" height="2" />
          </g>
        </svg>
      </div>

      <div className="welcome-scrim" aria-hidden="true" />
      <div className="welcome-scanlines" aria-hidden="true" />

      <div className="welcome-drift" aria-hidden="true">
        <span>₿</span>
        <span>Ξ</span>
        <span>◎</span>
        <span>₿</span>
        <span>◇</span>
        <span>Ξ</span>
      </div>

      <div className="welcome-card">
        <p className="welcome-kicker">Welcome to the city of</p>
        <h1 className="welcome-wordmark" id="welcome-wordmark">
          SWARMEX
        </h1>
        <p className="welcome-tagline">
          A city where crypto meets entertainment.
        </p>
        <p className="welcome-copy">
          Discover a vibrant digital city inspired by cryptocurrency,
          blockchain, and Web3. Explore its attractions, discover different
          establishments, and experience the world of SWARMEX.
        </p>

        <button
          type="button"
          className="welcome-explore"
          onClick={onExplore}
          ref={explore}
        >
          Explore the city
          <span className="welcome-arrow" aria-hidden="true">
            ▶
          </span>
        </button>
      </div>

      <footer className="welcome-footer">
        <span className="welcome-badge">SWARMEX</span>
        <span className="welcome-footer-note">
          Crypto entertainment city · pixel art · live
        </span>
      </footer>
    </section>
  );
}
