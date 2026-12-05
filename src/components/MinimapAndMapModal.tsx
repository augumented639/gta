import React, { useEffect, useRef } from 'react';
import { MISSIONS, WORLD_BOUNDS } from '../game/rules';
import { HudSnapshot } from '../game/world';

interface MinimapProps {
  hud: HudSnapshot;
  onOpenFullMap: () => void;
}

export const RotatingMinimap: React.FC<MinimapProps> = ({ hud, onOpenFullMap }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const half = size / 2;
    const scale = 1.15; // pixels per world meter

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    // Circular radar clip
    ctx.beginPath();
    ctx.arc(half, half, half - 3, 0, Math.PI * 2);
    ctx.clip();

    // Radar background
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, size, size);

    // Rotate around player heading so player's forward is always UP on minimap
    ctx.translate(half, half);
    ctx.rotate(hud.playerHeading);
    ctx.scale(scale, scale);
    ctx.translate(-hud.playerX, -hud.playerZ);

    // 1. Gator Bayou Park & Lagoon
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(-135, -130, 90, 260);
    ctx.fillStyle = '#0891b2';
    ctx.beginPath();
    ctx.arc(
      WORLD_BOUNDS.bayouCenter.x,
      WORLD_BOUNDS.bayouCenter.z,
      WORLD_BOUNDS.bayouCenter.radius,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 2. Sandy Beach & East Ocean
    ctx.fillStyle = '#d97706';
    ctx.fillRect(50, -135, 28, 270);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(78, -135, 80, 270);

    // 3. Road Grid
    ctx.fillStyle = '#334155';
    for (const rx of [-36, 0, 36]) {
      ctx.fillRect(rx - 5, -110, 10, 220);
    }
    for (const rz of [-60, -20, 24, 60]) {
      ctx.fillRect(-90, rz - 5, 160, 10);
    }

    // 4. Neon Customs Garage Icon
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(
      WORLD_BOUNDS.garagePos.x - 4,
      WORLD_BOUNDS.garagePos.z - 4,
      8,
      8,
    );

    // 5. Mission Start Pins (when no mission active)
    if (!hud.activeMission) {
      for (const m of MISSIONS) {
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(m.startPos.x, m.startPos.z, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Active Mission Target Waypoint + Guide Line
    if (hud.targetWaypoint) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hud.playerX, hud.playerZ);
      ctx.lineTo(hud.targetWaypoint.x, hud.targetWaypoint.z);
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(hud.targetWaypoint.x, hud.targetWaypoint.z, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Player Center Arrow (always pointing up in center of minimap)
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Outer ring border
    ctx.strokeStyle = hud.heatStars > 0 ? '#f43f5e' : '#06b6d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [
    hud.playerX,
    hud.playerZ,
    hud.playerHeading,
    hud.activeMission,
    hud.targetWaypoint,
    hud.heatStars,
  ]);

  const hours = Math.floor(hud.timeOfDay);
  const mins = Math.floor((hud.timeOfDay - hours) * 60);
  const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  return (
    <div className="pointer-events-auto flex items-start gap-3">
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenFullMap();
        }}
        aria-label="Open Full City Map (M)"
        className="relative group rounded-full p-0.5 bg-[#090d16]/90 shadow-lg border border-cyan-500/30 hover:border-cyan-400 transition-transform active:scale-95"
      >
        <canvas
          ref={canvasRef}
          width={148}
          height={148}
          data-testid="minimap-canvas"
          className="block rounded-full w-[132px] h-[132px] sm:w-[148px] sm:h-[148px]"
        />
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-[#090d16]/95 text-cyan-300 text-[10px] font-mono tracking-wider px-2 py-0.5 rounded border border-cyan-500/30">
          MAP [M]
        </span>
      </button>

      <div className="bg-[#090d16]/90 border border-white/15 rounded-lg px-3.5 py-2.5 shadow-lg">
        <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
          DISTRICT · {timeStr} {hud.isRaining ? '· RAIN' : '· CLEAR'}
        </div>
        <div
          data-testid="hud-district"
          className="text-sm sm:text-base font-bold tracking-tight text-white font-['Chakra_Petch']"
        >
          {hud.district}
        </div>
        <div className="text-xs text-slate-300 mt-0.5 font-mono tabular-nums">
          POS {Math.round(hud.playerX)}, {Math.round(hud.playerZ)}
        </div>
      </div>
    </div>
  );
};

interface FullMapModalProps {
  hud: HudSnapshot;
  completedMissions: string[];
  onClose: () => void;
  onStartMission: (missionId: string) => void;
}

