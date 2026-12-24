import {
  Bus,
  BusFront,
  Car,
  CarFront,
  Ship,
  TrainFront,
  TrainTrack,
  TramFront,
  Truck,
} from 'lucide-react';
import type { TransitMode } from '../types/transit';

export const ALL_TRANSIT_MODES: TransitMode[] = [
  'train',
  'metro',
  'tram',
  'bus',
  'ferry',
  'van',
  'songthaew',
  'redtruck',
  'subaru',
  'popbus',
];

export function ModeIcon({ mode, size = 14 }: { mode: TransitMode; size?: number }) {
  switch (mode) {
    case 'train':
      return <TrainTrack size={size} />;
    case 'metro':
      return <TrainFront size={size} />;
    case 'tram':
      return <TramFront size={size} />;
    case 'bus':
      return <Bus size={size} />;
    case 'ferry':
      return <Ship size={size} />;
    case 'van':
      return <CarFront size={size} />;
    case 'songthaew':
      return <Truck size={size} />;
    case 'redtruck':
      return <Truck size={size} />;
    case 'subaru':
      return <Car size={size} />;
    case 'popbus':
      return <BusFront size={size} />;
  }
}
