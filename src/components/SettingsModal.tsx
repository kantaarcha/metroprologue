import { Globe, MapPin, Palette, RotateCcw, Ruler, Sparkles, User, Volume2, VolumeX, X } from 'lucide-react';
import {
  getActiveStationList,
  getLinesStoppingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm } from '../utils/geometry';
import { formatDistanceValue, getDistanceUnitLabel } from '../utils/units';
import { TRANSLATIONS } from '../i18n/translations';
import { APP_VERSION, CURRENT_PATCH } from '../constants/changelog';
import { CITY_PRESETS } from '../constants/places';
import { flyToLocation } from '../utils/mapBridge';
import {
  APPEARANCE_PRESETS,
  type AppearancePresetId,
} from '../constants/appearance';
import { getAutoBackupMeta, loadAutoBackup } from '../utils/backup';
import { AnimatedNumber } from './AnimatedNumber';

export function SettingsModal() {
  const settingsOpen = useTransitStore((s) => s.settingsOpen);
  const language = useTransitStore((s) => s.language);
  const mapStyle = useTransitStore((s) => s.mapStyle);
  const soundEnabled = useTransitStore((s) => s.soundEnabled);
  const userName = useTransitStore((s) => s.userName);
  const userRole = useTransitStore((s) => s.userRole);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const speedUnit = useTransitStore((s) => s.speedUnit);
  const uiScale = useTransitStore((s) => s.uiScale);
  const appearancePreset = useTransitStore((s) => s.appearancePreset);
  const customPrimaryColor = useTransitStore((s) => s.customPrimaryColor);
  const customAccentColor = useTransitStore((s) => s.customAccentColor);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);

  const setSettingsOpen = useTransitStore((s) => s.setSettingsOpen);
  const setChangelogOpen = useTransitStore((s) => s.setChangelogOpen);
  const setUserProfile = useTransitStore((s) => s.setUserProfile);
  const setDistanceUnit = useTransitStore((s) => s.setDistanceUnit);
  const setSpeedUnit = useTransitStore((s) => s.setSpeedUnit);
  const setUiScale = useTransitStore((s) => s.setUiScale);
  const setLanguage = useTransitStore((s) => s.setLanguage);
  const setMapStyle = useTransitStore((s) => s.setMapStyle);
  const setAppearancePreset = useTransitStore((s) => s.setAppearancePreset);
  const setCustomColors = useTransitStore((s) => s.setCustomColors);
  const toggleSound = useTransitStore((s) => s.toggleSound);

  if (!settingsOpen) return null;

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);
  const stationList = getActiveStationList(stations, lines);
  const hubCount = stationList.filter(
    (st) => getLinesStoppingStation(lines, st.id).length >= 2
  ).length;
  const totalKm = lineList.reduce((sum, line) => sum + lineDistanceKm(line, stations), 0);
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

          {/* Appearance & Audio */}
          <section className="mp-modal-section">
            <div className="mp-section-head">
              <Globe size={14} />
              <span>{t.settings.appearanceTitle}</span>
            </div>
            <div className="mp-setting-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MapPin size={13} />
                {t.tools.jumpCity}
              </span>
              <select
                className="mp-select-input"
                defaultValue="bkk"
                style={{ width: 'auto', minWidth: 140 }}
                onChange={(e) => {
                  const city = CITY_PRESETS.find((c) => c.id === e.target.value);
                  if (city) {
                    flyToLocation(city.center, city.zoom);
                    setSettingsOpen(false);
                  }
                }}
              >
                {CITY_PRESETS.map((city) => (
                  <option key={city.id} value={city.id}>
                    {language === 'th' ? city.nameTh : city.nameEn}
                  </option>
                ))}
              </select>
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
              <span>{language === 'th' ? 'ขนาดหน้าเว็บ' : 'UI Scale'}</span>
              <div className="mp-seg-toggle">
                {[85, 90, 100, 110, 115].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={uiScale === pct ? 'is-active' : ''}
                    onClick={() => setUiScale(pct)}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
            <div className="mp-setting-row">
              <span>
                <Palette size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {language === 'th' ? 'ธีมสี 2 สี (Gradient)' : 'Appearance'}
              </span>
              <select
                className="mp-select-input mp-appearance-select"
                value={appearancePreset}
                onChange={(e) =>
                  setAppearancePreset(e.target.value as AppearancePresetId)
                }
              >
                {APPEARANCE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {language === 'th' ? p.labelTh : p.labelEn}
                  </option>
                ))}
                <option value="custom">
                  {language === 'th' ? 'กำหนดเอง (Custom)' : 'Custom'}
                </option>
              </select>
            </div>
            {appearancePreset === 'custom' && (
              <div className="mp-custom-colors-box">
                <label className="mp-inline-color-field">
                  <span>{language === 'th' ? 'สีหลัก' : 'Primary'}</span>
                  <input
                    type="color"
                    className="mp-color-wheel-sm"
                    value={customPrimaryColor}
                    onChange={(e) =>
                      setCustomColors(e.target.value, customAccentColor)
                    }
                  />
                </label>
                <label className="mp-inline-color-field">
                  <span>{language === 'th' ? 'สีปุ่ม' : 'Button'}</span>
                  <input
                    type="color"
                    className="mp-color-wheel-sm"
                    value={customAccentColor}
                    onChange={(e) =>
                      setCustomColors(customPrimaryColor, e.target.value)
                    }
                  />
                </label>
              </div>
            )}
            <div
              className="mp-appearance-preview"
              style={{
                background: 'var(--mp-gradient)',
              }}
            />
            <div className="mp-setting-row">
              <span>{language === 'th' ? 'เสียงเอฟเฟกต์' : 'Sound Effects'}</span>
              <button
                type="button"
                className={`mp-icon-btn ${soundEnabled ? 'is-on' : ''}`}
                onClick={toggleSound}
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                <span>
                  {soundEnabled
                    ? language === 'th'
                      ? 'เปิดเสียง'
                      : 'On'
                    : language === 'th'
                      ? 'ปิดเสียง'
                      : 'Muted'}
                </span>
              </button>
            </div>
          </section>

          {(() => {
            const meta = getAutoBackupMeta();
            if (!meta) return null;
            const timeStr = new Date(meta.savedAt).toLocaleString(
              language === 'th' ? 'th-TH' : 'en-US',
              { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }
            );
            return (
              <div className="mp-setting-row">
                <span style={{ fontSize: 12 }}>
                  {language === 'th'
                    ? `สำรองอัตโนมัติ: ${timeStr} (${meta.lineCount} สาย)`
                    : `Auto-backup: ${timeStr} (${meta.lineCount} lines)`}
                </span>
                <button
                  type="button"
                  className="mp-btn-ghost"
                  style={{ height: 30, fontSize: 11.5, gap: 4 }}
                  onClick={() => {
                    const data = loadAutoBackup();
                    if (!data) return;
                    const msg =
                      language === 'th'
                        ? 'กู้คืนข้อมูลจากจุดสำรองอัตโนมัติล่าสุดหรือไม่?'
                        : 'Restore network from the latest auto-backup snapshot?';
                    if (window.confirm(msg)) {
                      useTransitStore.getState().importProjectData(data);
                      setSettingsOpen(false);
                    }
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{language === 'th' ? 'กู้คืน' : 'Restore'}</span>
                </button>
              </div>
            );
          })()}

          <button
            type="button"
            className="mp-btn-ghost mp-cl-open-btn"
            onClick={() => {
              setSettingsOpen(false);
              setChangelogOpen(true);
            }}
          >
            <Sparkles size={14} />
            <span>
              {language === 'th' ? 'ประวัติการอัปเดต' : 'Update Patches'} ·{' '}
              {CURRENT_PATCH} ({APP_VERSION})
            </span>
          </button>

          <div className="mp-local-notice">{t.settings.localNotice}</div>
        </div>
      </div>
    </div>
  );
}
