import { useState } from 'react';
import {
  CalendarClock,
  Clock,
  DoorOpen,
  Flag,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { type DoorSide } from '../types/transit';
import {
  getLineStationIds,
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm } from '../utils/geometry';
import { computeNextDepartures, computeStationOffsetMin } from '../utils/clock';
import { resolveTimetableProfile } from '../constants/timetables';
import { TRANSLATIONS } from '../i18n/translations';
import { PipeText } from './PipeText';

export function StationCard() {
  const language = useTransitStore((s) => s.language);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);
  const stations = useTransitStore((s) => s.stations);
  const lines = useTransitStore((s) => s.lines);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);

  const setSelectedStationId = useTransitStore((s) => s.setSelectedStationId);
  const updateStation = useTransitStore((s) => s.updateStation);
  const upsertStationPlatform = useTransitStore((s) => s.upsertStationPlatform);
  const addStationExit = useTransitStore((s) => s.addStationExit);
  const quickAddExits1234 = useTransitStore((s) => s.quickAddExits1234);
  const removeStationExit = useTransitStore((s) => s.removeStationExit);
  const deleteStation = useTransitStore((s) => s.deleteStation);
  const openTimetable = useTransitStore((s) => s.openTimetable);

  const [exitLabel, setExitLabel] = useState('');
  const [exitDesc, setExitDesc] = useState('');

  const t = TRANSLATIONS[language];
  const station = selectedStationId ? stations[selectedStationId] : undefined;
  if (!station) return null;

  const passingLines = getLinesPassingStation(lines, station.id);
  const isInterchange = passingLines.length >= 2;
  const primaryColor = passingLines[0]?.color || '#2563eb';

  const handleAddExit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exitLabel.trim()) return;
    addStationExit(station.id, exitLabel, exitDesc);
    setExitLabel('');
    setExitDesc('');
  };

  return (
    <div className="mp-station-card" role="dialog" aria-label={t.stationCard.title}>
      <div className="mp-station-card-accent" style={{ backgroundColor: primaryColor }} />

      <div className="mp-station-card-head">
        <div className="mp-station-card-badges">
          <span
            className="mp-line-badge"
            style={{ backgroundColor: primaryColor }}
          >
            {station.code || '?'}
          </span>
          {isInterchange && (
            <span className="mp-interchange-tag">{t.stationCard.interchangeBadge}</span>
          )}
        </div>
        <button
          type="button"
          className="mp-mini-btn"
          onClick={() => setSelectedStationId(null)}
          title={t.stationCard.close}
        >
          <X size={16} />
        </button>
      </div>

      <div className="mp-station-card-body">
        <div className="mp-st-meta-strip">
          <span>
            {passingLines.length} {t.legend.lines} · {station.exits.length}{' '}
            {language === 'th' ? 'ทางออก' : 'exits'}
          </span>
          <span className="mp-st-gps">
            {station.coordinates[1].toFixed(4)}, {station.coordinates[0].toFixed(4)}
          </span>
        </div>
        <div className="mp-field-grid">
          <label className="mp-field">
            <span>{t.stationCard.code}</span>
            <input
              type="text"
              className="mp-input"
              value={station.code}
              onChange={(e) =>
                updateStation(station.id, { code: e.target.value.toUpperCase() })
              }
              maxLength={10}
            />
          </label>
          <label className="mp-field">
            <span>
              {t.stationCard.nameTh}{' '}
              <small style={{ opacity: 0.65, fontWeight: 400 }}>( | = ↵ )</small>
            </span>
            <input
              type="text"
              className="mp-input"
              value={station.nameTh}
              onChange={(e) => updateStation(station.id, { nameTh: e.target.value })}
            />
          </label>
          <label className="mp-field">
            <span>{t.stationCard.nameEn}</span>
            <input
              type="text"
              className="mp-input"
              value={station.nameEn}
              onChange={(e) => updateStation(station.id, { nameEn: e.target.value })}
            />
          </label>
        </div>

        <div className="mp-card-section">
          <div className="mp-section-label">{t.stationCard.passingLines}</div>
          <div className="mp-passing-list">
            {passingLines.map((line) => (
              <span
                key={line.id}
                className="mp-passing-chip"
                style={{ backgroundColor: line.color }}
              >
                {line.mode === 'ferry' && (
                  <Flag
                    size={10}
                    style={{
                      color:
                        line.flagColor && line.flagColor !== line.color
                          ? line.flagColor
                          : '#fff',
                    }}
                  />
                )}
                <span>{line.code}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Platforms (Outbound & Return), Door Side & Live Timetable Departures */}
        <div className="mp-card-section">
          <div className="mp-section-label">
            <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {t.stationCard.platformsTitle}
          </div>
          <div className="mp-platform-list">
            {passingLines.map((line) => {
              const distKm = lineDistanceKm(line, stations);
              const dirIds = getLineStationIds(line);
              const originSt = dirIds[0] ? stations[dirIds[0]] : undefined;
              const destSt =
                dirIds.length > 1 ? stations[dirIds[dirIds.length - 1]] : undefined;

              const outInfo = station.platforms?.find(
                (p) => p.lineId === line.id && (p.direction ?? 'outbound') === 'outbound'
              ) ?? {
                lineId: line.id,
                direction: 'outbound' as const,
                platform: '1',
                doorSide: 'left' as DoorSide,
              };
              const retInfo = station.platforms?.find(
                (p) => p.lineId === line.id && p.direction === 'return'
              ) ?? {
                lineId: line.id,
                direction: 'return' as const,
                platform: '2',
                doorSide: 'left' as DoorSide,
              };

              const offsetMin = computeStationOffsetMin(
                line,
                stations,
                dirIds,
                station.id,
                resolveTimetableProfile(line)
              );
              const depInfo = computeNextDepartures(
                line,
                distKm,
                clockMinutes,
                3,
                'weekday',
                offsetMin
              );

              const destName = destSt
                ? `${destSt.code} ${language === 'th' ? destSt.nameTh : destSt.nameEn}`
                : '';
              const origName = originSt
                ? `${originSt.code} ${language === 'th' ? originSt.nameTh : originSt.nameEn}`
                : '';

              return (
                <div key={line.id} className="mp-platform-item">
                  <div className="mp-pf-line-head">
                    <span
                      className="mp-passing-chip"
                      style={{ backgroundColor: line.color }}
                    >
                      {line.code}
                    </span>
                    {originSt && destSt && (
                      <span className="mp-pf-terminus">
                        {originSt.code} ↔ {destSt.code}
                      </span>
                    )}
                  </div>

                  {/* Outbound direction (→ Destination) */}
                  <div className="mp-pf-dir-block">
                    <span className="mp-pf-dir-label">
                      {language === 'th' ? 'ขาไป' : 'Outbound'}
                      {destName ? ` → ${destName}` : ''}
                    </span>
                    <div className="mp-platform-row">
                      <input
                        type="text"
                        className="mp-input mp-pf-input"
                        value={outInfo.platform}
                        placeholder={t.stationCard.platformLabel}
                        onChange={(e) =>
                          upsertStationPlatform(
                            station.id,
                            line.id,
                            e.target.value,
                            outInfo.doorSide,
                            'outbound'
                          )
                        }
                        maxLength={6}
                      />
                      <select
                        className="mp-select-input mp-door-select"
                        value={outInfo.doorSide}
                        onChange={(e) =>
                          upsertStationPlatform(
                            station.id,
                            line.id,
                            outInfo.platform,
                            e.target.value as DoorSide,
                            'outbound'
                          )
                        }
                      >
                        <option value="left">{t.stationCard.doorLeft}</option>
                        <option value="right">{t.stationCard.doorRight}</option>
                        <option value="both">{t.stationCard.doorBoth}</option>
                      </select>
                    </div>
                  </div>

                  {/* Return direction (→ Origin) */}
                  {dirIds.length >= 2 && (
                    <div className="mp-pf-dir-block">
                      <span className="mp-pf-dir-label">
                        {language === 'th' ? 'ขากลับ' : 'Return'}
                        {origName ? ` → ${origName}` : ''}
                      </span>
                      <div className="mp-platform-row">
                        <input
                          type="text"
                          className="mp-input mp-pf-input"
                          value={retInfo.platform}
                          placeholder={t.stationCard.platformLabel}
                          onChange={(e) =>
                            upsertStationPlatform(
                              station.id,
                              line.id,
                              e.target.value,
                              retInfo.doorSide,
                              'return'
                            )
                          }
                          maxLength={6}
                        />
                        <select
                          className="mp-select-input mp-door-select"
                          value={retInfo.doorSide}
                          onChange={(e) =>
                            upsertStationPlatform(
                              station.id,
                              line.id,
                              retInfo.platform,
                              e.target.value as DoorSide,
                              'return'
                            )
                          }
                        >
                          <option value="left">{t.stationCard.doorLeft}</option>
                          <option value="right">{t.stationCard.doorRight}</option>
                          <option value="both">{t.stationCard.doorBoth}</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="mp-departures-row">
                    {depInfo.status === 'closed' ? (
                      <span className="mp-dep-closed">
                        {t.timetable.periodClosed} · {t.timetable.firstTrip}{' '}
                        <strong>{depInfo.firstDeparture}</strong>
                      </span>
                    ) : (
                      <>
                        <span>{t.stationCard.nextDepartures}:</span>
                        {depInfo.times.map((time, i) => (
                          <strong key={i} className="mp-dep-pill">
                            {time}
                          </strong>
                        ))}
                        <span className={`mp-dep-badge is-${depInfo.status}`}>
                          {depInfo.headwayMin} {t.timetable.minUnit}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="mp-btn-ghost mp-tt-trigger"
          onClick={() => openTimetable(passingLines[0]?.id)}
        >
          <CalendarClock size={14} />
          <span>{t.stationCard.openTimetable}</span>
        </button>

        <div className="mp-card-section">
          <div className="mp-exits-head">
            <span className="mp-section-label">
              <DoorOpen size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {t.stationCard.exitsTitle}
            </span>
            <button
              type="button"
              className="mp-link-btn"
              onClick={() => quickAddExits1234(station.id)}
            >
              {t.stationCard.quickAdd1234}
            </button>
          </div>

          <div className="mp-exits-list">
            {station.exits.length === 0 ? (
              <div className="mp-exits-empty">{t.stationCard.noExits}</div>
            ) : (
              station.exits.map((ex) => (
                <div key={ex.id} className="mp-exit-row">
                  <span className="mp-exit-badge">{ex.label}</span>
                  <span className="mp-exit-desc">
                    {ex.description ? <PipeText text={ex.description} /> : '—'}
                  </span>
                  <button
                    type="button"
                    className="mp-mini-btn is-danger"
                    onClick={() => removeStationExit(station.id, ex.id)}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))
            )}
          </div>

          <form className="mp-exit-form" onSubmit={handleAddExit}>
            <input
              type="text"
              className="mp-input mp-exit-input-label"
              placeholder={t.stationCard.exitLabelPlaceholder}
              value={exitLabel}
              onChange={(e) => setExitLabel(e.target.value)}
              maxLength={10}
            />
            <input
              type="text"
              className="mp-input"
              placeholder={t.stationCard.exitDescPlaceholder}
              value={exitDesc}
              onChange={(e) => setExitDesc(e.target.value)}
            />
            <button type="submit" className="mp-btn-primary mp-exit-add-btn">
              <Plus size={14} />
            </button>
          </form>
        </div>

        <div className="mp-card-footer">
          <button
            type="button"
            className="mp-btn-ghost is-danger"
            onClick={() => {
              if (window.confirm(t.stationCard.confirmDeleteStation)) {
                deleteStation(station.id);
              }
            }}
          >
            <Trash2 size={14} />
            <span>{t.stationCard.deleteStation}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
