import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

/* YouTube player through the IFrame API, so the page can read the time, seek,
 * change speed and loop a section. The API script is loaded once. */

let apiPromise = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { previous?.(); resolve(window.YT); };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    });
  }
  return apiPromise;
}

const Player = forwardRef(function Player({ videoId, volume = 100, onTime, onState }, ref) {
  const holder = useRef(null);
  const player = useRef(null);
  const ready = useRef(false);
  const pending = useRef(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => { if (ready.current) player.current.setVolume(volume); }, [volume]);

  useImperativeHandle(ref, () => ({
    time: () => (ready.current ? player.current.getCurrentTime() : 0),
    seek: (s) => { if (ready.current) { player.current.seekTo(s, true); player.current.playVideo(); } },
    play: () => ready.current && player.current.playVideo(),
    pause: () => ready.current && player.current.pauseVideo(),
    toggle: () => {
      if (!ready.current) return;
      if (player.current.getPlayerState() === 1) player.current.pauseVideo();
      else player.current.playVideo();
    },
    setRate: (r) => ready.current && player.current.setPlaybackRate(r),
    rates: () => (ready.current ? player.current.getAvailablePlaybackRates() : [1]),
    load: (id, start = 0) => {
      if (ready.current) player.current.loadVideoById({ videoId: id, startSeconds: start });
      else pending.current = { id, start };
    },
  }), []);

  useEffect(() => {
    let cancelled = false;
    let timer;
    loadApi().then((YT) => {
      if (cancelled) return;
      player.current = new YT.Player(holder.current, {
        videoId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: () => {
            ready.current = true;
            player.current.setVolume(volumeRef.current);
            if (pending.current) {
              player.current.loadVideoById({ videoId: pending.current.id, startSeconds: pending.current.start });
              pending.current = null;
            }
            timer = setInterval(() => onTime?.(player.current.getCurrentTime()), 250);
          },
          /* Loading another video can reset the volume; set it again
           * whenever playback starts. */
          onStateChange: (e) => {
            if (e.data === 1) player.current.setVolume(volumeRef.current);
            onState?.(e.data);
          },
        },
      });
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      ready.current = false;
      player.current?.destroy?.();
    };
    // Created once; later video changes go through load().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="player-frame"><div ref={holder} /></div>;
});

export default Player;
