import { useCallback, useEffect, useRef, useState } from 'react';
import { AdaptiveMusic, type Mode } from '../../lib/adaptive/AdaptiveMusic';
import { adaptiveConfig } from '../../data/adaptiveDemo';
import useAudioState from '../../store/audioState';

import './AdaptiveDemo.css';

type Status = 'idle' | 'loading' | 'ready' | 'error';

const METERS = [
  { label: 'Exploration', base: 'exploreBase', layer: 'exploreLayer' },
  { label: 'Combat', base: 'combatBase', layer: 'combatLayer' },
] as const;
const METER_KEYS = METERS.flatMap(({ base, layer }) => [base, layer]);

const MODE_LABEL: Record<Mode, string> = {
  explore: 'Exploration',
  combat: 'Combat',
};

/** Stop feeding the particles from this engine, unless something else took over. */
const releaseAnalyser = (engine: AdaptiveMusic | null) => {
  if (engine && useAudioState.getState().analyser === engine.analyser) {
    useAudioState.setState({ analyser: null, beatClock: null });
  }
};

export const AdaptiveDemo = () => {
  const engineRef = useRef<AdaptiveMusic | null>(null);
  const meterRef = useRef<Record<string, HTMLDivElement | null>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [mode, setMode] = useState<Mode>('explore');
  const [layers, setLayers] = useState<Record<Mode, boolean>>({
    explore: false,
    combat: false,
  });
  const [message, setMessage] = useState('');
  const [switching, setSwitching] = useState(false);
  const switchTimerRef = useRef<number>(0);

  const stopEngine = useCallback(() => {
    window.clearTimeout(switchTimerRef.current);
    releaseAnalyser(engineRef.current);
    engineRef.current?.stop();
    engineRef.current = null;
    setStatus('idle');
    setMode('explore');
    setSwitching(false);
    setLayers({ explore: false, combat: false });
    setMessage('');
    for (const el of Object.values(meterRef.current)) {
      if (el) el.style.transform = 'scaleX(0)';
    }
  }, []);

  // Stop when leaving the page, and when the site's own player starts.
  useEffect(() => {
    const onOtherAudio = () => stopEngine();
    window.addEventListener('site-audio:play', onOtherAudio);
    return () => {
      window.removeEventListener('site-audio:play', onOtherAudio);
      window.clearTimeout(switchTimerRef.current);
      releaseAnalyser(engineRef.current);
      engineRef.current?.stop();
      engineRef.current = null;
    };
  }, [stopEngine]);

  // Drive the level meters straight from the audio gains.
  useEffect(() => {
    if (status !== 'ready') return;
    let frame = 0;
    const tick = () => {
      const levels = engineRef.current?.levels();
      if (levels) {
        for (const key of METER_KEYS) {
          const el = meterRef.current[key];
          if (el) el.style.transform = `scaleX(${levels[key].toFixed(3)})`;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  const start = async () => {
    setStatus('loading');
    try {
      // The demo and the site's player should never play over each other.
      useAudioState.getState().activeInstance?.pause();
      const engine = await AdaptiveMusic.create(adaptiveConfig);
      await engine.start();
      engineRef.current = engine;
      // Let the background particles dance to the demo too.
      useAudioState.setState({
        analyser: engine.analyser,
        beatClock: {
          position: () => engine.beatPosition(),
          beatsPerBar: engine.beatsPerBar,
        },
      });
      setStatus('ready');
      setMessage('Exploration is playing.');
    } catch (error) {
      console.error('Adaptive music failed to start', error);
      setStatus('error');
    }
  };

  const changeMode = (next: Mode) => {
    const engine = engineRef.current;
    if (!engine || next === mode) return;
    const doneAt = engine.setMode(next);
    if (doneAt === null) return;
    setMode(next);
    setLayers((prev) => ({ ...prev, [next]: false }));
    setSwitching(true);
    setMessage(
      `Switching to ${MODE_LABEL[next].toLowerCase()} on the next bar...`,
    );
    window.clearTimeout(switchTimerRef.current);
    switchTimerRef.current = window.setTimeout(
      () => {
        setSwitching(false);
        setMessage(`${MODE_LABEL[next]} is playing.`);
      },
      Math.max(0, (doneAt - engine.currentTime) * 1000),
    );
  };

  const playing = status === 'ready';

  const toggleLayer = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const on = !layers[mode];
    engine.setLayer(mode, on);
    setLayers((prev) => ({ ...prev, [mode]: on }));
  };

  return (
    <div className="adaptive-demo">
      <h5>Try it yourself</h5>
      <p>
        Switch between exploration and combat, and add the intensity layer.
        Every change waits for the next beat or bar so the music stays in time.
      </p>

      <button
        type="button"
        className="button primary play-toggle"
        onClick={playing ? stopEngine : start}
        disabled={status === 'loading'}
      >
        {playing ? 'Stop' : status === 'loading' ? 'Loading...' : 'Play'}
      </button>

      <div className="play-controls">
        <div role="group" aria-label="Game state" className="play-modes">
          {(['explore', 'combat'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`play-mode ${mode === m ? 'is-active' : ''}`}
              aria-pressed={mode === m}
              disabled={!playing || (switching && mode !== m)}
              onClick={() => changeMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        <label className="play-layer">
          <input
            type="checkbox"
            checked={layers[mode]}
            onChange={toggleLayer}
            disabled={!playing || switching}
          />
          <span>Add the vertical layer</span>
        </label>

        <p className="play-status" role="status" aria-live="polite">
          {status === 'error'
            ? 'Sorry, the audio could not start in this browser. Please try again.'
            : playing
              ? message
              : 'Press Play to start the demo.'}
        </p>

        <ul
          className="play-meters"
          aria-label="Levels: base and vertical layer"
        >
          {METERS.map(({ label, base, layer }) => (
            <li key={label}>
              <span>{label}</span>
              <div className="play-meter-bars">
                {[base, layer].map((key) => (
                  <div className="play-meter-track" key={key}>
                    <div
                      className="play-meter-fill"
                      ref={(el) => {
                        meterRef.current[key] = el;
                      }}
                    />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p>
        <strong>How it works.</strong> Each state has a <strong>base</strong>{' '}
        loop and a <strong>vertical layer</strong> that can be added on top. The
        two run at {adaptiveConfig.timing.bpm} BPM and always stay in sync; only
        the layer&apos;s volume changes. Moving from exploration to combat, and
        back again, waits for the next bar, plays its own recorded{' '}
        <strong>transition</strong> and then starts the new state from its
        beginning. Each meter shows the base (top bar) and the vertical layer
        (bottom bar) sounding.
      </p>
    </div>
  );
};
