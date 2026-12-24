import { create } from 'zustand';
import type { TrainServiceTier, TransitMode } from '../types/transit';

export interface FollowedVehicleSnapshot {
  key: string;
  lineId: string;
  mode: TransitMode;
  goingForward: boolean;
  u: number;
  startIdx: number;
  endIdx: number;
  stationFracs?: number[];
  tripLabel?: string;
  serviceTier?: TrainServiceTier;
  delayMinutes?: number;
  departTime?: string;
  arriveTime?: string;
  coord: [number, number];
}

interface FollowState {
  followedVehicleKey: string | null;
  snapshot: FollowedVehicleSnapshot | null;
  followVehicle: (key: string) => void;
  updateSnapshot: (snap: FollowedVehicleSnapshot | null) => void;
  stopFollowing: () => void;
}

export const useFollowStore = create<FollowState>((set) => ({
  followedVehicleKey: null,
  snapshot: null,
  followVehicle: (key) => set({ followedVehicleKey: key }),
  updateSnapshot: (snap) => set({ snapshot: snap }),
  stopFollowing: () => set({ followedVehicleKey: null, snapshot: null }),
}));
