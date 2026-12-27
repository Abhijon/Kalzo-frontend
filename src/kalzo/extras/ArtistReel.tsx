import { useRef, useState } from "react";

interface ArtistReelProps {
  src: string;
  numeral: string;
  title: string;
  primary: boolean;
  artist: string;
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * One reel card. The thumbnail is the reel's own opening frame and the time is read from
 * the file, so nothing about the performance is invented. Native controls appear on play.
 */
export function ArtistReel({ src, numeral, title, primary, artist }: ArtistReelProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [started, setStarted] = useState(false);

  const play = () => {
    const el = video.current;
    if (!el) return;
    // One performance at a time.
    document.querySelectorAll<HTMLVideoElement>(".kprofile video").forEach((other) => {
      if (other !== el) other.pause();
    });
    setStarted(true);
    el.play().catch(() => {
      if (el.error) setStatus("failed");
    });
    el.focus();
  };

  return (
    <article className="kreel" data-status={status}>
      <div className="kreel-frame">
        <video
          ref={video}
          // The fragment makes phones paint a frame instead of an empty box.
          src={`${src}#t=0.1`}
          preload="metadata"
          playsInline
          controls={started}
          aria-label={`${title}, ${artist}`}
          onLoadedMetadata={(e) => {
            const seconds = e.currentTarget.duration;
            if (Number.isFinite(seconds)) setDuration(seconds);
          }}
          onLoadedData={() => setStatus("ready")}
          onError={() => setStatus("failed")}
        />
        {status === "failed" ? (
          <p className="kreel-failed" role="status">
            This reel could not be played.
          </p>
        ) : (
          !started && (
            <button
              type="button"
              className="kreel-play"
              onClick={play}
              aria-label={`Play ${title}`}
            >
              <span aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              </span>
              {duration > 0 && <time>{clock(duration)}</time>}
            </button>
          )
        )}
      </div>
      <p className="kreel-no">
        Reel {numeral}
        {primary && <span> · Featured</span>}
      </p>
      <h3 className="kreel-title">{title}</h3>
    </article>
  );
}
