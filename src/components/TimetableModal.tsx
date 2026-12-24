import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CalendarClock, Clock, Info, X } from 'lucide-react';
import { getLineStationIds, useTransitStore } from '../store/useTransitStore';
import {
  computeStationOffsetMin,
  formatClockHHMM,
  generateLineTimetable,
  getActiveHeadway,
  getActiveLineSpan,
  getServicePeriod,
  isLineClosedByTerminus,
} from '../utils/clock';
import { type DayType } from '../constants/timetables';
import { TRANSLATIONS } from '../i18n/translations';
import { formatSystemLabel } from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';
import { PipeText } from './PipeText';

export function TimetableModal() {
  const language = useTransitStore((s) => s.language);
  const timetableOpen = useTransitStore((s) => s.timetableOpen);
  const timetableLineId = useTransitStore((s) => s.timetableLineId);
  const closeTimetable = useTransitStore((s) => s.closeTimetable);
  const openTimetable = useTransitStore((s) => s.openTimetable);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);

  const [dayType, setDayType] = useState<DayType>('weekday');
  const [reverseDir, setReverseDir] = useState(false);
  const [stationId, setStationId] = useState<string>('');

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);
  const activeLine =
    (timetableLineId && lines[timetableLineId]) || lineList[0] || undefined;

  const orderedStationIds = useMemo(() => {
    if (!activeLine) return [];
    const base = getLineStationIds(activeLine);
    return reverseDir ? [...base].reverse() : base;
  }, [activeLine, reverseDir]);

  useEffect(() => {
    if (!timetableOpen || !activeLine) return;
    if (selectedStationId && orderedStationIds.includes(selectedStationId)) {
      setStationId(selectedStationId);
    } else if (orderedStationIds.length > 0 && !orderedStationIds.includes(stationId)) {
      setStationId(orderedStationIds[0]);
    }
  }, [timetableOpen, activeLine, selectedStationId, orderedStationIds, stationId]);

  const timetableData = useMemo(() => {
    if (!activeLine) return null;
    const baseIds = getLineStationIds(activeLine);
    const dirIds = reverseDir ? [...baseIds].reverse() : baseIds;
    const chosenId = dirIds.includes(stationId) ? stationId : dirIds[0];
    const offsetMin = chosenId
      ? computeStationOffsetMin(activeLine, stations, dirIds, chosenId, {
          ...generateLineTimetable(activeLine, stations, dayType, 0).profile,
        })
      : 0;
    const tt = generateLineTimetable(activeLine, stations, dayType, offsetMin);
    return { tt, chosenId, dirIds };
  }, [activeLine, stations, dayType, reverseDir, stationId]);

  if (!timetableOpen) return null;

  const normClock = ((clockMinutes % 1440) + 1440) % 1440;
  const originSt = timetableData?.dirIds[0]
    ? stations[timetableData.dirIds[0]]
    : undefined;
  const destSt =
    timetableData && timetableData.dirIds.length > 1
      ? stations[timetableData.dirIds[timetableData.dirIds.length - 1]]
      : undefined;

  const activeSpan = activeLine
    ? getActiveLineSpan(activeLine, stations, normClock)
    : null;
  const closedByTerminus = activeLine
    ? isLineClosedByTerminus(activeLine, stations, normClock)
    : false;
  const isShortTurn = Boolean(
    activeSpan && activeSpan.canOperate && (activeSpan.trimmedOrigin || activeSpan.trimmedDest)
  );
  const livePeriod =
    closedByTerminus
      ? 'closed'
      : timetableData
        ? getServicePeriod(timetableData.tt.profile, normClock, dayType)
        : 'closed';
  const liveHeadway = timetableData
    ? getActiveHeadway(timetableData.tt.profile, normClock, dayType)
    : 0;

  // Find the first upcoming departure relative to current sim clock
  const nextDepMin = timetableData?.tt.allDepartureMinutes.find((m) => {
    const mNorm = ((m % 1440) + 1440) % 1440;
    if (m >= 1440 && normClock >= 1200) return true;
    return mNorm >= normClock;
  });

  const periodLabel: Record<typeof livePeriod, string> = {
    peak: t.timetable.periodPeak,
    'off-peak': t.timetable.periodOffPeak,
    late: t.timetable.periodLate,
    closed: t.timetable.periodClosed,
  };

  return (
    <div
      className="mp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.timetable.title}
      onClick={closeTimetable}
    >
      <div className="mp-modal mp-tt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-modal-head">
          <div className="mp-modal-title">
            <CalendarClock size={18} />
            <h2>{t.timetable.title}</h2>
          </div>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={closeTimetable}
            title={t.timetable.close}
          >
            <X size={18} />
          </button>
        </div>

        {!activeLine || !timetableData ? (
          <div className="mp-tt-empty">{t.timetable.noLines}</div>
        ) : (
          <div className="mp-tt-body">
            {/* Top Controls */}
            <div className="mp-tt-controls">
              <div className="mp-tt-control-row">
                <label className="mp-field mp-tt-field">
                  <span>{t.timetable.lineLabel}</span>
                  <select
                    className="mp-select-input"
                    value={activeLine.id}
                    onChange={(e) => {
                      setReverseDir(false);
                      openTimetable(e.target.value);
                    }}
                  >
                    {lineList.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} · {language === 'th' ? l.nameTh : l.nameEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="mp-field mp-tt-field">
                  <span>{t.timetable.stationLabel}</span>
                  <select
                    className="mp-select-input"
                    value={timetableData.chosenId ?? ''}
                    onChange={(e) => setStationId(e.target.value)}
                    disabled={orderedStationIds.length === 0}
                  >
                    {orderedStationIds.length === 0 ? (
                      <option value="">—</option>
                    ) : (
                      orderedStationIds.map((sid) => {
                        const st = stations[sid];
                        if (!st) return null;
                        return (
                          <option key={sid} value={sid}>
                            {st.code} · {language === 'th' ? st.nameTh : st.nameEn}
                          </option>
                        );
                      })
                    )}
                  </select>
                </label>
              </div>

              <div className="mp-tt-subcontrols">
                <div className="mp-tt-seg-toggle">
                  <button
                    type="button"
                    className={dayType === 'weekday' ? 'is-active' : ''}
                    onClick={() => setDayType('weekday')}
                  >
                    {t.timetable.weekday}
                  </button>
                  <button
                    type="button"
                    className={dayType === 'weekend' ? 'is-active' : ''}
                    onClick={() => setDayType('weekend')}
                  >
                    {t.timetable.weekend}
                  </button>
                </div>

                {orderedStationIds.length >= 2 && (
                  <button
                    type="button"
                    className="mp-btn-ghost mp-tt-dir-btn"
                    onClick={() => setReverseDir((v) => !v)}
                  >
                    <ArrowLeftRight size={13} />
                    <span>
                      {originSt?.code ?? '?'} → {destSt?.code ?? '?'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Line Banner & Summary Stats */}
            <div
              className="mp-tt-banner"
              style={{ borderLeftColor: activeLine.color }}
            >
              <div className="mp-tt-banner-main">
                <span
                  className="mp-line-badge"
                  style={getLineBadgeStyle(activeLine.color)}
                >
                  {activeLine.code}
                </span>
                <div className="mp-tt-banner-info">
                  <div className="mp-tt-line-name">
                    <PipeText
                      text={language === 'th' ? activeLine.nameTh : activeLine.nameEn}
                    />
                  </div>
                  <div className="mp-tt-line-meta">
                    <ModeIcon mode={activeLine.mode} size={12} />
                    <span>{t.modes[activeLine.mode]}</span>
                    {activeLine.system && (
                      <span className="mp-system-tag">
                        {formatSystemLabel(activeLine.system, language)}
                      </span>
                    )}
                    <span className={`mp-tt-status is-${livePeriod}`}>
                      {closedByTerminus
                        ? language === 'th'
                          ? 'ปิดเส้นทาง (เหลือสถานีเปิดไม่ถึง 2 แห่ง)'
                          : 'Suspended (< 2 open stations)'
                        : isShortTurn && activeSpan?.effectiveOriginId && activeSpan?.effectiveDestId
                          ? (() => {
                              const o = stations[activeSpan.effectiveOriginId];
                              const d = stations[activeSpan.effectiveDestId];
                              const oname = (language === 'th' ? o?.nameTh : o?.nameEn) || o?.code || '';
                              const dname = (language === 'th' ? d?.nameTh : d?.nameEn) || d?.code || '';
                              return `${periodLabel[livePeriod]} · ${language === 'th' ? 'ตัดช่วง' : 'Short-turn'}: ${oname} ↔ ${dname}`;
                            })()
                          : periodLabel[livePeriod]}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mp-tt-clock-now">
                <Clock size={12} />
                <span>{formatClockHHMM(normClock)}</span>
              </div>
            </div>

            <div className="mp-tt-stats-grid">
              <div className="mp-tt-stat">
                <span>{t.timetable.firstTrip}</span>
                <strong>{timetableData.tt.firstDeparture}</strong>
              </div>
              <div className="mp-tt-stat">
                <span>{t.timetable.lastTrip}</span>
                <strong>{timetableData.tt.lastDeparture}</strong>
              </div>
              <div className="mp-tt-stat">
                <span>{t.timetable.peakHeadway}</span>
                <strong>
                  {timetableData.tt.profile.peakHeadwayMin} {t.timetable.minUnit}
                </strong>
              </div>
              <div className="mp-tt-stat">
                <span>{t.timetable.offPeakHeadway}</span>
                <strong>
                  {dayType === 'weekend'
                    ? timetableData.tt.profile.weekendHeadwayMin
                    : timetableData.tt.profile.offPeakHeadwayMin}{' '}
                  {t.timetable.minUnit}
                </strong>
              </div>
              <div className="mp-tt-stat">
                <span>{t.timetable.totalTrips}</span>
                <strong>{timetableData.tt.totalTrips}</strong>
              </div>
              <div className="mp-tt-stat">
                <span>{t.timetable.currentHeadway}</span>
                <strong>
                  {livePeriod === 'closed'
                    ? '—'
                    : `${liveHeadway} ${t.timetable.minUnit}`}
                </strong>
              </div>
            </div>

            <div className="mp-tt-ref-note">
              <Info size={13} />
              <span>
                {language === 'th'
                  ? timetableData.tt.profile.referenceTh
                  : timetableData.tt.profile.referenceEn}
                {timetableData.tt.stationOffsetMin > 0
                  ? ` · +${timetableData.tt.stationOffsetMin} ${t.timetable.minUnit} ${t.timetable.fromTerminus}`
                  : ''}
              </span>
            </div>

            {/* Hour-by-hour Departure Grid */}
            <div className="mp-tt-table-wrap">
              {timetableData.tt.groups.length === 0 ? (
                <div className="mp-tt-empty">{t.timetable.noServiceDay}</div>
              ) : (
                <div className="mp-tt-grid">
                  {timetableData.tt.groups.map((grp) => {
                    const isCurrentHour = grp.hour === Math.floor(normClock / 60);
                    return (
                      <div
                        key={grp.hour}
                        className={`mp-tt-row ${isCurrentHour ? 'is-current-hour' : ''}`}
                      >
                        <div className="mp-tt-hour">
                          {String(grp.hour).padStart(2, '0')}
                        </div>
                        <div className="mp-tt-mins">
                          {grp.minutes.map((m, idx) => {
                            const isNext =
                              nextDepMin !== undefined && m.minuteOfDay === nextDepMin;
                            return (
                              <span
                                key={`${grp.hour}-${idx}`}
                                className={`mp-tt-min is-${m.period} ${isNext ? 'is-next' : ''}`}
                                title={`${String(grp.hour).padStart(2, '0')}:${m.mm}`}
                              >
                                {m.mm}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mp-tt-legend">
              <span className="mp-tt-leg-item">
                <i className="is-peak" /> {t.timetable.periodPeak}
              </span>
              <span className="mp-tt-leg-item">
                <i className="is-off-peak" /> {t.timetable.periodOffPeak}
              </span>
              <span className="mp-tt-leg-item">
                <i className="is-late" /> {t.timetable.periodLate}
              </span>
              <span className="mp-tt-leg-item">
                <i className="is-next" /> {t.timetable.nextHighlight}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
