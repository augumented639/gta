/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  loadSaveData,
  saveGameData,
  SaveData,
  VehicleType,
} from './game/rules';
import { NeonCoastWorld, HudSnapshot } from './game/world';
import { RADIO_STATIONS } from './game/audio';
import {
  RotatingMinimap,
  FullMapModal,
} from './components/MinimapAndMapModal';
import {
  GarageShopModal,
  ContractsModal,
} from './components/ShopAndContractsModal';
import {
  TitleScreenOverlay,
  PauseModal,
  OutcomeModal,
} from './components/TitleAndStatusModals';

const INITIAL_HUD: HudSnapshot = {
  gameState: 'title',
  money: 500,
  speedMph: 0,
  isDriving: false,
  activeVehicleName: 'On Foot',
  activeVehicleType: null,
  nearVehicleName: 'Breeze Coupe',
  nearMissionId: null,
  nearMissionTitle: null,
  inGarage: false,
  isSwimming: false,
  district: 'Starlight Customs Plaza',
  heatStars: 0,
  heatPoints: 0,
  bustedProgress: 0,
  activeMission: null,
  outcomeModal: null,
  playerX: 0,
  playerZ: 18,
  playerHeading: 0,
  targetWaypoint: null,
  timeOfDay: 16.5,
  isRaining: false,
  radioStationIdx: 0,
  tutorialStep: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<NeonCoastWorld | null>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    money: loadSaveData().money,
  }));

  const [showFullMap, setShowFullMap] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showContracts, setShowContracts] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Detect touch support and initialize 3D World once
  useEffect(() => {
    const hasTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    setIsTouchDevice(hasTouch);

    if (!canvasMountRef.current) return;
    const initialSave = loadSaveData();

    const world = new NeonCoastWorld(
      canvasMountRef.current,
      initialSave,
      (snap) => {
        setHud(snap);
        setSaveData({ ...world.saveData });
        saveGameData(world.saveData);
      },
    );
    worldRef.current = world;

    // Support ?autostart=1 to jump directly to playing state
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      world.startGame();
    }

    return () => {
      world.dispose();
      worldRef.current = null;
    };
  }, []);

  // Keyboard shortcuts for Map [M], Shop [G], Contracts [J], Mute [V]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.gameState !== 'playing') return;
      if (e.code === 'KeyM') {
        e.preventDefault();
        setShowFullMap((v) => !v);
        setShowShop(false);
        setShowContracts(false);
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        setShowShop((v) => !v);
        setShowFullMap(false);
        setShowContracts(false);
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        setShowContracts((v) => !v);
        setShowFullMap(false);
        setShowShop(false);
      } else if (e.code === 'KeyV') {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleUpdateSave = (
    nextSave: SaveData,
    spawnVehicleType?: VehicleType,
  ) => {
    setSaveData(nextSave);
    saveGameData(nextSave);
    worldRef.current?.applySaveCustomization(nextSave, spawnVehicleType);
  };

  const handleToggleMute = () => {
    const nextMuted = !saveData.settings.muted;
    const nextSave: SaveData = {
      ...saveData,
      settings: {
        ...saveData.settings,
        muted: nextMuted,
      },
    };
    handleUpdateSave(nextSave);
  };

  const tutorialMessages: Record<number, string> = {
    0: 'TUTORIAL 1/3 · Walk next to a parked car (Breeze Coupe or Vice GT) and press [E] to get in.',
    1: 'TUTORIAL 2/3 · Hold [W] to accelerate, [A/D] to steer, [Space] to drift, and [R] to switch radio stations.',
    2: 'TUTORIAL 3/3 · Drive into any glowing cyan/pink beacon or open Contracts [J] to start a mission!',
  };

  const currentStation = RADIO_STATIONS[hud.radioStationIdx] ?? RADIO_STATIONS[0];

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090d16] font-['Plus_Jakarta_Sans']">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {/* Soft Vignette Perimeter Frame (pointer-events-none, no backdrop-filter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          boxShadow:
            hud.heatStars > 0
              ? 'inset 0 0 90px rgba(244, 63, 94, 0.28)'
              : 'inset 0 0 80px rgba(9, 13, 22, 0.55)',
        }}
      />

      {/* 1. TITLE SCREEN */}
      {hud.gameState === 'title' && (
        <TitleScreenOverlay
          onStartGame={() => worldRef.current?.startGame()}
        />
      )}

      {/* 2. ACTIVE PLAYING PERIMETER HUD (>= 85% unobstructed playfield) */}
      {hud.gameState !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
          {/* TOP ROW: Top-Left Minimap | Top-Center Objective/Interaction | Top-Right Cash, Heat & Utility Buttons */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left Cluster: Rotating Minimap & District */}
            <RotatingMinimap
              hud={hud}
              onOpenFullMap={() => {
                setShowFullMap(true);
                setShowShop(false);
                setShowContracts(false);
              }}
            />

            {/* Top-Center Cluster: Active Mission Objective, Context Prompts & Tutorial */}
            <div className="flex flex-col items-center gap-2 max-w-md">
              {hud.activeMission ? (
                <div
                  data-testid="active-mission-banner"
                  className="pointer-events-auto bg-[#090d16]/92 border border-emerald-400/50 rounded-lg px-4 py-2.5 shadow-xl text-center"
                >
                  <div className="flex items-center justify-center gap-3 text-xs font-mono">
                    <span className="text-emerald-400 font-bold uppercase tracking-wider">
                      {hud.activeMission.title}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <span className="text-cyan-300 font-bold tabular-nums">
                      {hud.activeMission.id === 'mission_chase'
                        ? `HITS ${hud.activeMission.chaseHits}/3`
                        : `CHECKPOINT ${hud.activeMission.waypointIndex}/${hud.activeMission.totalWaypoints}`}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <span
                      data-testid="mission-timer"
                      className="text-amber-400 font-bold tabular-nums"
                    >
                      {hud.activeMission.timeLeft}s
                    </span>
                  </div>
                  <div className="text-xs text-slate-200 mt-1">
                    {hud.activeMission.description}
                  </div>
                </div>
              ) : (
                hud.tutorialStep < 3 && (
                  <div className="bg-[#090d16]/90 border border-cyan-500/35 rounded-lg px-3.5 py-2 shadow-lg text-xs text-cyan-200 font-mono text-center">
                    {tutorialMessages[hud.tutorialStep]}
                  </div>
                )
              )}

              {/* Context Interaction Prompts (Enter Vehicle / Start Mission / Garage) */}
              {!hud.isDriving && hud.nearVehicleName && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    worldRef.current?.triggerOneShotAction('enterExit');
                  }}
                  className="pointer-events-auto px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs font-mono shadow-lg transition-transform active:scale-95"
                >
                  Press [E] to Enter {hud.nearVehicleName}
                </button>
              )}

              {hud.nearMissionId && !hud.activeMission && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    worldRef.current?.startMissionById(hud.nearMissionId!);
                  }}
                  className="pointer-events-auto px-4 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs font-mono shadow-lg transition-transform active:scale-95"
                >
                  Press [F] to Start Contract: {hud.nearMissionTitle}
                </button>
              )}

              {hud.inGarage && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowShop(true);
                  }}
                  className="pointer-events-auto px-4 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs font-mono shadow-lg"
                >
                  NEON CUSTOMS BAY · Heat Cleared & Repaired · Open Shop [G]
                </button>
              )}
            </div>

            {/* Top-Right Cluster: Heat Attention Stars, Cash Counter & Compact Utility Controls */}
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex items-center gap-3 bg-[#090d16]/92 border border-white/15 rounded-lg px-3.5 py-2 shadow-lg">
                {/* 1-5 Attention Heat Stars (Custom Code-Authored SVGs) */}
                <div className="flex flex-col items-end">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                    ATTENTION
                  </span>
                  <div
                    data-testid="hud-heat-stars"
                    aria-label={`Attention Level ${hud.heatStars} of 5 stars`}
                    className="flex items-center gap-1 mt-0.5"
                  >
                    {[1, 2, 3, 4, 5].map((starIdx) => {
                      const active = hud.heatStars >= starIdx;
                      return (
                        <svg
                          key={starIdx}
                          viewBox="0 0 24 24"
                          className="w-4 h-4"
                        >
                          <path
                            d="M12 2L14.9 8.6L22 9.3L16.5 14L18.2 21L12 17.3L5.8 21L7.5 14L2 9.3L9.1 8.6L12 2Z"
                            fill={active ? '#f43f5e' : '#1e293b'}
                            stroke={active ? '#fda4af' : '#475569'}
                            strokeWidth="1.8"
                          />
                        </svg>
                      );
                    })}
                  </div>
                </div>

                <div className="h-7 w-px bg-white/15" />

                {/* Cash Counter (Hero 2.5:1 scale + tabular-nums) */}
                <div className="text-right">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                    CASH
                  </div>
                  <div
                    data-testid="hud-money"
                    className="text-xl sm:text-2xl font-bold font-mono text-emerald-400 tabular-nums leading-none"
                  >
                    ${hud.money}
                  </div>
                </div>
              </div>

              {/* Busted Warning Bar when Patrol is pinning player */}
              {hud.bustedProgress > 0.05 && (
                <div className="w-full bg-[#090d16]/95 border border-rose-500 rounded px-2.5 py-1">
                  <div className="text-[10px] font-mono text-rose-400 font-bold uppercase flex justify-between">
                    <span>PATROL PULLING OVER</span>
                    <span>{Math.round(hud.bustedProgress * 100)}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden mt-1">
                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${hud.bustedProgress * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Compact Utility Action Bar */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowContracts((v) => !v);
                    setShowShop(false);
                    setShowFullMap(false);
                  }}
                  aria-label="Open Mission Contracts (J)"
                  className="px-2.5 py-1.5 rounded bg-[#090d16]/90 hover:bg-slate-800 border border-cyan-500/35 text-xs font-mono text-cyan-300 font-bold shadow"
                >
                  Contracts [J]
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowShop((v) => !v);
                    setShowContracts(false);
                    setShowFullMap(false);
                  }}
                  aria-label="Open Garage and Boutique Shop (G)"
                  className="px-2.5 py-1.5 rounded bg-[#090d16]/90 hover:bg-slate-800 border border-amber-500/35 text-xs font-mono text-amber-300 font-bold shadow"
                >
                  Shop [G]
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMute();
                  }}
                  aria-label={
                    saveData.settings.muted ? 'Unmute Audio (V)' : 'Mute Audio (V)'
                  }
                  className="px-2.5 py-1.5 rounded bg-[#090d16]/90 hover:bg-slate-800 border border-white/15 text-xs font-mono text-slate-200 shadow"
                >
                  {saveData.settings.muted ? 'Muted' : 'Audio On'}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    worldRef.current?.togglePause();
                  }}
                  aria-label="Pause Game (Esc)"
                  className="px-2.5 py-1.5 rounded bg-[#090d16]/90 hover:bg-slate-800 border border-white/15 text-xs font-mono text-slate-200 shadow"
                >
                  Pause [Esc]
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: Collapsible Bottom Control & Vehicle Speedometer / Radio Dock */}
          <div className="flex flex-col items-center">
            <div className="pointer-events-auto flex flex-col items-center">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setHudCollapsed((c) => !c);
                }}
                aria-label={hudCollapsed ? 'Show Controls Dock' : 'Hide Controls Dock'}
                className="px-3 py-0.5 rounded-t-md bg-[#090d16]/90 border border-b-0 border-white/15 text-[10px] font-mono text-slate-300 hover:text-white"
              >
                {hudCollapsed ? '▴ Show Dashboard' : '▾ Hide Dashboard'}
              </button>

              {!hudCollapsed && (
                <div className="bg-[#090d16]/92 border border-cyan-500/35 rounded-xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-4 sm:gap-6 max-w-[94vw]">
                  {/* Speedometer & Active Mode */}
                  <div className="flex items-center gap-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        SPEED (MPH)
                      </div>
                      <div
                        data-testid="hud-speed"
                        className="text-2xl sm:text-3xl font-bold font-['Chakra_Petch'] text-cyan-400 tabular-nums leading-none"
                      >
                        {hud.speedMph}
                      </div>
                    </div>
                    <div className="border-l border-white/15 pl-3">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        MODE
                      </div>
                      <div
                        data-testid="hud-vehicle-name"
                        className="text-xs sm:text-sm font-bold text-white whitespace-nowrap"
                      >
                        {hud.isSwimming ? 'Swimming' : hud.activeVehicleName}
                      </div>
                    </div>
                  </div>

                  {/* Radio Station Switcher (active while driving) */}
                  {hud.isDriving && (
                    <div className="flex items-center gap-2.5 border-l border-white/15 pl-4">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-widest text-rose-400">
                          RADIO · {currentStation.frequency}
                        </div>
                        <div
                          data-testid="hud-radio-station"
                          className="text-xs sm:text-sm font-bold text-white whitespace-nowrap"
                        >
                          {currentStation.name}{' '}
                          <span className="text-slate-400 font-normal text-xs">
                            · {currentStation.genre}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          worldRef.current?.cycleRadioStation();
                        }}
                        aria-label="Next Radio Station (R)"
                        className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-cyan-300 whitespace-nowrap"
                      >
                        Tune [R]
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          worldRef.current?.triggerOneShotAction('horn');
                        }}
                        aria-label="Sound Vehicle Horn (H)"
                        className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-amber-300 whitespace-nowrap"
                      >
                        Horn [H]
                      </button>
                    </div>
                  )}

                  {/* Quick Enter/Exit & Camera View Buttons */}
                  <div className="flex items-center gap-2 border-l border-white/15 pl-4">
                    {(hud.isDriving || hud.nearVehicleName) && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          worldRef.current?.triggerOneShotAction('enterExit');
                        }}
                        className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs font-mono whitespace-nowrap"
                      >
                        {hud.isDriving ? 'Exit Vehicle [E]' : 'Enter Vehicle [E]'}
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        worldRef.current?.triggerOneShotAction('camera');
                      }}
                      className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 whitespace-nowrap"
                    >
                      Cam [C]
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Virtual Touch Controls (auto-shown on touch devices) */}
            {isTouchDevice && (
              <div className="pointer-events-auto w-full flex items-end justify-between mt-3 px-2">
                {/* Left Virtual D-Pad / Steering */}
                <div className="grid grid-cols-3 gap-1.5 w-36">
                  <div />
                  <button
                    type="button"
                    onTouchStart={() =>
                      worldRef.current?.setMobileInput({ moveY: 1 })
                    }
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ moveY: 0 })
                    }
                    className="h-11 rounded-lg bg-slate-900/90 border border-cyan-500/40 text-white font-mono text-xs font-bold"
                  >
                    GAS
                  </button>
                  <div />
                  <button
                    type="button"
                    onTouchStart={() =>
                      worldRef.current?.setMobileInput({ moveX: -1 })
                    }
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ moveX: 0 })
                    }
                    className="h-11 rounded-lg bg-slate-900/90 border border-cyan-500/40 text-white font-mono text-xs font-bold"
                  >
                    L
                  </button>
                  <button
                    type="button"
                    onTouchStart={() =>
                      worldRef.current?.setMobileInput({ moveY: -1 })
                    }
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ moveY: 0 })
                    }
                    className="h-11 rounded-lg bg-slate-900/90 border border-cyan-500/40 text-white font-mono text-xs font-bold"
                  >
                    REV
                  </button>
                  <button
                    type="button"
                    onTouchStart={() =>
                      worldRef.current?.setMobileInput({ moveX: 1 })
                    }
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ moveX: 0 })
                    }
                    className="h-11 rounded-lg bg-slate-900/90 border border-cyan-500/40 text-white font-mono text-xs font-bold"
                  >
                    R
                  </button>
                </div>

                {/* Right Action Buttons */}
                <div className="flex flex-wrap gap-2 justify-end max-w-[180px]">
                  <button
                    type="button"
                    onTouchStart={() => {
                      worldRef.current?.setMobileInput({ handbrake: true });
                      worldRef.current?.triggerOneShotAction('jump');
                    }}
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ handbrake: false })
                    }
                    className="px-3.5 py-2.5 rounded-lg bg-rose-600/90 text-white font-mono text-xs font-bold"
                  >
                    {hud.isDriving ? 'DRIFT' : 'JUMP'}
                  </button>
                  <button
                    type="button"
                    onTouchStart={() =>
                      worldRef.current?.setMobileInput({ boost: true })
                    }
                    onTouchEnd={() =>
                      worldRef.current?.setMobileInput({ boost: false })
                    }
                    className="px-3.5 py-2.5 rounded-lg bg-amber-500/90 text-slate-950 font-mono text-xs font-bold"
                  >
                    BOOST
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      worldRef.current?.triggerOneShotAction('enterExit')
                    }
                    className="px-3.5 py-2.5 rounded-lg bg-cyan-500/90 text-slate-950 font-mono text-xs font-bold"
                  >
                    CAR [E]
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. FULL MAP MODAL [M] */}
      {showFullMap && (
        <FullMapModal
          hud={hud}
          completedMissions={saveData.completedMissions}
          onClose={() => setShowFullMap(false)}
          onStartMission={(id) => worldRef.current?.startMissionById(id)}
        />
      )}

      {/* 4. GARAGE & BOUTIQUE SHOP MODAL [G] */}
      {showShop && (
        <GarageShopModal
          saveData={saveData}
          onUpdateSave={handleUpdateSave}
          onClose={() => setShowShop(false)}
        />
      )}

      {/* 5. CONTRACTS DISPATCHER MODAL [J] */}
      {showContracts && (
        <ContractsModal
          completedMissions={saveData.completedMissions}
          onStartMission={(id) => worldRef.current?.startMissionById(id)}
          onClose={() => setShowContracts(false)}
        />
      )}

      {/* 6. PAUSE & SETTINGS MODAL [Esc] */}
      {hud.gameState === 'paused' && (
        <PauseModal
          saveData={saveData}
          timeOfDay={hud.timeOfDay}
          isRaining={hud.isRaining}
          onResume={() => worldRef.current?.togglePause()}
          onUpdateSettings={(nextSettings) =>
            handleUpdateSave({ ...saveData, settings: nextSettings })
          }
          onToggleDayNight={() => worldRef.current?.toggleDayNight()}
          onToggleRain={() => worldRef.current?.toggleRain()}
          onReturnToTitle={() => worldRef.current?.returnToTitle()}
        />
      )}

      {/* 7. VICTORY / DEFEAT OUTCOME MODAL */}
      {hud.gameState === 'gameover' && hud.outcomeModal && (
        <OutcomeModal
          outcome={hud.outcomeModal}
          onContinue={() => worldRef.current?.restartOrDismissOutcome()}
        />
      )}
    </main>
  );
}
