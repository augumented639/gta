import React from 'react';
import { SaveData } from '../game/rules';
import { HudSnapshot } from '../game/world';

interface TitleScreenProps {
  onStartGame: () => void;
}

export const TitleScreenOverlay: React.FC<TitleScreenProps> = ({ onStartGame }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-12 bg-gradient-to-r from-[#090d16]/90 via-[#090d16]/50 to-transparent">
      {/* Asymmetric Left-Third Negative Space Lockup */}
      <div className="pointer-events-auto max-w-md mt-4 sm:mt-10">
        {/* Custom Inline SVG Art-Deco Title Emblem */}
        <svg
          viewBox="0 0 420 145"
          className="w-full max-w-[390px] h-auto drop-shadow-2xl"
          role="img"
          aria-label="NEON COAST emblem"
        >
          {/* Sunset Art-Deco Disc & Horizon Bars */}
          <circle cx="66" cy="70" r="48" fill="#f43f5e" />
          <rect x="16" y="76" width="100" height="4" fill="#090d16" />
          <rect x="16" y="86" width="100" height="6" fill="#090d16" />
          <rect x="16" y="98" width="100" height="8" fill="#090d16" />
          {/* Palm Silhouette */}
          <path
            d="M64 115 Q60 78 68 50 L73 50 Q67 78 71 115 Z"
            fill="#090d16"
          />
          <path
            d="M69 52 Q42 38 30 54 Q48 48 69 55 Z"
            fill="#090d16"
          />
          <path
            d="M69 50 Q50 24 34 32 Q54 34 69 52 Z"
            fill="#090d16"
          />
          <path
            d="M71 50 Q94 26 106 38 Q88 36 71 53 Z"
            fill="#090d16"
          />
          <path
            d="M71 53 Q98 44 108 60 Q90 52 71 56 Z"
            fill="#090d16"
          />
          {/* Geometric Frame Border */}
          <rect
            x="4"
            y="10"
            width="410"
            height="124"
            rx="10"
            fill="none"
            stroke="#06b6d4"
            strokeWidth="2.5"
          />
          {/* NEON COAST Display Lockup */}
          <text
            x="130"
            y="68"
            fill="#f8fafc"
            fontFamily="'Chakra Petch', sans-serif"
            fontWeight="700"
            fontStyle="italic"
            fontSize="44"
            letterSpacing="2"
          >
            NEON
          </text>
          <text
            x="130"
            y="110"
            fill="#06b6d4"
            fontFamily="'Chakra Petch', sans-serif"
            fontWeight="700"
            fontStyle="italic"
            fontSize="44"
            letterSpacing="3"
          >
            COAST
          </text>
        </svg>

        <p
          className="mt-4 text-sm sm:text-base text-slate-200 leading-relaxed"
          style={{ textWrap: 'balance' }}
        >
          Cruise sun-drenched Ocean Drive, drift twin-turbo coupes across Vice Bay Downtown, outsmart Coast Patrol, and run six high-stakes coastal contracts.
        </p>

        <div className="mt-7 flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartGame();
            }}
            className="px-7 py-3.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-['Chakra_Petch'] font-bold text-lg tracking-wide shadow-xl transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
          >
            Start Game
          </button>
        </div>
      </div>

      {/* Single flat borderless inline control-hint line in the bottom safe margin */}
      <div className="text-xs sm:text-sm font-mono text-slate-300 tracking-wide">
        WASD Drive / Move · Space Handbrake / Jump · Shift Boost / Run · E Enter Vehicle · F Interact · M Map · Esc Pause
      </div>
    </div>
  );
};

