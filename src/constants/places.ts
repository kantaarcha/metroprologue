import type { LngLat } from '../types/transit';

export interface CityPreset {
  id: string;
  nameTh: string;
  nameEn: string;
  center: LngLat;
  zoom: number;
}

export const CITY_PRESETS: CityPreset[] = [
  { id: 'bkk', nameTh: 'กรุงเทพฯ', nameEn: 'Bangkok', center: [100.5018, 13.7563], zoom: 12 },
  { id: 'nbt', nameTh: 'นนทบุรี', nameEn: 'Nonthaburi', center: [100.5144, 13.8621], zoom: 12.2 },
  { id: 'ptt', nameTh: 'ปทุมธานี', nameEn: 'Pathum Thani', center: [100.614, 13.99], zoom: 11.8 },
  { id: 'spk', nameTh: 'สมุทรปราการ', nameEn: 'Samut Prakan', center: [100.5998, 13.5991], zoom: 12.2 },
  { id: 'cnx', nameTh: 'เชียงใหม่', nameEn: 'Chiang Mai', center: [98.9853, 18.7883], zoom: 12.5 },
  { id: 'kkc', nameTh: 'ขอนแก่น', nameEn: 'Khon Kaen', center: [102.8236, 16.4419], zoom: 12.5 },
  { id: 'pty', nameTh: 'พัทยา', nameEn: 'Pattaya', center: [100.8825, 12.9236], zoom: 12.5 },
  { id: 'hkt', nameTh: 'ภูเก็ต', nameEn: 'Phuket', center: [98.3923, 7.8804], zoom: 12 },
  { id: 'hdy', nameTh: 'หาดใหญ่', nameEn: 'Hat Yai', center: [100.4747, 7.0086], zoom: 12.8 },
];
