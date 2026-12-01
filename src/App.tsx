import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sparkles,
  Sprout,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { GrassBlockViewport } from './components/GrassBlockViewport';
import {
  BIOME_LIST,
  BIOMES,
  type AtmosphereMode,
  type BiomeId,
} from './scene/biomes';
import { buildStandaloneHtml } from './scene/exportStandaloneHtml';
import { soundEngine } from './scene/soundEffects';

export default function App() {
  const [biomeId, setBiomeId] = useState<BiomeId>('classic');
  const [seed, setSeed] = useState<number>(4821);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [floating, setFloating] = useState<boolean>(true);
  const [showFlora, setShowFlora] = useState<boolean>(true);
  const [showParticles, setShowParticles] = useState<boolean>(true);
  const [atmosphere, setAtmosphere] = useState<AtmosphereMode>('studio');
  const [muted, setMuted] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [bounceSignal, setBounceSignal] = useState<number>(0);
  const [tapCount, setTapCount] = useState<number>(0);

  const isLight = atmosphere === 'sky';
  const currentBiome = BIOMES[biomeId];
  const appTitle = import.meta.env.VITE_APP_TITLE || 'Voxel Grass Block Studio';

  useEffect(() => {
    document.title = appTitle;
  }, [appTitle]);

  useEffect(() => {
    soundEngine.muted = muted;
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        setResetSignal((n) => n + 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setBounceSignal((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectBiome = useCallback((id: BiomeId) => {
    setBiomeId(id);
    soundEngine.playUiSwitch();
  }, []);

  const handleNewSeed = useCallback(() => {
    const next = Math.floor(1000 + Math.random() * 9000);
    setSeed(next);
    soundEngine.playUiSwitch();
  }, []);

  const handleBlockTap = useCallback(() => {
    setTapCount((c) => c + 1);
  }, []);

  const handleExportHtml = useCallback(() => {
    const html = buildStandaloneHtml({
      biomeId,
      seed,
      autoRotate,
      floating,
      showFlora,
      showParticles,
      atmosphere,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grass-block-${biomeId}-${seed}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    soundEngine.playUiSwitch();
  }, [
    biomeId,
    seed,
    autoRotate,
    floating,
    showFlora,
    showParticles,
    atmosphere,
  ]);

  const dockSurface = isLight
    ? 'bg-white/92 border-slate-900/12 text-slate-800 shadow-[0_12px_32px_rgba(15,23,42,0.12)]'
    : 'bg-[#101620]/92 border-white/12 text-slate-100 shadow-[0_14px_36px_rgba(0,0,0,0.45)]';

  const btnInactive = isLight
    ? 'bg-slate-900/[0.04] hover:bg-slate-900/[0.09] text-slate-700 border-slate-900/10'
    : 'bg-white/[0.05] hover:bg-white/[0.11] text-slate-200 border-white/10';

  const btnActive = isLight
    ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
    : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45';

  const dividerColor = isLight ? 'bg-slate-900/12' : 'bg-white/12';

  return (
    <main
      className={`relative w-screen h-screen overflow-hidden select-none transition-colors duration-300 ${
        isLight ? 'bg-[#c5e1f5] text-slate-900' : 'bg-[#0c1118] text-slate-100'
      }`}
    >
      {/* Full-Bleed 3D Viewport */}
      <GrassBlockViewport
        biomeId={biomeId}
        seed={seed}
        autoRotate={autoRotate}
        floating={floating}
        showFlora={showFlora}
        showParticles={showParticles}
        atmosphere={atmosphere}
        resetSignal={resetSignal}
        bounceSignal={bounceSignal}
        onBlockTap={handleBlockTap}
      />

      {/* Top-Left Editorial Title & Quiet Metadata */}
      <header className="pointer-events-none fixed top-5 left-6 z-10 max-w-md">
        <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight leading-snug">
          {appTitle}
        </h1>
        <p
          className={`mt-0.5 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums ${
            isLight ? 'text-slate-700/85' : 'text-slate-300/75'
          }`}
        >
          <span>16×16 Procedural Voxel</span>
          <span aria-hidden="true">·</span>
          <span>Seed #{seed}</span>
          <span aria-hidden="true">·</span>
          <span>{currentBiome.name}</span>
          {tapCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{tapCount} taps</span>
            </>
          )}
        </p>
      </header>

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] transition-transform duration-300 ease-out ${
          dockCollapsed ? 'translate-y-[calc(100%+24px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Handle attached cleanly to top edge of dock */}
        <div className="flex justify-center mb-2">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 cursor-pointer ${dockSurface}`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        {/* Main Control Surface */}
        <section
          aria-label="Grass Block Controls"
          className={`rounded-2xl border px-3.5 py-3 transition-colors duration-200 ${dockSurface}`}
        >
          <div className="flex flex-col gap-2.5">
            {/* Row 1: Biome Presets & Primary Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Biome Presets"
              >
                {BIOME_LIST.map((biome) => {
                  const selected = biome.id === biomeId;
                  return (
                    <button
                      key={biome.id}
                      type="button"
                      onClick={() => handleSelectBiome(biome.id)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                        selected ? btnActive : btnInactive
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] border border-black/20 shrink-0"
                        style={{ backgroundColor: biome.swatch }}
                        aria-hidden="true"
                      />
                      <span>{biome.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleNewSeed}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${btnInactive}`}
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Seed</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  title="Download standalone single-file HTML"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${btnInactive}`}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export HTML</span>
                </button>
              </div>
            </div>

            <div className={`h-px w-full ${dividerColor}`} />

            {/* Row 2: Scene Toggles, Camera & Helper Hint */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAutoRotate((v) => !v);
                    soundEngine.playUiSwitch();
                  }}
                  aria-pressed={autoRotate}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    autoRotate ? btnActive : btnInactive
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Auto-Rotate</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFloating((v) => !v);
                    soundEngine.playUiSwitch();
                  }}
                  aria-pressed={floating}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    floating ? btnActive : btnInactive
                  }`}
                >
                  <Waves className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Float</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowFlora((v) => !v);
                    soundEngine.playUiSwitch();
                  }}
                  aria-pressed={showFlora}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    showFlora ? btnActive : btnInactive
                  }`}
                >
                  <Sprout className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Flora</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowParticles((v) => !v);
                    soundEngine.playUiSwitch();
                  }}
                  aria-pressed={showParticles}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    showParticles ? btnActive : btnInactive
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Fireflies</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAtmosphere((m) => (m === 'studio' ? 'sky' : 'studio'));
                    soundEngine.playUiSwitch();
                  }}
                  aria-pressed={isLight}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${btnInactive}`}
                >
                  {isLight ? (
                    <>
                      <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Daylight Sky</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Dark Studio</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`hidden md:inline text-[11px] mr-1.5 ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Click block to bounce · Drag to orbit
                </span>

                <button
                  type="button"
                  onClick={() => setResetSignal((n) => n + 1)}
                  title="Reset Camera (R)"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${btnInactive}`}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset View</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
                  aria-pressed={!muted}
                  title={muted ? 'Unmute Sound' : 'Mute Sound'}
                  className={`inline-flex items-center justify-center p-1.5 rounded-lg border text-xs font-medium transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400 ${btnInactive}`}
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
