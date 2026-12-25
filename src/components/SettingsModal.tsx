import { useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  Globe,
  Home,
  MapPin,
  Palette,
  RotateCcw,
  Ruler,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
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

type SettingsTab = 'account' | 'display' | 'units' | 'data';

interface SettingsModalProps {
  onOpenCloudSync?: () => void;
  onOpenLanding?: () => void;
}

export function SettingsModal({ onOpenCloudSync, onOpenLanding }: SettingsModalProps) {
  const settingsOpen = useTransitStore((s) => s.settingsOpen);
  const language = useTransitStore((s) => s.language);
  const mapStyle = useTransitStore((s) => s.mapStyle);
  const soundEnabled = useTransitStore((s) => s.soundEnabled);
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
  const setDistanceUnit = useTransitStore((s) => s.setDistanceUnit);
  const setSpeedUnit = useTransitStore((s) => s.setSpeedUnit);
  const setUiScale = useTransitStore((s) => s.setUiScale);
  const setLanguage = useTransitStore((s) => s.setLanguage);
  const setMapStyle = useTransitStore((s) => s.setMapStyle);
  const setAppearancePreset = useTransitStore((s) => s.setAppearancePreset);
  const setCustomColors = useTransitStore((s) => s.setCustomColors);
  const toggleSound = useTransitStore((s) => s.toggleSound);

  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [cloudUser, setCloudUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [selectedCityId, setSelectedCityId] = useState<string>(() => {
    try {
      return localStorage.getItem('mp_last_city') || 'bkk';
    } catch {
      return 'bkk';
    }
  });

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => setCloudUser(u));
  }, []);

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
  const autoMeta = getAutoBackupMeta();

  const tabs: Array<{ id: SettingsTab; icon: typeof Cloud; th: string; en: string }> = [
    { id: 'account', icon: Cloud, th: 'บัญชี & สถิติ', en: 'Account' },
    { id: 'display', icon: Globe, th: 'การแสดงผล', en: 'Display' },
    { id: 'units', icon: Ruler, th: 'หน่วย & เสียง', en: 'Units' },
    { id: 'data', icon: Database, th: 'ข้อมูล & แพทช์', en: 'Data' },
  ];

  return (
    <div
      className="mp-modal-backdrop"
      onClick={() => setSettingsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
    >
      <div className="mp-modal mp-settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-modal-head">
          <div className="mp-modal-title">
            <img src="/logo.svg" alt="metroprologue" className="mp-modal-logo" />
            <h2>{language === 'th' ? 'การตั้งค่า' : 'Settings'}</h2>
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

        {/* Clean sorted category tabs */}
        <div className="mp-settings-tabs" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`mp-settings-tab ${activeTab === tab.id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={14} />
                <span>{language === 'th' ? tab.th : tab.en}</span>
              </button>
            );
          })}
        </div>

        <div className="mp-modal-body mp-settings-body">
          {activeTab === 'account' && (
            <>
              <section className="mp-modal-section">
                <div className="mp-section-head">
                  <Cloud size={14} />
                  <span>{language === 'th' ? 'บัญชี Cloud Sync' : 'Cloud Sync Account'}</span>
                </div>
                <div className="mp-cloud-acct-card">
                  <div className="mp-cloud-acct-info">
                    <div className="mp-avatar">
                      {cloudUser?.photoURL ? (
                        <img
                          src={cloudUser.photoURL}
                          alt=""
                          style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                        />
                      ) : (
                        (cloudUser?.displayName || cloudUser?.email || 'C').slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="mp-cloud-acct-meta">
                      <strong>
                        {cloudUser
                          ? cloudUser.displayName || (language === 'th' ? 'ผู้ใช้ Cloud' : 'Cloud User')
                          : language === 'th'
                            ? 'ยังไม่ได้เชื่อมต่อ Cloud'
                            : 'Not connected to Cloud'}
                      </strong>
                      <span>
                        {cloudUser
                          ? cloudUser.email
                          : language === 'th'
                            ? 'ผูกบัญชี Google เพื่อซิงก์โครงข่ายข้ามคอมและ iPad'
                            : 'Sign in with Google to sync across devices'}
                      </span>
                    </div>
                  </div>
                  {onOpenCloudSync && (
                    <button
                      type="button"
                      className="mp-btn-primary"
                      style={{ flexShrink: 0, height: 34, padding: '0 12px', fontSize: 12 }}
                      onClick={() => {
                        setSettingsOpen(false);
                        onOpenCloudSync();
                      }}
                    >
                      <Cloud size={14} />
                      <span>{cloudUser ? (language === 'th' ? 'จัดการซิงก์' : 'Manage') : (language === 'th' ? 'เชื่อมต่อ' : 'Connect')}</span>
                    </button>
                  )}
                </div>
              </section>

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
            </>
          )}

          {activeTab === 'display' && (
            <section className="mp-modal-section">
              <div className="mp-section-head">
                <Globe size={14} />
                <span>{t.settings.appearanceTitle}</span>
              </div>
              <div className="mp-setting-row">
                <span>{language === 'th' ? 'ภาษา' : 'Language'}</span>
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
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Palette size={13} />
                  {language === 'th' ? 'ธีมสี 2 สี' : 'Theme Colors'}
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
                style={{ background: 'var(--mp-gradient)' }}
              />
              <div className="mp-setting-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={13} />
                  {t.tools.jumpCity}
                </span>
                <select
                  className="mp-select-input"
                  value={selectedCityId}
                  style={{ width: 'auto', minWidth: 140 }}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCityId(id);
                    try {
                      localStorage.setItem('mp_last_city', id);
                    } catch {
                      // ignore storage errors
                    }
                    const city = CITY_PRESETS.find((c) => c.id === id);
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
            </section>
          )}

          {activeTab === 'units' && (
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
          )}

          {activeTab === 'data' && (
            <section className="mp-modal-section">
              <div className="mp-section-head">
                <Database size={14} />
                <span>{language === 'th' ? 'ข้อมูล & ประวัติแพทช์' : 'Data & Updates'}</span>
              </div>

              {autoMeta && (
                <div className="mp-setting-row">
                  <span style={{ fontSize: 12 }}>
                    {language === 'th'
                      ? `สำรองอัตโนมัติ: ${new Date(autoMeta.savedAt).toLocaleString('th-TH', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: 'numeric',
                          month: 'short',
                        })} (${autoMeta.lineCount} สาย)`
                      : `Auto-backup: ${new Date(autoMeta.savedAt).toLocaleString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: 'numeric',
                          month: 'short',
                        })} (${autoMeta.lineCount} lines)`}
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
              )}

              {onOpenLanding && (
                <button
                  type="button"
                  className="mp-btn-ghost mp-cl-open-btn"
                  onClick={() => {
                    setSettingsOpen(false);
                    onOpenLanding();
                  }}
                >
                  <Home size={14} />
                  <span>{language === 'th' ? 'กลับไปหน้าแรก (Metroprologue)' : 'Return to Landing Screen'}</span>
                </button>
              )}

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
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
