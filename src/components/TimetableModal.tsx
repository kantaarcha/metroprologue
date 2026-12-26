import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CalendarClock, Clock, Copy, Info, Plus, Trash2, X } from 'lucide-react';
import { getLineStationIds, useTransitStore } from '../store/useTransitStore';
import {
  computeStationOffsetMin,
  formatClockHHMM,
  generateLineTimetable,
  getActiveHeadway,
  getActiveLineSpan,
  getServicePeriod,
  isLineClosedByTerminus,
  parseHHMMToMinutes,
} from '../utils/clock';
import { type DayType } from '../constants/timetables';
import { TRANSLATIONS } from '../i18n/translations';
import {
  formatSystemLabel,
  TRAIN_SERVICE_TIER_LABELS,
  type ScheduledTrip,
  type TrainServiceTier,
} from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';
import { PipeText } from './PipeText';
import { VehicleTtsModal } from './VehicleTtsModal';

function computeTripDurationLabel(departTime: string, arriveTime: string, lang: 'th' | 'en'): string | null {
  const d = parseHHMMToMinutes(departTime);
  const a = parseHHMMToMinutes(arriveTime);
  if (d === null || a === null) return null;
  const diff = a >= d ? a - d : a + 1440 - d;
  if (diff <= 0) return null;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (lang === 'th') {
    return h > 0 ? (m > 0 ? `${h} ชม. ${m} นาที` : `${h} ชม.`) : `${m} นาที`;
  }
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export function TimetableModal() {
  const language = useTransitStore((s) => s.language);
  const timetableOpen = useTransitStore((s) => s.timetableOpen);
  const timetableLineId = useTransitStore((s) => s.timetableLineId);
  const closeTimetable = useTransitStore((s) => s.closeTimetable);
  const openTimetable = useTransitStore((s) => s.openTimetable);
  const updateLine = useTransitStore((s) => s.updateLine);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);
  const trainSimEnabled = useTransitStore((s) => s.trainSimEnabled);
  const toggleTrainSim = useTransitStore((s) => s.toggleTrainSim);
  const rerollTrainSim = useTransitStore((s) => s.rerollTrainSim);

  const [dayType, setDayType] = useState<DayType>('weekday');
  const [reverseDir, setReverseDir] = useState(false);
  const [stationId, setStationId] = useState<string>('');
  const [tripLabel, setTripLabel] = useState('');
  const [tripDir, setTripDir] = useState<'outbound' | 'return'>('outbound');
  const [tripTier, setTripTier] = useState<TrainServiceTier>('rapid');
  const [tripDelay, setTripDelay] = useState('0');
  const [tripDepart, setTripDepart] = useState('06:30');
  const [tripArrive, setTripArrive] = useState('08:15');
  const [showCustomForOther, setShowCustomForOther] = useState(false);
  const [ttsTrip, setTtsTrip] = useState<ScheduledTrip | null>(null);

  const t = TRANSLATIONS[language];
  const lineList = Object.values(lines);
  const activeLine =
    (timetableLineId && lines[timetableLineId]) || lineList[0] || undefined;

  const customTrips = useMemo(() => {
    const raw = activeLine?.customTrips ?? [];
    return [...raw].sort((a, b) => (a.departTime || '').localeCompare(b.departTime || ''));
  }, [activeLine?.customTrips]);

  const handleAddTrip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLine || !tripDepart || !tripArrive) return;
    const parsedDelay = Math.max(0, Math.min(360, Math.round(Number(tripDelay) || 0)));
    const nextTrip: ScheduledTrip = {
      id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: tripLabel.trim() || undefined,
      direction: tripDir,
      serviceTier: activeLine.mode === 'train' ? tripTier : undefined,
      delayMinutes: activeLine.mode === 'train' && parsedDelay > 0 ? parsedDelay : undefined,
      departTime: tripDepart,
      arriveTime: tripArrive,
    };
    updateLine(activeLine.id, {
      customTrips: [...(activeLine.customTrips ?? []), nextTrip],
    });
    setTripLabel('');
    setTripDelay('0');
  };

  const handleRemoveTrip = (tripId: string) => {
    if (!activeLine) return;
    updateLine(activeLine.id, {
      customTrips: (activeLine.customTrips ?? []).filter((tr) => tr.id !== tripId),
    });
  };

  const handleDuplicateTrip = (tr: ScheduledTrip) => {
    if (!activeLine) return;
    const d = parseHHMMToMinutes(tr.departTime);
    const a = parseHHMMToMinutes(tr.arriveTime);
    const nextDepart = d !== null ? formatClockHHMM((d + 60) % 1440) : tr.departTime;
    const nextArrive = a !== null ? formatClockHHMM((a + 60) % 1440) : tr.arriveTime;
    const clone: ScheduledTrip = {
      ...tr,
      id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      departTime: nextDepart,
      arriveTime: nextArrive,
      delayMinutes: undefined,
    };
    updateLine(activeLine.id, {
      customTrips: [...(activeLine.customTrips ?? []), clone],
    });
  };

  const handleUpdateTripDelay = (tripId: string, nextDelay: number) => {
    if (!activeLine) return;
    const clamped = Math.max(0, Math.min(360, Math.round(nextDelay || 0)));
    updateLine(activeLine.id, {
      customTrips: (activeLine.customTrips ?? []).map((tr) =>
        tr.id === tripId ? { ...tr, delayMinutes: clamped > 0 ? clamped : undefined } : tr
      ),
    });
  };

  const handleSimulateDelays = () => {
    if (!activeLine || !activeLine.customTrips?.length) return;
    const steps = [5, 10, 15, 20, 25, 30];
    updateLine(activeLine.id, {
      customTrips: activeLine.customTrips.map((tr) => ({
        ...tr,
        delayMinutes: steps[Math.floor(Math.random() * steps.length)],
      })),
    });
  };

  const handleClearDelays = () => {
    if (!activeLine || !activeLine.customTrips?.length) return;
    updateLine(activeLine.id, {
      customTrips: activeLine.customTrips.map((tr) => ({
        ...tr,
        delayMinutes: undefined,
      })),
    });
  };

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
    <>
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
                {activeLine.routeNumber ? (
                  <span
                    className="mp-line-num-circle"
                    style={getLineBadgeStyle(activeLine.color)}
                  >
                    {activeLine.routeNumber}
                  </span>
                ) : activeLine.code ? (
                  <span
                    className="mp-line-badge"
                    style={getLineBadgeStyle(activeLine.color)}
                  >
                    {activeLine.code}
                  </span>
                ) : null}
                <div className="mp-tt-banner-info">
                  <div className="mp-tt-line-name">
                    <PipeText
                      text={language === 'th' ? activeLine.nameTh : activeLine.nameEn}
                    />
                  </div>
                  <div className="mp-tt-line-meta">
                    <ModeIcon mode={activeLine.mode} size={12} />
                    <span>{t.modes[activeLine.mode]}</span>
                    {activeLine.routeNumber && activeLine.code && (
                      <span
                        className="mp-line-code-chip"
                        style={getLineBadgeStyle(activeLine.color)}
                      >
                        {activeLine.code}
                      </span>
                    )}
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

            {/* Custom Origin -> Destination Scheduled Trips (Required/Default for Train) */}
            {(activeLine.mode === 'train' || showCustomForOther || customTrips.length > 0) ? (
              <div className="mp-tt-custom-box">
                <div className="mp-tt-custom-head">
                  <strong>
                    {language === 'th'
                      ? activeLine.mode === 'train'
                        ? 'ตารางเวลารถไฟ (ออกต้นทาง → ถึงปลายทาง)'
                        : 'ตารางเวลาแบบกำหนดเอง (ออกต้นทาง → ถึงปลายทาง)'
                      : activeLine.mode === 'train'
                        ? 'Train Schedule (Origin Departure → Arrival)'
                        : 'Custom Trips (Origin → Destination)'}
                  </strong>
                  <span className="mp-tt-custom-count" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>
                      {customTrips.length} {language === 'th' ? 'เที่ยว' : 'trips'}
                    </span>
                    {activeLine.mode === 'train' && customTrips.length > 0 && (
                      <>
                        <button
                          type="button"
                          className={`mp-sim-pill ${trainSimEnabled ? 'is-active' : ''}`}
                          onClick={toggleTrainSim}
                          title={
                            language === 'th'
                              ? 'เปิด/ปิดจำลองความคลาดเคลื่อนเวลา (ก่อนเวลา / ล่าช้า / เหตุการณ์)'
                              : 'Toggle deterministic early/delay/event simulation'
                          }
                        >
                          {language === 'th'
                            ? trainSimEnabled
                              ? 'จำลองเหตุการณ์: เปิด'
                              : 'จำลองเหตุการณ์: ปิด'
                            : trainSimEnabled
                              ? 'Sim: ON'
                              : 'Sim: OFF'}
                        </button>
                        {trainSimEnabled && (
                          <button
                            type="button"
                            className="mp-link-btn"
                            style={{ fontSize: 10.5 }}
                            onClick={rerollTrainSim}
                          >
                            {language === 'th' ? 'สุ่มวันใหม่' : 'New day'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="mp-link-btn"
                          style={{ fontSize: 10.5 }}
                          onClick={handleSimulateDelays}
                        >
                          {language === 'th' ? 'สุ่มดีเลย์' : 'Sim delay'}
                        </button>
                        <button
                          type="button"
                          className="mp-link-btn"
                          style={{ fontSize: 10.5, opacity: 0.8 }}
                          onClick={handleClearDelays}
                        >
                          {language === 'th' ? 'ล้างดีเลย์' : 'Clear'}
                        </button>
                      </>
                    )}
                  </span>
                </div>

                <form className="mp-tt-custom-form" onSubmit={handleAddTrip}>
                  <input
                    type="text"
                    className="mp-input mp-tt-trip-label"
                    placeholder={language === 'th' ? 'เลขขบวน/ชื่อเที่ยว (ไม่บังคับ)' : 'Train no. / label (opt.)'}
                    value={tripLabel}
                    onChange={(e) => setTripLabel(e.target.value)}
                    maxLength={24}
                  />
                  {activeLine.mode === 'train' && (
                    <select
                      className="mp-select-input"
                      value={tripTier}
                      onChange={(e) => setTripTier(e.target.value as TrainServiceTier)}
                      style={{ height: 34, fontSize: 12 }}
                    >
                      {(Object.keys(TRAIN_SERVICE_TIER_LABELS) as TrainServiceTier[]).map((tier) => (
                        <option key={tier} value={tier}>
                          {TRAIN_SERVICE_TIER_LABELS[tier][language]}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    className="mp-select-input"
                    value={tripDir}
                    onChange={(e) => setTripDir(e.target.value as 'outbound' | 'return')}
                    style={{ height: 34, fontSize: 12 }}
                  >
                    <option value="outbound">{language === 'th' ? 'ขาไป' : 'Outbound'}</option>
                    <option value="return">{language === 'th' ? 'ขากลับ' : 'Return'}</option>
                  </select>
                  <label className="mp-tt-time-field">
                    <span>{language === 'th' ? 'ออกต้นทาง' : 'Depart'}</span>
                    <input
                      type="time"
                      className="mp-input"
                      value={tripDepart}
                      onChange={(e) => setTripDepart(e.target.value)}
                      required
                    />
                  </label>
                  <label className="mp-tt-time-field">
                    <span>{language === 'th' ? 'ถึงปลายทาง' : 'Arrive'}</span>
                    <input
                      type="time"
                      className="mp-input"
                      value={tripArrive}
                      onChange={(e) => setTripArrive(e.target.value)}
                      required
                    />
                  </label>
                  {activeLine.mode === 'train' && (
                    <label className="mp-tt-time-field">
                      <span>{language === 'th' ? 'ช้า (นาที)' : 'Delay'}</span>
                      <input
                        type="number"
                        className="mp-input"
                        min={0}
                        max={360}
                        style={{ width: 64 }}
                        value={tripDelay}
                        onChange={(e) => setTripDelay(e.target.value)}
                      />
                    </label>
                  )}
                  <button type="submit" className="mp-btn-primary mp-tt-add-trip">
                    <Plus size={14} />
                    <span>{language === 'th' ? 'เพิ่มเที่ยว' : 'Add'}</span>
                  </button>
                </form>

                {customTrips.length === 0 ? (
                  <div className="mp-tt-custom-empty">
                    {language === 'th'
                      ? 'ยังไม่ได้กำหนดเที่ยวรถไฟ — ใส่เวลาออกต้นทางและเวลาถึงปลายทางด้านบนเพื่อเพิ่ม'
                      : 'No scheduled train trips yet — enter origin departure and arrival times above.'}
                  </div>
                ) : (
                  <div className="mp-tt-trip-list">
                    {customTrips.map((tr) => {
                      const dur = computeTripDurationLabel(tr.departTime, tr.arriveTime, language);
                      const dirLabel =
                        tr.direction === 'return'
                          ? language === 'th'
                            ? 'ขากลับ'
                            : 'Return'
                          : language === 'th'
                            ? 'ขาไป'
                            : 'Outbound';
                      const tierText =
                        activeLine.mode === 'train' && tr.serviceTier
                          ? TRAIN_SERVICE_TIER_LABELS[tr.serviceTier][language]
                          : '';
                      const delay = activeLine.mode === 'train' ? tr.delayMinutes ?? 0 : 0;
                      return (
                        <div key={tr.id} className="mp-tt-trip-row">
                          <span className="mp-tt-trip-name">
                            {tierText && (
                              <strong style={{ marginRight: 4, fontSize: 11, opacity: 0.9 }}>
                                {tierText}
                              </strong>
                            )}
                            {tr.label || (language === 'th' ? 'เที่ยวรถ' : 'Trip')}{' '}
                            <small style={{ opacity: 0.65, fontWeight: 500 }}>({dirLabel})</small>
                          </span>
                          <span className="mp-tt-trip-times">
                            <strong>{tr.departTime}</strong>
                            <span className="mp-tt-arrow">→</span>
                            <strong>{tr.arriveTime}</strong>
                          </span>
                          {activeLine.mode === 'train' ? (
                            <input
                              type="number"
                              min={0}
                              max={360}
                              className="mp-input"
                              title={language === 'th' ? 'เวลาดีเลย์ (นาที)' : 'Delay (minutes)'}
                              value={delay}
                              onChange={(e) =>
                                handleUpdateTripDelay(tr.id, Number(e.target.value))
                              }
                              style={{
                                width: 54,
                                height: 24,
                                fontSize: 11,
                                padding: '0 4px',
                                textAlign: 'center',
                                borderColor: delay > 0 ? '#f59e0b' : undefined,
                                color: delay > 0 ? '#b45309' : undefined,
                              }}
                            />
                          ) : (
                            <span className="mp-tt-trip-dur">{dur || '—'}</span>
                          )}
                          <div className="mp-tt-trip-actions">
                            <button
                              type="button"
                              className={`mp-mini-btn mp-tt-tts-btn ${
                                tr.stationTimes && Object.keys(tr.stationTimes).length > 0
                                  ? 'is-custom'
                                  : ''
                              }`}
                              onClick={() => setTtsTrip(tr)}
                              title={
                                language === 'th'
                                  ? 'เปิดดู/แก้ไขตาราง TTS รายสถานีของขบวนนี้'
                                  : 'View / edit per-station TTS timetable for this trip'
                              }
                            >
                              TTS
                            </button>
                            <button
                              type="button"
                              className="mp-mini-btn"
                              onClick={() => handleDuplicateTrip(tr)}
                              title={
                                language === 'th'
                                  ? 'คัดลอกเที่ยวนี้ (+1 ชม.)'
                                  : 'Duplicate trip (+1 hr)'
                              }
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              type="button"
                              className="mp-mini-btn mp-danger-btn"
                              onClick={() => handleRemoveTrip(tr.id)}
                              title={language === 'th' ? 'ลบเที่ยวนี้' : 'Delete trip'}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="mp-tt-custom-toggle-row">
                <button
                  type="button"
                  className="mp-link-btn"
                  onClick={() => setShowCustomForOther(true)}
                >
                  <Plus size={12} />
                  <span>
                    {language === 'th'
                      ? 'กำหนดเวลาออกต้นทาง → ถึงปลายทางเอง'
                      : 'Add custom departure → arrival times'}
                  </span>
                </button>
              </div>
            )}

            {/* Hour-by-hour Departure Grid (metro/headway lines only — hidden for train/customTrips) */}
            {activeLine.mode !== 'train' && customTrips.length === 0 && (
            <>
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
            </>
            )}
          </div>
        )}
      </div>
    </div>
    {ttsTrip && activeLine && (() => {
      const fullIds = getLineStationIds(activeLine);
      const isReturn = ttsTrip.direction === 'return';
      const liveTrip =
        activeLine.customTrips?.find((tr) => tr.id === ttsTrip.id) ?? ttsTrip;
      return (
        <VehicleTtsModal
          open
          tripId={liveTrip.id}
          previewMode
          snapshot={{
            key: `preview-${liveTrip.id}`,
            lineId: activeLine.id,
            mode: activeLine.mode,
            goingForward: !isReturn,
            u: isReturn ? 1 : 0,
            startIdx: 0,
            endIdx: Math.max(0, fullIds.length - 1),
            tripLabel: liveTrip.label,
            serviceTier: liveTrip.serviceTier,
            delayMinutes: liveTrip.delayMinutes,
            departTime: liveTrip.departTime,
            arriveTime: liveTrip.arriveTime,
            coord: [0, 0],
          }}
          onClose={() => setTtsTrip(null)}
        />
      );
    })()}
    </>
  );
}
