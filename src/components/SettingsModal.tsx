import { Globe, Moon, Ruler, Sun, User, X } from 'lucide-react';
import {
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { polylineDistanceKm } from '../utils/geometry';
import { formatDistanceValue, getDistanceUnitLabel } from '../utils/units';
import { TRANSLATIONS } from '../i18n/translations';
import { AnimatedNumber } from './AnimatedNumber';

export function SettingsModal() {
  const settingsOpen = useTransitStore((s) => s.settingsOpen);
  const language = useTransitStore((s) => s.language);
  const theme = useTransitStore((s) => s.theme);
  const mapStyle = useTransitStore((s) => s.mapStyle);
  const userName = useTransitStore((s) => s.userName);
  const userRole = useTransitStore((s) => s.userRole);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const speedUnit = useTransitStore((s) => s.speedUnit);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);

  const setSettingsOpen = useTransitStore((s) => s.setSettingsOpen);
  const setUserProfile = useTransitStore((s) => s.setUserProfile);
  const setDistanceUnit = useTransitStore((s) => s.setDistanceUnit);
  const setSpeedUnit = useTransitStore((s) => s.setSpeedUnit);
  const setLanguage = useTransitStore((s) => s.setLanguage);
  const toggleTheme = useTransitStore((s) => s.toggleTheme);
  const setMapStyle = useTransitStore((s) => s.setMapStyle);

  if (!settingsOpen) return null;

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);
  const stationList = Object.values(stations);
  const hubCount = stationList.filter(
    (st) => getLinesPassingStation(lines, st.id).length >= 2
  ).length;

  let totalKm = 0;
  lineList.forEach((line) => {
    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      const fromSt = stations[seg.fromStationId];
      const toSt = stations[seg.toStationId];
      if (!fromSt || !toSt) return;
      totalKm += polylineDistanceKm([fromSt.coordinates, ...seg.waypoints, toSt.coordinates]);
    });
  });

  const distVal = formatDistanceValue(totalKm, distanceUnit);
  const distUnitLabel = getDistanceUnitLabel(distanceUnit, language);

  return (
    <div
      className="mp-modal-backdrop"
      onClick={() => setSettingsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
    >
      <div className="mp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-modal-head">
          <div className="mp-modal-title">
            <img src="/logo.svg" alt="metroprologue" className="mp-modal-logo" />
            <h2>{t.settings.title}</h2>
          </div>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setSettingsOpen(false)}
            title={t.settings.close}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mp-modal-body">
          {/* Profile Section */}
          <section className="mp-modal-section">
            <div className="mp-section-head">
              <User size={14} />
              <span>{t.settings.profileTitle}</span>
            </div>
            <div className="mp-profile-row">
              <div className="mp-avatar">
                {(userName || 'M').trim().slice(0, 1).toUpperCase()}
              </div>
              <div className="mp-profile-fields">
                <label className="mp-field">
                  <span>{t.settings.displayName}</span>
                  <input
                    type="text"
                    className="mp-input"
                    value={userName}
                    onChange={(e) => setUserProfile(e.target.value, userRole)}
                  />
                </label>
                <label className="mp-field">
                  <span>{t.settings.displayRole}</span>
                  <input
                    type="text"
                    className="mp-input"
                    value={userRole}
                    onChange={(e) => setUserProfile(userName, e.target.value)}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Animated Stats Summary */}
          <section className="mp-modal-section">
            <div className="mp-section-head">
              <span>{t.settings.statsTitle}</span>
            </div>
            <div className="mp-legend-stats">
              <div className="mp-stat-box">
                <AnimatedNumber value={lineList.length} className="mp-stat-num" />
                <span className="mp-stat-lbl">{t.legend.lines}</span>
              </div>
              <div className="mp-stat-box">
                <AnimatedNumber value={stationList.length} className="mp-stat-num" />
                <span className="mp-stat-lbl">{t.legend.stations}</span>
              </div>
              <div className="mp-stat-box">
                <AnimatedNumber value={hubCount} className="mp-stat-num" />
                <span className="mp-stat-lbl">{t.legend.hubs}</span>
              </div>
              <div className="mp-stat-box">
                <AnimatedNumber value={distVal} decimals={1} className="mp-stat-num" />
                <span className="mp-stat-lbl">{distUnitLabel}</span>
              </div>
            </div>
          </section>

          {/* Measurement Units */}
          <section className="mp-modal-section">
            <div className="mp-section-head">
              <Ruler size={14} />
              <span>{t.settings.unitsTitle}</span>
            </div>
            <div className="mp-setting-row">
              <span>{t.settings.distanceUnit}</span>
              <div className="mp-seg-toggle">
                <button
                  type="button"
                  className={distanceUnit === 'km' ? 'is-active' : ''}
                  onClick={() => setDistanceUnit('km')}
                >
                  {t.settings.kmLabel}
                </button>
                <button
                  type="button"
                  className={distanceUnit === 'mi' ? 'is-active' : ''}
                  onClick={() => setDistanceUnit('mi')}
                >
                  {t.settings.miLabel}
                </button>
              </div>
            </div>
            <div className="mp-setting-row">
              <span>{t.settings.speedUnit}</span>
              <div className="mp-seg-toggle">
                <button
                  type="button"
                  className={speedUnit === 'kmh' ? 'is-active' : ''}
                  onClick={() => setSpeedUnit('kmh')}
                >
                  {t.settings.kmhLabel}
                </button>
                <button
                  type="button"
                  className={speedUnit === 'mph' ? 'is-active' : ''}
                  onClick={() => setSpeedUnit('mph')}
                >
                  {t.settings.mphLabel}
                </button>
              </div>
            </div>
          </section>

          {/* Appearance */}
          <section className="mp-modal-section">
            <div className="mp-section-head">
              <Globe size={14} />
              <span>{t.settings.appearanceTitle}</span>
            </div>
            <div className="mp-setting-row">
              <span>TH / EN</span>
              <div className="mp-seg-toggle">
                <button
                  type="button"
                  className={language === 'th' ? 'is-active' : ''}
                  onClick={() => setLanguage('th')}
                >
                  ภาษาไทย
                </button>
                <button
                  type="button"
                  className={language === 'en' ? 'is-active' : ''}
                  onClick={() => setLanguage('en')}
                >
                  English
                </button>
              </div>
            </div>
            <div className="mp-setting-row">
              <span>{t.tools.mapStyleLabel}</span>
              <div className="mp-seg-toggle">
                <button
                  type="button"
                  className={mapStyle === 'light' ? 'is-active' : ''}
                  onClick={() => setMapStyle('light')}
                >
                  {t.tools.lightMode}
                </button>
                <button
                  type="button"
                  className={mapStyle === 'dark' ? 'is-active' : ''}
                  onClick={() => setMapStyle('dark')}
                >
                  {t.tools.darkMode}
                </button>
                <button
                  type="button"
                  className={mapStyle === 'satellite' ? 'is-active' : ''}
                  onClick={() => setMapStyle('satellite')}
                >
                  {t.tools.satelliteMode}
                </button>
              </div>
            </div>
            <div className="mp-setting-row">
              <span>{theme === 'light' ? t.tools.lightMode : t.tools.darkMode}</span>
              <button type="button" className="mp-icon-btn" onClick={toggleTheme}>
                {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
                <span>{theme === 'light' ? t.tools.darkMode : t.tools.lightMode}</span>
              </button>
            </div>
          </section>

          <div className="mp-local-notice">{t.settings.localNotice}</div>
        </div>
      </div>
    </div>
  );
}
