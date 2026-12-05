import React, { useState } from 'react';
import {
  SHOP_ITEMS,
  MISSIONS,
  VEHICLE_SPECS,
  SaveData,
  ShopItem,
  VehicleType,
  purchaseShopItem,
} from '../game/rules';

interface ShopModalProps {
  saveData: SaveData;
  onUpdateSave: (nextSave: SaveData, spawnVehicleType?: VehicleType) => void;
  onClose: () => void;
}

export const GarageShopModal: React.FC<ShopModalProps> = ({
  saveData,
  onUpdateSave,
  onClose,
}) => {
  const [tab, setTab] = useState<'car' | 'paint' | 'clothing'>('car');
  const [feedback, setFeedback] = useState<string | null>(null);

  const items = SHOP_ITEMS.filter((i) => i.category === tab);

  const handleBuyOrEquip = (item: ShopItem) => {
    const res = purchaseShopItem(saveData, item);
    if (!res.success) {
      setFeedback(res.reason || 'Not enough cash!');
      return;
    }
    const spawnCar =
      item.category === 'car' ? (item.value as VehicleType) : undefined;
    onUpdateSave(res.nextSave, spawnCar);
    setFeedback(
      item.category === 'car'
        ? `${item.name} delivered right beside you!`
        : `${item.name} applied & Coast Patrol attention cleared!`,
    );
  };

  return (
    <div
      role="dialog"
      aria-label="Neon Customs Garage and Boutique Shop"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090d16]/90 p-4"
    >
      <div className="w-full max-w-2xl bg-[#0f172a] border border-cyan-500/40 rounded-xl shadow-2xl p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-xl font-bold font-['Chakra_Petch'] text-white">
              NEON CUSTOMS GARAGE & BOUTIQUE
            </h2>
            <p className="text-xs text-slate-400">
              Buy rides, respray metallic finishes, and equip coastal threads
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] font-mono uppercase text-slate-400">
                AVAILABLE CASH
              </div>
              <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums">
                ${saveData.money}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-white"
            >
              Close [G]
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 mt-4 bg-slate-900 p-1 rounded-lg">
          {(
            [
              { id: 'car', label: 'Vehicles (4)' },
              { id: 'paint', label: 'Paint Finishes (5)' },
              { id: 'clothing', label: 'Outfits (4)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setFeedback(null);
              }}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="mt-3 px-3.5 py-2 rounded bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-xs font-mono">
            {feedback}
          </div>
        )}

        {/* Shop Item Grid */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
          {items.map((item) => {
            const isOwned =
              (item.category === 'car' &&
                saveData.ownedVehicles.includes(item.value as VehicleType)) ||
              (item.category === 'paint' &&
                saveData.ownedPaints.includes(item.value)) ||
              (item.category === 'clothing' &&
                saveData.ownedClothing.includes(item.value));

            const isEquipped =
              (item.category === 'paint' &&
                saveData.activePaint === item.value) ||
              (item.category === 'clothing' &&
                saveData.activeClothing === item.value);

            const spec =
              item.category === 'car'
                ? VEHICLE_SPECS[item.value as VehicleType]
                : null;

            return (
              <div
                key={item.id}
                className="p-3.5 rounded-lg bg-slate-900/90 border border-white/10 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      {(item.category === 'paint' ||
                        item.category === 'clothing') && (
                        <span
                          className="inline-block w-3.5 h-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: item.value }}
                        />
                      )}
                      <span>{item.name}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {item.description}
                    </div>
                    {spec && (
                      <div className="text-[11px] font-mono text-cyan-300 mt-1 tabular-nums">
                        Top Speed {Math.round(spec.maxSpeed * 2.24)} MPH · Accel{' '}
                        {spec.acceleration}
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-mono font-bold text-amber-400 tabular-nums">
                    {isOwned ? 'OWNED' : `$${item.price}`}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleBuyOrEquip(item)}
                  className={`w-full py-2 px-3 rounded text-xs font-bold transition-colors ${
                    isEquipped
                      ? 'bg-emerald-600 text-white'
                      : isOwned
                        ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                        : saveData.money >= item.price
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isEquipped
                    ? 'Equipped'
                    : isOwned
                      ? item.category === 'car'
                        ? 'Spawn Beside Player'
                        : 'Apply Finish'
                      : `Buy ($${item.price})`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface ContractsModalProps {
  completedMissions: string[];
  onStartMission: (missionId: string) => void;
  onClose: () => void;
}

export const ContractsModal: React.FC<ContractsModalProps> = ({
  completedMissions,
  onStartMission,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-label="Vice Bay Mission Contracts"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090d16]/90 p-4"
    >
      <div className="w-full max-w-2xl bg-[#0f172a] border border-cyan-500/40 rounded-xl shadow-2xl p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-xl font-bold font-['Chakra_Petch'] text-white">
              VICE BAY CONTRACTS BOARD ({completedMissions.length}/6 CLEARED)
            </h2>
            <p className="text-xs text-slate-400">
              Launch any of the 6 coastal jobs directly or drive into their glowing beacons
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-white"
          >
            Close [J]
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
          {MISSIONS.map((m, idx) => {
            const cleared = completedMissions.includes(m.id);
            return (
              <div
                key={m.id}
                className="p-3.5 rounded-lg bg-slate-900/90 border border-white/10 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-cyan-400">
                    <span>
                      0{idx + 1} · {m.type.toUpperCase()}
                    </span>
                    <span className="text-emerald-400 font-bold tabular-nums">
                      +${m.reward}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white mt-0.5">
                    {m.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    {m.description}
                  </p>
                  <div className="text-[11px] font-mono text-slate-400 mt-1.5 tabular-nums">
                    {m.district} · Time Limit {m.timeLimit}s
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onStartMission(m.id);
                    onClose();
                  }}
                  className="w-full py-2 px-3 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors"
                >
                  {cleared ? 'Replay Contract' : 'Start Contract'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