export const FullMapModal: React.FC<FullMapModalProps> = ({
  hud,
  completedMissions,
  onClose,
  onStartMission,
}) => {
  // Convert world coords (-135..135) to percentage (0..100%)
  const toPct = (val: number) => ((val + 135) / 270) * 100;

  return (
    <div
      role="dialog"
      aria-label="Neon Coast Full City Map"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090d16]/90 p-4"
    >
      <div className="w-full max-w-4xl bg-[#0f172a] border border-cyan-500/40 rounded-xl shadow-2xl overflow-hidden flex flex-col md:flex-row">
        {/* Interactive Map Viewport */}
        <div className="relative flex-1 aspect-square max-h-[520px] bg-[#090d16] overflow-hidden border-b md:border-b-0 md:border-r border-white/10">
          {/* Bayou Park */}
          <div
            className="absolute bg-emerald-950/80 border-r border-emerald-500/30"
            style={{ left: '0%', top: '0%', width: '33%', height: '100%' }}
          />
          {/* East Beach & Ocean */}
          <div
            className="absolute bg-amber-500/20"
            style={{ left: '68%', top: '0%', width: '11%', height: '100%' }}
          />
          <div
            className="absolute bg-sky-900/70 border-l border-cyan-400/40"
            style={{ left: '79%', top: '0%', width: '21%', height: '100%' }}
          />

          {/* Road Network Lines */}
          {[-36, 0, 36].map((rx) => (
            <div
              key={`rx-${rx}`}
              className="absolute bg-slate-700/80"
              style={{
                left: `${toPct(rx) - 1.5}%`,
                top: '8%',
                width: '3%',
                height: '84%',
              }}
            />
          ))}
          {[-60, -20, 24, 60].map((rz) => (
            <div
              key={`rz-${rz}`}
              className="absolute bg-slate-700/80"
              style={{
                left: '15%',
                top: `${toPct(rz) - 1.5}%`,
                width: '64%',
                height: '3%',
              }}
            />
          ))}

          {/* District Labels */}
          <span className="absolute top-6 left-[42%] text-xs font-mono uppercase tracking-widest text-cyan-300/80">
            Vice Bay Downtown
          </span>
          <span className="absolute top-1/3 right-4 text-xs font-mono uppercase tracking-widest text-amber-300/90">
            Ocean Boardwalk
          </span>
          <span className="absolute bottom-8 right-6 text-xs font-mono uppercase tracking-widest text-sky-300/90">
            Sunset Marina
          </span>
          <span className="absolute top-1/2 left-4 text-xs font-mono uppercase tracking-widest text-emerald-300/90">
            Gator Bayou Park
          </span>

          {/* Neon Customs Garage Pin */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono font-bold shadow"
            style={{
              left: `${toPct(WORLD_BOUNDS.garagePos.x)}%`,
              top: `${toPct(WORLD_BOUNDS.garagePos.z)}%`,
            }}
          >
            GARAGE
          </div>

          {/* Mission Pins */}
          {MISSIONS.map((m) => {
            const done = completedMissions.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onStartMission(m.id);
                  onClose();
                }}
                style={{
                  left: `${toPct(m.startPos.x)}%`,
                  top: `${toPct(m.startPos.z)}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded text-[11px] font-mono font-bold border transition-transform hover:scale-110 ${
                  done
                    ? 'bg-emerald-900/90 text-emerald-200 border-emerald-400'
                    : 'bg-cyan-950/95 text-cyan-200 border-cyan-400'
                }`}
              >
                {m.title}
              </button>
            );
          })}

          {/* Player Marker */}
          <div
            style={{
              left: `${toPct(hud.playerX)}%`,
              top: `${toPct(hud.playerZ)}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-cyan-400 shadow-lg"
            title="Your Position"
          />
        </div>

        {/* Sidebar Legend & Fast Mission Launch */}
        <div className="w-full md:w-80 p-5 flex flex-col justify-between bg-[#0f172a]">
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-lg font-bold font-['Chakra_Petch'] text-white">
                  NEON COAST GPS MAP
                </h2>
                <p className="text-xs text-slate-400">
                  Click any contract marker to launch mission
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-white"
              >
                Close [M]
              </button>
            </div>

            <div className="mt-4 space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {MISSIONS.map((m) => {
                const isDone = completedMissions.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-lg bg-slate-900/90 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>{m.title}</span>
                        {isDone && (
                          <span className="text-[10px] font-mono text-emerald-400">
                            · CLEARED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {m.district} · +${m.reward} · {m.timeLimit}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onStartMission(m.id);
                        onClose();
                      }}
                      className="px-2.5 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0"
                    >
                      Start
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 text-xs text-slate-400 font-mono">
            GARAGE AT (18, 22) · Respray paint or hide inside the bay to clear Coast Patrol attention stars.
          </div>
        </div>
      </div>
    </div>
  );
};