interface PauseModalProps {
  saveData: SaveData;
  timeOfDay: number;
  isRaining: boolean;
  onResume: () => void;
  onUpdateSettings: (nextSettings: SaveData['settings']) => void;
  onToggleDayNight: () => void;
  onToggleRain: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  saveData,
  timeOfDay,
  isRaining,
  onResume,
  onUpdateSettings,
  onToggleDayNight,
  onToggleRain,
  onReturnToTitle,
}) => {
  const { settings } = saveData;

  return (
    <div
      role="dialog"
      aria-label="Game Paused and Settings"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090d16]/90 p-4"
    >
      <div className="w-full max-w-md bg-[#0f172a] border border-cyan-500/40 rounded-xl shadow-2xl p-6">
        <h2 className="text-2xl font-bold font-['Chakra_Petch'] text-white">
          GAME PAUSED
        </h2>
        <p className="text-xs text-slate-400 font-mono mt-0.5">
          NEON COAST · SETTINGS & CONTROLS
        </p>

        {/* 3 Tabular-Nums Career Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <div className="p-2.5 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              CASH
            </div>
            <div className="text-base font-bold font-mono text-emerald-400 tabular-nums">
              ${saveData.money}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              CONTRACTS
            </div>
            <div className="text-base font-bold font-mono text-cyan-400 tabular-nums">
              {saveData.completedMissions.length}/6
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              GARAGE
            </div>
            <div className="text-base font-bold font-mono text-amber-400 tabular-nums">
              {saveData.ownedVehicles.length}/4
            </div>
          </div>
        </div>

        {/* Settings Controls */}
        <div className="mt-5 space-y-3.5 text-xs">
          <div className="flex items-center justify-between">
            <label htmlFor="volume-slider" className="text-slate-300 font-medium">
              Master Audio Volume ({Math.round(settings.volume * 100)}%)
            </label>
            <input
              id="volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  volume: parseFloat(e.target.value),
                })
              }
              className="w-36 accent-cyan-400"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-medium">Camera Distance [C]</span>
            <div className="flex gap-1 bg-slate-900 p-1 rounded">
              {(['close', 'far', 'top'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, cameraMode: m })
                  }
                  className={`px-2.5 py-1 rounded capitalize font-mono ${
                    settings.cameraMode === m
                      ? 'bg-cyan-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-medium">Atmosphere & Weather</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onToggleDayNight}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-mono"
              >
                {timeOfDay >= 20 || timeOfDay <= 5.5 ? 'Switch to Sunny' : 'Switch to Neon Night'}
              </button>
              <button
                type="button"
                onClick={onToggleRain}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-mono"
              >
                {isRaining ? 'Stop Rain' : 'Tropical Rain'}
              </button>
            </div>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
          >
            Resume Game [Esc]
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};

interface OutcomeModalProps {
  outcome: NonNullable<HudSnapshot['outcomeModal']>;
  onContinue: () => void;
}

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  outcome,
  onContinue,
}) => {
  const isVictory = outcome.type === 'victory';

  return (
    <div
      role="dialog"
      aria-label={outcome.title}
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090d16]/90 p-4"
    >
      <div className="w-full max-w-md bg-[#0f172a] border border-cyan-500/40 rounded-xl shadow-2xl p-6 text-center">
        <div
          className={`text-xs font-mono uppercase tracking-widest ${
            isVictory ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {outcome.missionTitle}
        </div>
        <h2 className="text-2xl font-bold font-['Chakra_Petch'] text-white mt-1">
          {outcome.title}
        </h2>
        <p className="text-xs text-slate-300 mt-1">{outcome.subtitle}</p>

        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <div className="p-3 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              REWARD
            </div>
            <div className="text-lg font-bold font-mono text-emerald-400 tabular-nums mt-0.5">
              +${outcome.reward}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              TIME
            </div>
            <div className="text-lg font-bold font-mono text-cyan-400 tabular-nums mt-0.5">
              {outcome.clearTime}s
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-900 border border-white/10">
            <div className="text-[10px] font-mono text-slate-400 uppercase">
              CLEARED
            </div>
            <div className="text-lg font-bold font-mono text-amber-400 tabular-nums mt-0.5">
              {outcome.completedCount}/6
            </div>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onContinue();
          }}
          className="mt-6 w-full py-3 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-['Chakra_Petch'] font-bold text-sm tracking-wide"
        >
          {isVictory ? 'Continue Cruising' : 'Try Again'}
        </button>
      </div>
    </div>
  );
};
