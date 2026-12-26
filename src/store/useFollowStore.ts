import { create } from 'zustand';
import type { TrainServiceTier, TransitMode } from '../types/transit';
import { sfx } from '../utils/sound';

export interface FollowedVehicleSnapshot {
  key: string;
  lineId: string;
  mode: TransitMode;
  goingForward: boolean;
  u: number;
  startIdx: number;
  endIdx: number;
  stationFracs?: number[];
  tripId?: string;
  tripLabel?: string;
  serviceTier?: TrainServiceTier;
  delayMinutes?: number;
  departTime?: string;
  arriveTime?: string;
  isWaitingBehind?: boolean;
  coord: [number, number];
}

export interface PendingNearestFollow {
  lineId: string;
  stationCoord: [number, number];
  goingForward: boolean;
  stationId?: string;
  rank?: number;
}

interface FollowState {
  followedVehicleKey: string | null;
  pendingNearest: PendingNearestFollow | null;
  snapshot: FollowedVehicleSnapshot | null;
  followVehicle: (key: string) => void;
  followNearestVehicle: (
    lineId: string,
    stationCoord: [number, number],
    goingForward: boolean,
    stationId?: string,
    rank?: number
  ) => void;
  clearPendingNearest: () => void;
  updateSnapshot: (snap: FollowedVehicleSnapshot | null) => void;
  stopFollowing: () => void;
}

export const useFollowStore = create<FollowState>((set) => ({
  followedVehicleKey: null,
  pendingNearest: null,
  snapshot: null,
  followVehicle: (key) => {
    set((s) => {
      if (s.followedVehicleKey !== key) {
        sfx.follow();
      }
      return { followedVehicleKey: key, pendingNearest: null };
    });
  },
  followNearestVehicle: (lineId, stationCoord, goingForward, stationId, rank = 0) =>
    set({
      followedVehicleKey: null,
      snapshot: null,
      pendingNearest: { lineId, stationCoord, goingForward, stationId, rank },
    }),
  clearPendingNearest: () => set({ pendingNearest: null }),
  updateSnapshot: (snap) => set({ snapshot: snap }),
  stopFollowing: () =>
    set({ followedVehicleKey: null, pendingNearest: null, snapshot: null }),
}));
