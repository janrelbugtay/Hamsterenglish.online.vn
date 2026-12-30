import React from 'react';
import { Sparkles, Check, HelpCircle } from 'lucide-react';
import {
  FamilyMemberId,
  MEMBER_BY_ID,
  ROOMS,
  RoomDefinition,
  RoomId,
} from './familyHouseData';

export interface PlacedCharacter {
  memberId: FamilyMemberId;
  roomId: RoomId;
  placedAt: number;
}

interface CutawayHouseBoardProps {
  placedCharacters: PlacedCharacter[];
  hoveredRoomId: RoomId | null;
  recentSuccessRoomId: RoomId | null;
  recentWrongRoomId: RoomId | null;
  draggingMemberId: FamilyMemberId | null;
  selectedMemberId: FamilyMemberId | null;
  curtainClosedRoomIds?: RoomId[];
  clickableRooms?: boolean;
  onRoomClick: (roomId: RoomId) => void;
}

const UPSTAIRS_ROOMS: RoomId[] = ['bedroom', 'bathroom', 'living-room'];
const DOWNSTAIRS_INDOOR_ROOMS: RoomId[] = ['kitchen', 'dining-room'];

const RoomTile: React.FC<{
  room: RoomDefinition;
  placedInRoom: PlacedCharacter[];
  isHovered: boolean;
  isSuccess: boolean;
  isWrong: boolean;
  canAcceptDrop: boolean;
  isCurtainClosed: boolean;
  onRoomClick: (roomId: RoomId) => void;
  isOutdoor?: boolean;
}> = ({
  room,
  placedInRoom,
  isHovered,
  isSuccess,
  isWrong,
  canAcceptDrop,
  isCurtainClosed,
  onRoomClick,
  isOutdoor = false,
}) => {
  return (
    <div
      data-room-id={room.id}
      onClick={() => onRoomClick(room.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onRoomClick(room.id);
        }
      }}
      aria-label={`${room.name} room`}
      className={`group relative w-full h-full overflow-hidden select-none transition-all duration-200 ${
        isOutdoor
          ? 'rounded-2xl border-[3px] border-emerald-400/90 shadow-inner'
          : 'rounded-xl border-[3px] border-[#8b5a2b]/75 shadow-inner'
      } ${canAcceptDrop ? 'cursor-pointer' : ''} ${
        isHovered
          ? 'ring-4 ring-amber-400 border-amber-400 scale-[1.015] z-20 shadow-[0_0_28px_rgba(251,191,36,0.55)]'
          : isSuccess
            ? 'ring-4 ring-emerald-400 border-emerald-400 z-20 shadow-[0_0_28px_rgba(52,211,153,0.65)]'
            : isWrong
              ? 'ring-4 ring-amber-300 border-amber-400 animate-[fhWobble_0.42s_ease-in-out]'
              : canAcceptDrop
                ? 'hover:ring-2 hover:ring-amber-300/80 hover:brightness-[1.03]'
                : 'hover:brightness-[1.02]'
      }`}
    >
      {/* Room Illustrated Artwork */}
      <img
        src={room.image}
        alt={room.name}
        draggable={false}
        className="w-full h-full object-cover pointer-events-none select-none"
      />

      {/* Subtle warm vignette */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-black/10 pointer-events-none" />

      {/* Hide & Seek Peekaboo Curtain Overlay */}
      {isCurtainClosed && (
        <div className="absolute inset-0 z-20 bg-gradient-to-b from-violet-600/95 via-purple-700/95 to-indigo-800/95 flex flex-col items-center justify-center transition-all duration-300 cursor-pointer border-2 border-violet-300/40">
          {/* Decorative curtain folds */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 8px, transparent 8px, transparent 22px)',
            }}
          />
          <div className="relative flex flex-col items-center gap-1.5 group-hover:scale-110 transition-transform">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-amber-300 border-[3px] border-white shadow-lg flex items-center justify-center text-violet-950">
              <HelpCircle className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.8]" />
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white font-black text-[10px] sm:text-xs tracking-wide uppercase backdrop-blur-sm">
              Tap
            </span>
          </div>
        </div>
      )}

      {/* Drag Hover Highlight Overlay */}
      {isHovered && !isCurtainClosed && (
        <div className="absolute inset-0 bg-amber-300/20 pointer-events-none flex items-center justify-center">
          <div className="px-3 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs sm:text-sm shadow-lg border-2 border-white animate-bounce">
            Drop!
          </div>
        </div>
      )}

      {/* Correct Drop / Reveal Flash + Floating Stars */}
      {isSuccess && (
        <div className="absolute inset-0 bg-emerald-400/20 pointer-events-none overflow-hidden z-30">
          <div className="absolute top-2 right-2 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white font-black text-xs shadow-lg border-2 border-white animate-[fhPopIn_0.35s_ease-out]">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
            +10
          </div>
          {[
            { left: '20%', delay: '0ms' },
            { left: '50%', delay: '90ms' },
            { left: '78%', delay: '160ms' },
          ].map((star, idx) => (
            <Sparkles
              key={idx}
              style={{ left: star.left, animationDelay: star.delay }}
              className="absolute bottom-6 w-6 h-6 text-yellow-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] animate-[fhStarFloat_0.95s_ease-out_forwards]"
            />
          ))}
        </div>
      )}

      {/* Clean Room Nameplate */}
      <div
        style={{
          backgroundColor: room.badgeBg,
          borderColor: room.badgeBorder,
          color: room.badgeText,
        }}
        className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-30 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-xl border-2 font-black text-[11px] sm:text-xs md:text-sm tracking-tight shadow-md flex items-center gap-1.5 pointer-events-none"
      >
        <span className="text-xs sm:text-sm leading-none">{room.icon}</span>
        <span>{room.name}</span>
      </div>

      {/* Placed / Peeking Family Members Standing Naturally Inside the Room */}
      {!isCurtainClosed && (
        <div className="absolute inset-0 pointer-events-none z-10">
          {placedInRoom.map((placed, idx) => {
            const member = MEMBER_BY_ID[placed.memberId];
            const slot = room.floorSlots[idx % room.floorSlots.length];
            const heightPercent = Math.round(64 * member.heightRatio);
            return (
              <div
                key={placed.memberId}
                style={{
                  left: `${slot.x}%`,
                  bottom: `${100 - slot.y}%`,
                  height: `${heightPercent}%`,
                  transform: 'translateX(-50%)',
                }}
                className="absolute flex flex-col items-center justify-end animate-[fhLandBounce_0.45s_cubic-bezier(0.34,1.56,0.64,1)]"
              >
                <span
                  style={{ backgroundColor: member.accentColor }}
                  className="mb-0.5 px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-extrabold text-white shadow border border-white/80 whitespace-nowrap leading-none"
                >
                  {member.name}
                </span>
                <div className="relative h-full flex items-end justify-center">
                  <div className="absolute -bottom-0.5 w-10 sm:w-12 h-2 rounded-full bg-black/25 blur-[2px]" />
                  <img
                    src={member.image}
                    alt={member.name}
                    draggable={false}
                    className="relative h-full w-auto max-w-none object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.28)]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CutawayHouseBoard: React.FC<CutawayHouseBoardProps> = ({
  placedCharacters,
  hoveredRoomId,
  recentSuccessRoomId,
  recentWrongRoomId,
  draggingMemberId,
  selectedMemberId,
  curtainClosedRoomIds = [],
  clickableRooms = false,
  onRoomClick,
}) => {
  const canAcceptDrop = clickableRooms || Boolean(draggingMemberId || selectedMemberId);
  const roomsMap = new Map(ROOMS.map((r) => [r.id, r]));
  const closedSet = new Set(curtainClosedRoomIds);

  const getPlaced = (roomId: RoomId) =>
    placedCharacters.filter((p) => p.roomId === roomId);

  const gardenRoom = roomsMap.get('garden')!;

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center px-1 sm:px-3 min-h-0">
      <div className="relative w-full max-w-[1120px] flex flex-col max-h-full min-h-0">
        {/* Pitched Terracotta Roof */}
        <div className="relative w-full h-7 sm:h-9 md:h-11 -mb-1.5 z-10 shrink-0 pointer-events-none select-none">
          <svg
            viewBox="0 0 1200 110"
            preserveAspectRatio="none"
            className="w-full h-full drop-shadow-[0_5px_8px_rgba(92,45,12,0.25)]"
          >
            <rect
              x="920"
              y="10"
              width="58"
              height="62"
              rx="5"
              fill="#b45309"
              stroke="#78350f"
              strokeWidth="4"
            />
            <rect
              x="912"
              y="4"
              width="74"
              height="14"
              rx="4"
              fill="#92400e"
              stroke="#78350f"
              strokeWidth="3"
            />
            <polygon
              points="16,104 600,10 1184,104"
              fill="#c2410c"
              stroke="#7c2d12"
              strokeWidth="7"
              strokeLinejoin="round"
            />
            <polygon points="52,102 600,22 1148,102" fill="#ea580c" opacity="0.72" />
            <line x1="210" y1="74" x2="990" y2="74" stroke="#9a3412" strokeWidth="3" opacity="0.45" />
            <line x1="395" y1="48" x2="805" y2="48" stroke="#9a3412" strokeWidth="3" opacity="0.45" />
            <circle cx="600" cy="68" r="21" fill="#fef3c7" stroke="#7c2d12" strokeWidth="5" />
            <line x1="600" y1="47" x2="600" y2="89" stroke="#92400e" strokeWidth="3" />
            <line x1="579" y1="68" x2="621" y2="68" stroke="#92400e" strokeWidth="3" />
            <rect
              x="12"
              y="95"
              width="1176"
              height="14"
              rx="6"
              fill="#fef3c7"
              stroke="#7c2d12"
              strokeWidth="4"
            />
          </svg>
        </div>

        {/* House Interior & Side Garden Grid */}
        <div className="relative w-full flex-1 min-h-0 flex flex-col rounded-b-3xl rounded-t-xl bg-[#f5deb3] border-[4px] border-[#8b5a2b] shadow-[0_12px_30px_rgba(30,41,59,0.2)] p-1.5 sm:p-2 gap-1.5 sm:gap-2">
          <div className="flex-1 min-h-[115px] grid grid-cols-3 gap-1.5 sm:gap-2">
            {UPSTAIRS_ROOMS.map((roomId) => {
              const room = roomsMap.get(roomId)!;
              return (
                <div key={room.id} className="w-full h-full min-h-[115px]">
                  <RoomTile
                    room={room}
                    placedInRoom={getPlaced(room.id)}
                    isHovered={hoveredRoomId === room.id}
                    isSuccess={recentSuccessRoomId === room.id}
                    isWrong={recentWrongRoomId === room.id}
                    canAcceptDrop={canAcceptDrop}
                    isCurtainClosed={closedSet.has(room.id)}
                    onRoomClick={onRoomClick}
                  />
                </div>
              );
            })}
          </div>

          <div className="h-1 shrink-0 w-full rounded-full bg-[#8b5a2b]/65" />

          <div className="flex-1 min-h-[115px] grid grid-cols-3 gap-1.5 sm:gap-2">
            {DOWNSTAIRS_INDOOR_ROOMS.map((roomId) => {
              const room = roomsMap.get(roomId)!;
              return (
                <div key={room.id} className="w-full h-full min-h-[115px]">
                  <RoomTile
                    room={room}
                    placedInRoom={getPlaced(room.id)}
                    isHovered={hoveredRoomId === room.id}
                    isSuccess={recentSuccessRoomId === room.id}
                    isWrong={recentWrongRoomId === room.id}
                    canAcceptDrop={canAcceptDrop}
                    isCurtainClosed={closedSet.has(room.id)}
                    onRoomClick={onRoomClick}
                  />
                </div>
              );
            })}

            <div className="relative w-full h-full min-h-[115px]">
              <RoomTile
                room={gardenRoom}
                placedInRoom={getPlaced('garden')}
                isHovered={hoveredRoomId === 'garden'}
                isSuccess={recentSuccessRoomId === 'garden'}
                isWrong={recentWrongRoomId === 'garden'}
                canAcceptDrop={canAcceptDrop}
                isCurtainClosed={closedSet.has('garden')}
                onRoomClick={onRoomClick}
                isOutdoor
              />
            </div>
          </div>
        </div>

        {/* Lawn Strip */}
        <div className="w-[102%] -ml-[1%] h-2.5 sm:h-3 -mt-0.5 shrink-0 rounded-full bg-gradient-to-r from-emerald-500 via-green-400 to-emerald-500 border-2 border-emerald-700/40 shadow-sm pointer-events-none" />
      </div>
    </div>
  );
};
