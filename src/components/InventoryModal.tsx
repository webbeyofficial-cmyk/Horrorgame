import React, { useState } from 'react';
import {
  BatteryCharging,
  BookOpen,
  Cross,
  Flame,
  Wine,
  X,
} from 'lucide-react';
import { TOWN_LORE_NOTES } from '../game/lore';
import { GameHudSnapshot } from '../game/types';

interface InventoryModalProps {
  hud: GameHudSnapshot;
  onCloseInventory: () => void;
  onCloseNote: () => void;
  onOpenNote: (noteId: string) => void;
  onUseBandage: () => void;
  onUseBattery: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  onCloseInventory,
  onCloseNote,
  onOpenNote,
  onUseBandage,
  onUseBattery,
}) => {
  const [tab, setTab] = useState<'gear' | 'notes'>('gear');

  // Standalone Note Reader Sheet
  if (hud.activeNote) {
    return (
      <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[#06090f]/86 p-3 sm:p-5">
        <div className="w-full max-w-md rounded-2xl border border-[#d6c9ad]/25 bg-[#12100d] text-[#e6dfd1] overflow-hidden">
          <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mt-2.5 sm:hidden" />

          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-white/10">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#b39d76]">
                {hud.activeNote.location} · {hud.activeNote.date}
              </div>
              <h2
                className="text-lg font-semibold tracking-wide text-[#f2ece0] mt-0.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.activeNote.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onCloseNote}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#b5aa98] hover:text-white bg-[#1e1a15] border border-white/12 cursor-pointer shrink-0"
              aria-label="Close note"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="px-5 py-4 max-h-[52vh] overflow-y-auto">
            <p className="text-sm leading-7 text-[#d8d0c1] whitespace-pre-line">
              {hud.activeNote.body}
            </p>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5 border-t border-white/10 bg-[#0d0c09]">
            <span className="font-mono text-[11px] text-[#8f8574] tabular-nums">
              Notes {hud.collectedNotes.length}/{TOWN_LORE_NOTES.length}
            </span>
            <button
              type="button"
              onClick={onCloseNote}
              className="px-5 h-11 rounded-xl text-xs font-semibold tracking-wide text-[#06090f] bg-[#edf1f7] active:scale-95 transition-transform cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!hud.inventoryOpen) return null;

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-[#06090f]/82 p-3 sm:p-5">
      <div className="w-full max-w-lg max-h-[84vh] flex flex-col rounded-2xl border border-white/15 bg-[#0a0f18] text-[#e8edf5] overflow-hidden">
        {/* Sheet Drag Affordance */}
        <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mt-2.5 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
          <div>
            <h2
              className="text-base font-semibold tracking-wider text-[#eef2f7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Field Pack
            </h2>
            <p className="text-xs text-[#8f9baa] mt-0.5 font-mono tabular-nums">
              Health {hud.health}% {hud.bleeding ? '· Bleeding' : '· Stable'} · Light {hud.battery}%
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseInventory}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#c5cdd8] hover:text-white bg-[#131b29] border border-white/14 active:scale-95 transition-transform cursor-pointer"
            aria-label="Close pack"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Mobile Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-3 pb-2 bg-[#080c14]">
          <button
            type="button"
            onClick={() => setTab('gear')}
            className={`h-10 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'gear'
                ? 'bg-[#1a2436] text-white border border-white/15'
                : 'text-[#8e9aa8] hover:text-white'
            }`}
          >
            Supplies
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`h-10 rounded-xl text-xs font-semibold transition-colors cursor-pointer font-mono tabular-nums ${
              tab === 'notes'
                ? 'bg-[#1a2436] text-white border border-white/15'
                : 'text-[#8e9aa8] hover:text-white'
            }`}
          >
            Notes ({hud.collectedNotes.length}/{TOWN_LORE_NOTES.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 flex flex-col gap-2.5 overflow-y-auto">
          {tab === 'gear' ? (
            <>
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-white/10 bg-[#0e1624]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#261214] border border-[#d96154]/35 flex items-center justify-center shrink-0">
                    <Cross className="w-4.5 h-4.5 text-[#e66c5f]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#eef2f7] font-mono tabular-nums">
                      Bandages ×{hud.bandages}
                    </div>
                    <div className="text-xs text-[#8d98a8] truncate">
                      Stops bleeding &amp; heals +55%
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hud.bandages <= 0 || (hud.health >= 99 && !hud.bleeding)}
                  onClick={onUseBandage}
                  className="px-4 h-10 rounded-xl text-xs font-semibold bg-[#291416] border border-[#d96154]/60 text-[#ffd2cc] disabled:opacity-35 cursor-pointer shrink-0 active:scale-95 transition-transform"
                >
                  Heal
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-white/10 bg-[#0e1624]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#241c10] border border-[#d9a648]/35 flex items-center justify-center shrink-0">
                    <BatteryCharging className="w-4.5 h-4.5 text-[#e6b355]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#eef2f7] font-mono tabular-nums">
                      Spare Cells ×{hud.batteriesReserve}
                    </div>
                    <div className="text-xs text-[#8d98a8] truncate">
                      +50% flashlight battery
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hud.batteriesReserve <= 0 || hud.battery >= 98}
                  onClick={onUseBattery}
                  className="px-4 h-10 rounded-xl text-xs font-semibold bg-[#241c10] border border-[#d9a648]/60 text-[#fae3b6] disabled:opacity-35 cursor-pointer shrink-0 active:scale-95 transition-transform"
                >
                  Load
                </button>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-xl border border-white/10 bg-[#0e1624]">
                <div className="w-10 h-10 rounded-xl bg-[#241110] border border-[#e05646]/35 flex items-center justify-center shrink-0">
                  <Flame className="w-4.5 h-4.5 text-[#ea6859]" />
                </div>
                <div>
                  <div className="text-sm font-medium text-[#eef2f7] font-mono tabular-nums">
                    Road Flares ×{hud.flares}
                  </div>
                  <div className="text-xs text-[#8d98a8]">
                    Illuminates streets &amp; repels the Stalker
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-xl border border-white/10 bg-[#0e1624]">
                <div className="w-10 h-10 rounded-xl bg-[#102117] border border-[#7eb58c]/35 flex items-center justify-center shrink-0">
                  <Wine className="w-4.5 h-4.5 text-[#88c798]" />
                </div>
                <div>
                  <div className="text-sm font-medium text-[#eef2f7] font-mono tabular-nums">
                    Glass Bottles ×{hud.bottles}
                  </div>
                  <div className="text-xs text-[#8d98a8]">
                    Shatters loudly to lure the Stalker away
                  </div>
                </div>
              </div>
            </>
          ) : hud.collectedNotes.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-white/12 text-xs text-[#8894a5] text-center leading-relaxed">
              No survivor notes found yet. Explore enterable houses, the chapel, and town landmarks.
            </div>
          ) : (
            hud.collectedNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => onOpenNote(note.id)}
                className="flex items-center gap-3 p-3.5 rounded-xl text-left border border-white/10 bg-[#0e1624] active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#211b12] border border-[#d9a648]/35 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4.5 h-4.5 text-[#e3b056]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#eef2f7] truncate">{note.title}</div>
                  <div className="text-[11px] text-[#8a95a6] font-mono mt-0.5">
                    {note.location} · {note.date}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
