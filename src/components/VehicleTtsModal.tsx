import { useState } from 'react';
import { Clock, Info, Lock, RotateCcw, Unlock, X } from 'lucide-react';
import {
  getLineStationIds,
  getStationCodeForLine,
  useTransitStore,
} from '../store/useTransitStore';
import type { FollowedVehicleSnapshot } from '../store/useFollowStore';
import { resolveTimetableProfile } from '../constants/timetables';
import {
  computeStationOffsetMin,
  computeTotalLineTravelMin,
  formatClockHHMM,
  getEffectiveStationDwellMin,
  parseHHMMToMinutes,
} from '../utils/clock';
import { getLineBadgeStyle } from '../utils/color';
import { stripPipeBreaks } from '../utils/textBreak';
import {
  computeResolvedTripSchedule,
  computeTrainTripVariance,
  formatDeltaLabel,
  getTrainEventNoteDetail,
  getVarianceTone,
} from '../utils/trainSim';
import { MarqueeText } from './MarqueeText';

interface VehicleTtsModalProps {
  open: boolean;
  snapshot: FollowedVehicleSnapshot;
  tripId?: string;
  previewMode?: boolean;
  onClose: () => void;
}

export function VehicleTtsModal({
  open,
  snapshot,
  tripId,
  previewMode = false,
  onClose,
}: VehicleTtsModalProps) {
  const globalLanguage = useTransitStore((s) => s.language);
  const [ttsLang, setTtsLang] = useState<'th' | 'en'>(globalLanguage);
  const language = ttsLang;
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const dayOfWeek = useTransitStore((s) => s.dayOfWeek);
  const trainSimEnabled = useTransitStore((s) => s.trainSimEnabled);
  const trainSimSeed = useTransitStore((s) => s.trainSimSeed);
  const updateLine = useTransitStore((s) => s.updateLine);
  const [editMode, setEditMode] = useState(false);
  const [unlockConfirmOpen, setUnlockConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [activeNote, setActiveNote] = useState<{
    station: string;
    title: string;
    desc: string;
    deltaText: string;
    tone: 'early' | 'warn' | 'late';
  } | null>(null);

  if (!open) return null;
  const line = lines[snapshot.lineId];
  if (!line) return null;

  const matchedTrip = tripId
    ? line.customTrips?.find((tr) => tr.id === tripId)
    : undefined;
  const canEdit = Boolean(matchedTrip);
  const isEditing = canEdit && editMode;
  const hasManualTimes = Boolean(
    matchedTrip?.stationTimes && Object.keys(matchedTrip.stationTimes).length > 0
  );

  const handleUpdateStationTime = (
    sid: string,
    field: 'arr' | 'dep',
    value: string
  ) => {
    if (!matchedTrip) return;
    const prevTimes = matchedTrip.stationTimes ?? {};
    const prevEntry = prevTimes[sid] ?? {};
    const nextEntry = { ...prevEntry };
    if (value) nextEntry[field] = value;
    else delete nextEntry[field];
    const nextTimes = { ...prevTimes };
    if (nextEntry.arr || nextEntry.dep) nextTimes[sid] = nextEntry;
    else delete nextTimes[sid];
    updateLine(line.id, {
      customTrips: (line.customTrips ?? []).map((tr) =>
        tr.id === matchedTrip.id
          ? {
              ...tr,
              stationTimes:
                Object.keys(nextTimes).length > 0 ? nextTimes : undefined,
            }
          : tr
      ),
    });
  };

  const handleResetAllStationTimes = () => {
    if (!matchedTrip) return;
    updateLine(line.id, {
      customTrips: (line.customTrips ?? []).map((tr) =>
        tr.id === matchedTrip.id ? { ...tr, stationTimes: undefined } : tr
      ),
    });
  };

  const fullIds = getLineStationIds(line);
  const activeIds = fullIds.slice(snapshot.startIdx, snapshot.endIdx + 1);
  const orderedIds = snapshot.goingForward ? activeIds : [...activeIds].reverse();
  if (orderedIds.length < 2) {
    return (
      <div
        className="mp-modal-backdrop"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Vehicle TTS Timetable"
      >
        <div
          className="mp-pid-board mp-vtts-board"
          style={{ maxWidth: 440, minHeight: 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mp-pid-header">
            <div className="mp-pid-title-wrap">
              <span
                className={line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                style={getLineBadgeStyle(line.color)}
              >
                {line.routeNumber || line.code || '•'}
              </span>
              <div>
                <div className="mp-pid-station-name">
                  {(language === 'th' ? line.nameTh : line.nameEn) || line.code}
                </div>
                <div className="mp-pid-station-sub">
                  {language === 'th' ? 'ตารางเทียบเวลา TTS' : 'TTS Timetable'}
                </div>
              </div>
            </div>
            <button type="button" className="mp-pid-close" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
          <div className="mp-pid-empty" style={{ padding: '28px 20px' }}>
            {language === 'th'
              ? 'สายนี้ต้องมีอย่างน้อย 2 สถานี (เชื่อมต้นทาง–ปลายทาง) จึงจะเปิดดูและแก้ไขตาราง TTS ได้'
              : 'This line needs at least 2 stations (origin–terminus) to view or edit the TTS timetable.'}
          </div>
        </div>
      </div>
    );
  }

  const profile = resolveTimetableProfile(line);
  const skippedSet = new Set(line.skippedStationIds ?? []);
  const delay = line.mode === 'train' ? Math.max(0, Math.round(snapshot.delayMinutes ?? 0)) : 0;

  const getStName = (id: string) => {
    const st = stations[id];
    if (!st) return id;
    const raw =
      (language === 'th' ? st.nameTh : st.nameEn) ||
      st.nameTh ||
      st.nameEn ||
      getStationCodeForLine(st, line.id) ||
      id;
    return stripPipeBreaks(raw).trim();
  };

  // Compute progress along orderedIds
  const dirU = snapshot.goingForward ? snapshot.u : 1 - snapshot.u;
  const clampedU = Math.max(0, Math.min(1, dirU));
  const rawFracs = snapshot.stationFracs;
  const dirFracs =
    rawFracs && rawFracs.length === orderedIds.length
      ? snapshot.goingForward
        ? rawFracs
        : [...rawFracs].reverse().map((f) => 1 - f)
      : orderedIds.map((_, i) => i / Math.max(1, orderedIds.length - 1));

  let passedIdx = 0;
  for (let i = 0; i < dirFracs.length; i++) {
    if (clampedU >= dirFracs[i] - 0.006) {
      passedIdx = i;
    } else {
      break;
    }
  }
  const atIdx = dirFracs.findIndex((f) => Math.abs(clampedU - f) <= 0.012);
  let nextStopIdx = Math.min(orderedIds.length - 1, passedIdx + (clampedU < 0.985 ? 1 : 0));
  while (nextStopIdx < orderedIds.length - 1 && skippedSet.has(orderedIds[nextStopIdx])) {
    nextStopIdx++;
  }

  // Origin departure reference time
  const totalTravelMin = computeTotalLineTravelMin(line, stations, orderedIds, profile);
  const parsedDep = snapshot.departTime ? parseHHMMToMinutes(snapshot.departTime) : null;
  const parsedArr = snapshot.arriveTime ? parseHHMMToMinutes(snapshot.arriveTime) : null;
  const schedDurMin =
    parsedDep !== null && parsedArr !== null
      ? parsedArr >= parsedDep
        ? parsedArr - parsedDep
        : parsedArr + 1440 - parsedDep
      : totalTravelMin;
  const originSchedMin =
    parsedDep !== null
      ? parsedDep
      : Math.round(clockMinutes - clampedU * totalTravelMin + 1440) % 1440;

  const lineName = (language === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;
  const tripTitle = snapshot.tripLabel || lineName;
  const originName = getStName(orderedIds[0]);
  const destName = getStName(orderedIds[orderedIds.length - 1]);

  const tripVariance =
    line.mode === 'train'
      ? computeTrainTripVariance(
          matchedTrip ?? { id: snapshot.tripLabel || line.id, delayMinutes: delay },
          orderedIds,
          dayOfWeek,
          trainSimSeed,
          trainSimEnabled
        )
      : null;

  const rawOffsets = orderedIds.map((sid, idx) => {
    const rawOffset = computeStationOffsetMin(line, stations, orderedIds, sid, profile, idx);
    const frac = idx / Math.max(1, orderedIds.length - 1);
    return parsedDep !== null && parsedArr !== null
      ? Math.round(Math.min(schedDurMin, Math.max(rawOffset, frac * schedDurMin)))
      : rawOffset;
  });
  const baseDwells = orderedIds.map((sid, idx) => {
    const st = stations[sid];
    const isTerminus = idx === 0 || idx === orderedIds.length - 1;
    const isPass = !isTerminus && skippedSet.has(sid);
    return Math.round(getEffectiveStationDwellMin(st, line, isTerminus, isPass, profile));
  });
  const resolvedSchedule = computeResolvedTripSchedule(
    orderedIds,
    rawOffsets,
    baseDwells,
    originSchedMin,
    matchedTrip?.stationTimes,
    skippedSet
  );

  const rows = orderedIds.map((sid, idx) => {
    const st = stations[sid];
    const isTerminus = idx === 0 || idx === orderedIds.length - 1;
    const isPass = !isTerminus && skippedSet.has(sid);
    const dwellMin = baseDwells[idx];
    const manual = matchedTrip?.stationTimes?.[sid];
    const manualArrMin = manual?.arr ? parseHHMMToMinutes(manual.arr) : null;
    const manualDepMin = manual?.dep ? parseHHMMToMinutes(manual.dep) : null;

    const schedArrMin = resolvedSchedule[idx].schedArrMin;
    const schedDepMin = resolvedSchedule[idx].schedDepMin;

    const sv = tripVariance?.[idx];
    const isReached = previewMode || idx <= passedIdx || atIdx === idx;
    const knownDelta =
      tripVariance && !previewMode
        ? (tripVariance[Math.min(passedIdx, orderedIds.length - 1)]?.depDeltaMin ?? delay)
        : delay;
    const arrDelta = isReached ? (sv ? sv.arrDeltaMin : delay) : knownDelta;
    const depDelta = isReached ? (sv ? sv.depDeltaMin : delay) : knownDelta;
    const eventDetail =
      isReached && sv?.eventKind ? getTrainEventNoteDetail(sv.eventKind) : null;
    const eventText = eventDetail
      ? language === 'th'
        ? eventDetail.labelTh
        : eventDetail.labelEn
      : undefined;

    const actArrMin = (schedArrMin + arrDelta + 1440) % 1440;
    const actDepMin = (schedDepMin + depDelta + 1440) % 1440;
    const displayDelta = idx === 0 ? depDelta : arrDelta;

    const effectiveDwellMin =
      !isPass && !isTerminus && manualArrMin !== null && manualDepMin !== null
        ? manualDepMin >= manualArrMin
          ? manualDepMin - manualArrMin
          : manualDepMin + 1440 - manualArrMin
        : dwellMin;

    let statusText: string;
    let statusKind: 'pass' | 'departed' | 'boarding' | 'ontime' | 'delayed' | 'early';
    if (previewMode) {
      if (isPass) {
        statusText = language === 'th' ? 'ผ่านไม่จอด' : 'PASS';
        statusKind = 'pass';
      } else if (eventText) {
        statusText = eventText;
        statusKind =
          sv?.eventKind === 'recovery'
            ? 'early'
            : arrDelta > 0 || depDelta > 0
              ? 'delayed'
              : 'ontime';
      } else if (displayDelta < 0) {
        statusText = language === 'th' ? 'ก่อนเวลา (รอออก)' : 'Early (wait)';
        statusKind = 'early';
      } else if (displayDelta > 0) {
        statusText = language === 'th' ? `ล่าช้า +${displayDelta} นาที` : `+${displayDelta} min`;
        statusKind = 'delayed';
      } else {
        statusText = language === 'th' ? 'ตามตาราง' : 'On schedule';
        statusKind = 'ontime';
      }
    } else if (isPass) {
      statusText = language === 'th' ? 'ผ่านไม่จอด' : 'PASS';
      statusKind = 'pass';
    } else if (atIdx === idx) {
      if (idx === orderedIds.length - 1) {
        statusText = language === 'th' ? 'ถึงปลายทาง' : 'Arrived';
        statusKind = arrDelta > 0 ? 'delayed' : 'early';
      } else {
        statusText =
          arrDelta < 0
            ? language === 'th'
              ? 'เข้าก่อนเวลา (รอออก)'
              : 'Early · holding'
            : language === 'th'
              ? 'กำลังจอด'
              : 'Boarding';
        statusKind = arrDelta < 0 ? 'early' : 'boarding';
      }
    } else if (idx < passedIdx || (idx === passedIdx && atIdx !== idx && clampedU > dirFracs[idx] + 0.012)) {
      statusText = language === 'th' ? 'ผ่านแล้ว' : 'Passed';
      statusKind = 'departed';
    } else if (eventText) {
      statusText = eventText;
      statusKind = sv?.eventKind === 'recovery' ? 'early' : 'delayed';
    } else if (idx === nextStopIdx) {
      statusText =
        displayDelta > 0
          ? language === 'th'
            ? `ถัดไป (+${displayDelta} นาที)`
            : `Next (+${displayDelta}m)`
          : displayDelta < 0
            ? language === 'th'
              ? `ถัดไป (${displayDelta} นาที)`
              : `Next (${displayDelta}m)`
            : language === 'th'
              ? 'สถานีถัดไป'
              : 'Next stop';
      statusKind = displayDelta > 0 ? 'delayed' : displayDelta < 0 ? 'early' : 'boarding';
    } else if (displayDelta > 0) {
      statusText = language === 'th' ? `ล่าช้า +${displayDelta} นาที` : `+${displayDelta} min`;
      statusKind = 'delayed';
    } else if (displayDelta < 0) {
      statusText = language === 'th' ? `ก่อนเวลา ${displayDelta} นาที` : `${displayDelta} min`;
      statusKind = 'early';
    } else {
      statusText = language === 'th' ? 'ตามตาราง' : 'On schedule';
      statusKind = 'ontime';
    }

    const isPassed =
      !previewMode &&
      (idx < passedIdx || (idx === passedIdx && atIdx !== idx && clampedU > dirFracs[idx] + 0.012));

    return {
      key: `${sid}-${idx}`,
      sid,
      order: idx + 1,
      code: st ? getStationCodeForLine(st, line.id) : '',
      name: getStName(sid),
      isPass,
      isPassed,
      isOrigin: idx === 0,
      isDest: idx === orderedIds.length - 1,
      isCurrent: !previewMode && (atIdx === idx || idx === nextStopIdx),
      dwellMin: effectiveDwellMin,
      manualArr: manual?.arr ?? '',
      manualDep: manual?.dep ?? '',
      schedArr: idx === 0 ? '—' : formatClockHHMM(schedArrMin),
      schedDep: idx === orderedIds.length - 1 || isPass ? '—' : formatClockHHMM(schedDepMin),
      actualArr: idx > 0 && arrDelta !== 0 ? formatClockHHMM(actArrMin) : undefined,
      actualDep:
        idx < orderedIds.length - 1 && !isPass && depDelta !== 0
          ? formatClockHHMM(actDepMin)
          : undefined,
      diffKind: isPass
        ? ('pass' as const)
        : line.mode === 'train'
          ? getVarianceTone(displayDelta)
          : ('ontime' as const),
      diffText: isPass
        ? language === 'th'
          ? 'ผ่าน'
          : 'PASS'
        : line.mode === 'train'
          ? formatDeltaLabel(displayDelta, language)
          : language === 'th'
            ? 'ตามตาราง'
            : 'Scheduled',
      eventNote: eventDetail
        ? {
            station: getStName(sid),
            title: language === 'th' ? eventDetail.labelTh : eventDetail.labelEn,
            desc: language === 'th' ? eventDetail.descTh : eventDetail.descEn,
            deltaText: formatDeltaLabel(displayDelta, language),
            tone: getVarianceTone(displayDelta),
          }
        : null,
      statusText,
      statusKind,
    };
  });

  return (
    <div
      className="mp-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Vehicle TTS Timetable"
    >
      <div className="mp-pid-board mp-vtts-board" onClick={(e) => e.stopPropagation()}>
        <div className="mp-pid-header">
          <div className="mp-pid-title-wrap">
            <span
              className={line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
              style={getLineBadgeStyle(line.color)}
            >
              {line.routeNumber || line.code || '•'}
            </span>
            <div>
              <div className="mp-pid-station-name">{tripTitle}</div>
              <div className="mp-pid-station-sub">
                {language === 'th'
                  ? `ตารางเทียบเวลา TTS · ${originName} – ${destName}`
                  : `TTS Timetable · ${originName} – ${destName}`}
              </div>
            </div>
          </div>
          <div className="mp-pid-header-right">
            {canEdit && (
              <button
                type="button"
                className={`mp-pid-lang-btn ${isEditing ? 'is-active' : ''}`}
                onClick={() => {
                  if (isEditing) {
                    setEditMode(false);
                    setUnlockConfirmOpen(false);
                  } else {
                    setResetConfirmOpen(false);
                    setUnlockConfirmOpen((v) => !v);
                  }
                }}
                title={
                  isEditing
                    ? language === 'th'
                      ? 'ล็อคตารางเวลา'
                      : 'Lock timetable'
                    : language === 'th'
                      ? 'ปลดล็อคเพื่อแก้ไขเวลาถึง/ออกรายสถานี'
                      : 'Unlock to edit per-station times'
                }
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                {isEditing ? <Unlock size={12} /> : <Lock size={12} />}
                <span>
                  {language === 'th'
                    ? isEditing
                      ? 'ล็อค'
                      : 'ปลดล็อค'
                    : isEditing
                      ? 'Lock'
                      : 'Unlock'}
                </span>
              </button>
            )}
            {canEdit && hasManualTimes && isEditing && (
              <button
                type="button"
                className="mp-pid-lang-btn"
                onClick={() => {
                  setUnlockConfirmOpen(false);
                  setResetConfirmOpen((v) => !v);
                }}
                title={language === 'th' ? 'ล้างเวลาที่ตั้งไว้ทั้งหมด กลับไปคำนวณอัตโนมัติ' : 'Reset all times to auto'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <RotateCcw size={12} />
                <span>{language === 'th' ? 'รีเซ็ต' : 'Reset'}</span>
              </button>
            )}
            <div className="mp-pid-clock">
              <Clock size={14} />
              <span>{formatClockHHMM(clockMinutes)}</span>
            </div>
            <button
              type="button"
              className="mp-pid-lang-btn"
              onClick={() => setTtsLang((l) => (l === 'th' ? 'en' : 'th'))}
            >
              {ttsLang === 'th' ? 'EN' : 'TH'}
            </button>
            <button type="button" className="mp-pid-close" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </div>

        {canEdit && unlockConfirmOpen && !isEditing && (
          <div className="mp-vtts-confirm-bar" role="alert">
            <span>
              {language === 'th'
                ? 'แน่ใจว่าต้องการปลดล็อคเพื่อแก้ไขเวลาสถานีหรือไม่?'
                : 'Are you sure you want to unlock and edit station times?'}
            </span>
            <div className="mp-vtts-confirm-actions">
              <button
                type="button"
                className="mp-pid-lang-btn is-active"
                onClick={() => {
                  setEditMode(true);
                  setUnlockConfirmOpen(false);
                }}
              >
                {language === 'th' ? 'ยืนยันปลดล็อค' : 'Confirm unlock'}
              </button>
              <button
                type="button"
                className="mp-pid-lang-btn"
                onClick={() => setUnlockConfirmOpen(false)}
              >
                {language === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {canEdit && resetConfirmOpen && isEditing && (
          <div className="mp-vtts-confirm-bar is-warn" role="alert">
            <span>
              {language === 'th'
                ? 'ยืนยันล้างเวลาที่ปรับไว้ทั้งหมดและกลับไปคำนวณอัตโนมัติ?'
                : 'Reset all edited times back to automatic calculation?'}
            </span>
            <div className="mp-vtts-confirm-actions">
              <button
                type="button"
                className="mp-pid-lang-btn is-active"
                onClick={() => {
                  handleResetAllStationTimes();
                  setResetConfirmOpen(false);
                }}
              >
                {language === 'th' ? 'ยืนยันรีเซ็ต' : 'Confirm reset'}
              </button>
              <button
                type="button"
                className="mp-pid-lang-btn"
                onClick={() => setResetConfirmOpen(false)}
              >
                {language === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {activeNote && (
          <div className={`mp-tts-note-banner is-${activeNote.tone}`} role="status">
            <div className="mp-tts-note-banner-text">
              <strong>
                {activeNote.station} · {activeNote.title} ({activeNote.deltaText})
              </strong>
              <span>{activeNote.desc}</span>
            </div>
            <button
              type="button"
              className="mp-pid-lang-btn"
              onClick={() => setActiveNote(null)}
            >
              {language === 'th' ? 'ปิด' : 'Close'}
            </button>
          </div>
        )}

        <div className="mp-pid-table-wrap">
          <div className="mp-pid-rows">
            <div className="mp-vtts-cols">
              <span className="is-center">#</span>
              <span>{language === 'th' ? 'สถานี' : 'STATION'}</span>
              <span className="is-center">{language === 'th' ? 'ถึง' : 'ARR'}</span>
              <span className="is-center">{language === 'th' ? 'ออก' : 'DEP'}</span>
              <span className="is-center">{language === 'th' ? 'จอด' : 'DWELL'}</span>
              <span className="is-center">{language === 'th' ? 'เทียบเวลา' : 'VARIANCE'}</span>
              <span className="is-center">{language === 'th' ? 'สถานะ' : 'STATUS'}</span>
            </div>
            {rows.map((r) => (
              <div
                key={r.key}
                className={`mp-vtts-row ${r.isPass ? 'is-pass' : ''} ${
                  r.isPassed || r.statusKind === 'departed' ? 'is-departed' : ''
                } ${r.isCurrent ? 'is-current' : ''}`}
              >
                <div className="mp-tts-cell is-center" style={{ color: '#94a3b8', fontSize: 11.5 }}>
                  {r.order}
                </div>
                <div className="mp-pid-dest">
                  <MarqueeText text={r.code ? `${r.code} ${r.name}` : r.name}>
                    {r.code ? (
                      <span style={{ color: '#94a3b8', fontSize: 11, marginRight: 6 }}>
                        {r.code}
                      </span>
                    ) : null}
                    <strong>{r.name}</strong>
                  </MarqueeText>
                </div>
                <div className="mp-tts-cell is-center">
                  {isEditing && !r.isOrigin ? (
                    <input
                      type="time"
                      className={`mp-vtts-time-input ${r.manualArr ? 'is-custom' : ''}`}
                      value={r.manualArr || r.schedArr}
                      onChange={(e) => handleUpdateStationTime(r.sid, 'arr', e.target.value)}
                    />
                  ) : (
                    <span className={`mp-tts-time is-${r.diffKind}`}>
                      {r.actualArr ?? r.schedArr}
                    </span>
                  )}
                </div>
                <div className="mp-tts-cell is-center">
                  {isEditing && !r.isDest && !r.isPass ? (
                    <input
                      type="time"
                      className={`mp-vtts-time-input ${r.manualDep ? 'is-custom' : ''}`}
                      value={r.manualDep || r.schedDep}
                      onChange={(e) => handleUpdateStationTime(r.sid, 'dep', e.target.value)}
                    />
                  ) : (
                    <span className={`mp-tts-time is-${r.diffKind}`}>
                      {r.actualDep ?? r.schedDep}
                    </span>
                  )}
                </div>
                <div className="mp-tts-cell is-center">
                  <span
                    className={`mp-tts-dwell-pill ${
                      r.isPass ? 'is-pass' : r.dwellMin >= 5 ? 'is-long' : ''
                    }`}
                  >
                    {r.isPass
                      ? language === 'th'
                        ? 'ผ่าน'
                        : 'PASS'
                      : r.dwellMin > 0
                        ? `${r.dwellMin} ${language === 'th' ? 'นาที' : 'm'}`
                        : '—'}
                  </span>
                </div>
                <div className="mp-tts-cell is-center">
                  <span className={`mp-tts-diff is-${r.diffKind}`}>
                    {r.diffText}
                  </span>
                </div>
                <div className="mp-tts-cell is-right">
                  {r.eventNote ? (
                    <button
                      type="button"
                      className={`mp-tts-note-btn is-${r.eventNote.tone}`}
                      onClick={() => setActiveNote(r.eventNote)}
                      title={language === 'th' ? 'คลิกดูหมายเหตุเหตุการณ์' : 'View event note'}
                    >
                      <Info size={11} />
                      <span>{r.eventNote.title}</span>
                    </button>
                  ) : (
                    <span className={`mp-pid-status is-${r.statusKind}`} style={{ fontSize: 11 }}>
                      <MarqueeText text={r.statusText} />
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
