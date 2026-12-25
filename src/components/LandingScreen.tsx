import { useEffect, useState } from 'react';
import { ArrowRight, Cloud, Layers, MapPin, Milestone, Route } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  getActiveStationList,
  getLinesStoppingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm } from '../utils/geometry';
import { formatDistanceValue, getDistanceUnitLabel } from '../utils/units';
import { APP_VERSION, CURRENT_PATCH } from '../constants/changelog';
import { sfx } from '../utils/sound';

interface LandingScreenProps {
  open: boolean;
  onStart: () => void;
  onOpenCloudSync: () => void;
}

export function LandingScreen({ open, onStart, onOpenCloudSync }: LandingScreenProps) {
  const language = useTransitStore((s) => s.language);
  const setLanguage = useTransitStore((s) => s.setLanguage);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const [user, setUser] = useState<User | null>(() => auth?.currentUser ?? null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => setUser(u));
  }, []);

  if (!open) return null;

  const lineList = Object.values(lines);
  const activeStations = getActiveStationList(stations, lines);
  const hubCount = activeStations.filter(
    (st) => getLinesStoppingStation(lines, st.id).length >= 2
  ).length;
  const totalKm = lineList.reduce((sum, l) => sum + lineDistanceKm(l, stations), 0);
  const distVal = formatDistanceValue(totalKm, distanceUnit);
  const distLabel = getDistanceUnitLabel(distanceUnit, language);
  const hasSave = lineList.length > 0 || activeStations.length > 0;

  return (
    <div className="mp-landing-overlay" role="dialog" aria-modal="true" aria-label="Metroprologue">
      {/* Animated underground tunnel & volumetric station spotlight backdrop */}
      <div className="mp-tunnel-bg" aria-hidden="true">
        <div className="mp-tunnel-glow" />
        <div className="mp-tunnel-beam is-left" />
        <div className="mp-tunnel-beam is-right" />
        <div className="mp-tunnel-ribs">
          <span className="mp-tunnel-rib" style={{ animationDelay: '0s' }} />
          <span className="mp-tunnel-rib" style={{ animationDelay: '-1.5s' }} />
          <span className="mp-tunnel-rib" style={{ animationDelay: '-3s' }} />
          <span className="mp-tunnel-rib" style={{ animationDelay: '-4.5s' }} />
        </div>
        <div className="mp-tunnel-tracks">
          <span className="mp-track-rail is-l1" />
          <span className="mp-track-rail is-l2" />
          <span className="mp-track-rail is-r1" />
          <span className="mp-track-rail is-r2" />
          <span className="mp-track-streak is-s1" />
          <span className="mp-track-streak is-s2" />
          <span className="mp-track-streak is-s3" />
        </div>
        <div className="mp-tunnel-vignette" />
      </div>

      {/* Top-right minimal language switch */}
      <div className="mp-landing-top">
        <button
          type="button"
          className="mp-landing-lang"
          onClick={() => setLanguage(language === 'th' ? 'en' : 'th')}
        >
          {language === 'th' ? 'EN' : 'TH'}
        </button>
      </div>

      {/* Centered Save-Game Card */}
      <div className="mp-landing-card">
        <div className="mp-landing-brand">
          <img src="/logo.svg" alt="Metroprologue" className="mp-landing-logo" />
          <span className="mp-landing-version">
            {CURRENT_PATCH} · {APP_VERSION}
          </span>
        </div>

        <h1 className="mp-landing-title">METROPROLOGUE</h1>
        <p className="mp-landing-sub">
          {language === 'th'
            ? 'ออกแบบโครงข่ายรถไฟฟ้าและระบบรางพร้อมจำลองตารางเดินรถ'
            : 'Transit network sandbox & live timetable simulation'}
        </p>

        {/* Save-game stats snapshot */}
        <div className="mp-landing-stats">
          <div className="mp-landing-stat">
            <Layers size={14} />
            <strong>{lineList.length}</strong>
            <span>{language === 'th' ? 'สาย' : 'Lines'}</span>
          </div>
          <div className="mp-landing-stat">
            <MapPin size={14} />
            <strong>{activeStations.length}</strong>
            <span>{language === 'th' ? 'สถานี' : 'Stations'}</span>
          </div>
          <div className="mp-landing-stat">
            <Route size={14} />
            <strong>{hubCount}</strong>
            <span>{language === 'th' ? 'จุดเชื่อม' : 'Hubs'}</span>
          </div>
          <div className="mp-landing-stat">
            <Milestone size={14} />
            <strong>{distVal.toFixed(1)}</strong>
            <span>{distLabel}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="mp-landing-actions">
          <button
            type="button"
            className="mp-landing-start-btn"
            onClick={() => {
              sfx.toggle();
              onStart();
            }}
          >
            <span>
              {hasSave
                ? language === 'th'
                  ? 'เริ่มต้นใช้งาน · ทำต่อ'
                  : 'Continue to Map'
                : language === 'th'
                  ? 'เริ่มต้นใช้งาน'
                  : 'Start Building'}
            </span>
            <ArrowRight size={17} />
          </button>

          <button
            type="button"
            className="mp-landing-cloud-btn"
            onClick={() => {
              sfx.toggle();
              onOpenCloudSync();
            }}
          >
            <Cloud size={15} />
            <span>
              {user
                ? language === 'th'
                  ? `Cloud: ${user.displayName || user.email || 'เชื่อมต่อแล้ว'}`
                  : `Cloud: ${user.displayName || user.email || 'Connected'}`
                : language === 'th'
                  ? 'ผูกบัญชี Cloud Sync'
                  : 'Connect Cloud Sync'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
