import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useAudioState from '../../store/audioState';
import './VideoPlayer.css';

/** One video in a set the lightbox can step through. */
export interface PlaylistItem {
  src: string;
  title: string;
  startAt?: number;
}

interface VideoPlayerProps {
  src: string;
  /**
   * Related videos on the same page, in page order, with this video at
   * `playlistIndex`. The lightbox then offers previous and next.
   */
  playlist?: PlaylistItem[];
  playlistIndex?: number;
  caption?: string;
  /** Richer content for the lightbox caption (defaults to `caption`). */
  lightboxCaption?: React.ReactNode;
  /** Image shown on the thumbnail instead of a frame picked from the video. */
  poster?: string;
  posterTime?: number;
  startAt?: number;
  /** Render a button with this label instead of the thumbnail. */
  buttonLabel?: string;
  buttonIcon?: React.ReactNode;
  style?: React.CSSProperties;
}

export default function VideoPlayer({
  src,
  playlist,
  playlistIndex = 0,
  caption,
  lightboxCaption,
  poster,
  posterTime,
  startAt,
  buttonLabel,
  buttonIcon,
  style,
}: VideoPlayerProps) {
  const [isOpen, setIsOpen] = useState(false);
  // Which playlist item the open lightbox shows; reset on every open.
  const [current, setCurrent] = useState(playlistIndex);
  const lightboxVideoRef = useRef<HTMLVideoElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const prevButtonRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const hasPlaylist = !!playlist && playlist.length > 1;
  const item = hasPlaylist ? playlist[current] : undefined;
  const hasPrev = hasPlaylist && current > 0;
  const hasNext = hasPlaylist && current < playlist.length - 1;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeAudioInstance = useAudioState((state) => state.activeInstance);

  const open = useCallback(() => {
    // Pause any background audio
    if (activeAudioInstance) {
      activeAudioInstance.pause();
    }
    setCurrent(playlistIndex);
    setIsOpen(true);
  }, [activeAudioInstance, playlistIndex]);

  const step = useCallback(
    (delta: number) => {
      if (!playlist) return;
      setCurrent((i) => Math.min(Math.max(i + delta, 0), playlist.length - 1));
    },
    [playlist],
  );

  const close = useCallback(() => {
    if (lightboxVideoRef.current) {
      lightboxVideoRef.current.pause();
    }
    setIsOpen(false);
  }, []);

  // Lock scroll, close on ESC, keep Tab inside the dialog
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      // Arrow keys step through the set, except on the video itself, where
      // they seek.
      if (
        hasPlaylist &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        document.activeElement !== lightboxVideoRef.current
      ) {
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable: (HTMLElement | null)[] = [
        closeButtonRef.current,
        prevButtonRef.current,
        lightboxVideoRef.current,
        nextButtonRef.current,
      ];
      const items = focusable.filter((el): el is HTMLElement => el !== null);
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey
        ? items[(index <= 0 ? items.length : index) - 1]
        : items[(index + 1) % items.length];
      e.preventDefault();
      next?.focus();
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, close, hasPlaylist, step]);

  // Auto-play when the lightbox opens, move focus into it, and give focus
  // back to the thumbnail when it closes
  useEffect(() => {
    if (!isOpen) return;
    const trigger = triggerRef.current;
    closeButtonRef.current?.focus();
    return () => trigger?.focus();
  }, [isOpen]);

  // Play whatever the lightbox shows: on open, and after previous or next.
  useEffect(() => {
    if (!isOpen) return;
    lightboxVideoRef.current?.play();
  }, [isOpen, current]);

  // At either end of the set the button disappears; keep focus in the dialog.
  useEffect(() => {
    if (!isOpen || !hasPlaylist) return;
    const focused = document.activeElement;
    if (focused === document.body) closeButtonRef.current?.focus();
  }, [isOpen, hasPlaylist, current]);

  // Swipe left or right on a touch screen to step through the set. A swipe
  // that starts on the control bar is left alone, so scrubbing still works.
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const video = lightboxVideoRef.current;
    const t = e.touches[0];
    const overControls =
      video && t.clientY > video.getBoundingClientRect().bottom - 56;
    touchStartRef.current =
      hasPlaylist && e.touches.length === 1 && !overControls
        ? { x: t.clientX, y: t.clientY }
        : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    step(dx < 0 ? 1 : -1);
  };

  const videoSrc = item?.src ?? src;
  const videoStartAt = item ? item.startAt : startAt;
  const label = item?.title ?? caption ?? 'Video';

  return (
    <>
      {buttonLabel ? (
        <button
          ref={triggerRef}
          type="button"
          className="button secondary icon"
          style={style}
          onClick={open}
          data-cursor-text="Play"
        >
          {buttonLabel}
          {buttonIcon}
        </button>
      ) : (
        <figure
          className="image-border overlay video-border video-player-thumbnail"
          style={style}
          onClick={open}
        >
          {caption && <figcaption>{caption}</figcaption>}
          <video
            src={posterTime != null ? `${src}#t=${posterTime}` : src}
            poster={poster}
            preload={poster ? 'none' : 'metadata'}
            playsInline
            muted
            aria-hidden="true"
          />
          <div className="video-player-play-icon" />
          <button
            ref={triggerRef}
            type="button"
            className="video-player-trigger"
            aria-label={caption ? `Play video: ${caption}` : 'Play video'}
          />
        </figure>
      )}

      {isOpen &&
        createPortal(
          <div
            className="video-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            <button
              ref={closeButtonRef}
              className="video-lightbox-close"
              onClick={close}
              aria-label="Close video"
            >
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <line x1="8" y1="16" x2="24" y2="16" />
                <line x1="16" y1="8" x2="16" y2="24" />
              </svg>
            </button>

            <div className="video-lightbox-content">
              <div
                className="video-lightbox-stage"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <video
                  ref={lightboxVideoRef}
                  aria-label={label}
                  src={
                    videoStartAt != null
                      ? `${videoSrc}#t=${videoStartAt}`
                      : videoSrc
                  }
                  poster={item ? undefined : poster}
                  controls
                  controlsList="nodownload"
                  playsInline
                  preload="auto"
                />
                {hasPrev && (
                  <button
                    ref={prevButtonRef}
                    type="button"
                    className="video-lightbox-nav video-lightbox-nav--prev"
                    onClick={() => step(-1)}
                    aria-label={`Previous video: ${playlist[current - 1].title}`}
                  ></button>
                )}
                {hasNext && (
                  <button
                    ref={nextButtonRef}
                    type="button"
                    className="video-lightbox-nav video-lightbox-nav--next"
                    onClick={() => step(1)}
                    aria-label={`Next video: ${playlist[current + 1].title}`}
                  ></button>
                )}
              </div>
              {item ? (
                <div className="video-lightbox-caption" aria-live="polite">
                  {item.title}
                  <span className="video-lightbox-count">
                    {current + 1} of {playlist!.length}
                  </span>
                </div>
              ) : (
                (lightboxCaption ?? caption) && (
                  <div className="video-lightbox-caption">
                    {lightboxCaption ?? caption}
                  </div>
                )
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
