import { Fragment, useState } from 'react';
import { X } from 'lucide-react';
import {
  getLineStationIds,
  getLinesStoppingStation,
  getStationCodeForLine,
  useTransitStore,
} from '../store/useTransitStore';
import { useFollowStore } from '../store/useFollowStore';
import { resolveTimetableProfile } from '../constants/timetables';
import { computeTotalLineTravelMin, formatClockHHMM, parseHHMMToMinutes } from '../utils/clock';
import { segmentThaiWords, splitPipeLines } from '../utils/textBreak';
import { getLineBadgeStyle } from '../utils/color';
import { VehicleTtsModal } from './VehicleTtsModal';
import { MarqueeText } from './MarqueeText';

export function VehicleFollowCard() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const clockMinutes = useTransitStore((s) => s.clockMinutes);
  const snapshot = useFollowStore((s) => s.snapshot);
  const stopFollowing = useFollowStore((s) => s.stopFollowing);
  const [ttsOpen, setTtsOpen] = useState(false);

  if (!snapshot) return null;
  const line = lines[snapshot.lineId];
  if (!line) return null;

  const fullIds = getLineStationIds(line);
  const activeIds = fullIds.slice(snapshot.startIdx, snapshot.endIdx + 1);
  const orderedIds = snapshot.goingForward ? activeIds : [...activeIds].reverse();
  const stopCount = orderedIds.length;

  const getStName = (id?: string) => {
    const st = id ? stations[id] : undefined;
    if (!st) return '—';
    return (
      (language === 'th' ? st.nameTh : st.nameEn) ||
      st.nameTh ||
      st.nameEn ||
      getStationCodeForLine(st, line.id) ||
      '—'
    );
  };

  // Inserts <wbr /> strictly at real Thai word boundaries (respects manual | breaks)
  const renderWrappedName = (text: string) => {
    if (!text) return '—';
    if (text.includes('|')) {
      const linesArr = splitPipeLines(text);
      return linesArr.map((ln, idx) => (
        <Fragment key={idx}>
          {ln}
          {idx < linesArr.length - 1 && <br />}
        </Fragment>
      ));
    }
    const words = segmentThaiWords(text);
    if (words.length <= 1) return text;
    return words.map((w, idx) => (
      <Fragment key={idx}>
        {w}
        {idx < words.length - 1 && <wbr />}
      </Fragment>
    ));
  };

  // Compute progress along the directional ordered stops using real cumulative fractions
  const dirU = snapshot.goingForward ? snapshot.u : 1 - snapshot.u;
  const clampedU = Math.max(0, Math.min(1, dirU));
  const rawFracs = snapshot.stationFracs;
  const dirFracs =
    rawFracs && rawFracs.length === stopCount
      ? snapshot.goingForward
        ? rawFracs
        : [...rawFracs].reverse().map((f) => 1 - f)
      : orderedIds.map((_, i) => i / Math.max(1, stopCount - 1));

  let passedCount = 0;
  for (let i = 0; i < dirFracs.length; i++) {
    if (clampedU >= dirFracs[i] - 0.005) {
      passedCount = i;
    } else {
      break;
    }
  }
  const nextIdx = Math.min(stopCount - 1, passedCount + (clampedU < 0.985 ? 1 : 0));

  const skippedSet = new Set(line.skippedStationIds ?? []);
  const isSkipped = (id?: string) => Boolean(id && skippedSet.has(id));
  const destId = orderedIds[stopCount - 1];
  const lineName = (language === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;
  const badgeText = line.routeNumber || line.code || '•';

  // Train Wayfinding Display (metro overhead aesthetic + SRT Next Passing / Next Stop / Terminus + ETA, no transfers)
  if (line.mode === 'train') {
    const title = snapshot.tripLabel || lineName;
    const delay = Math.max(0, Math.round(snapshot.delayMinutes ?? 0));
    const headerStyle = getLineBadgeStyle(line.color);

    const formatRemain = (mins: number) => {
      const m = Math.max(0, Math.round(mins));
      if (m <= 0) return language === 'th' ? 'กำลังถึง' : 'Arriving';
      if (m < 60) return language === 'th' ? `อีก ${m} นาที` : `in ${m} min`;
      const h = Math.floor(m / 60);
      const r = m % 60;
      if (r === 0) return language === 'th' ? `อีก ${h} ชม.` : `in ${h}h`;
      return language === 'th' ? `อีก ${h} ชม. ${r} นาที` : `in ${h}h ${r}m`;
    };

    const depMin = snapshot.departTime ? parseHHMMToMinutes(snapshot.departTime) : null;
    const arrMin = snapshot.arriveTime ? parseHHMMToMinutes(snapshot.arriveTime) : null;
    const schedTotalMin =
      depMin !== null && arrMin !== null
        ? arrMin >= depMin
          ? arrMin - depMin
          : arrMin + 1440 - depMin
        : null;
    const estTotalMin =
      schedTotalMin !== null && schedTotalMin > 0
        ? schedTotalMin
        : computeTotalLineTravelMin(
            line,
            stations,
            activeIds,
            resolveTimetableProfile(line)
          );

    const destRemainMin = Math.max(0, Math.round((1 - clampedU) * estTotalMin));
    const destEtaClock =
      arrMin !== null
        ? formatClockHHMM((arrMin + delay + 1440) % 1440)
        : formatClockHHMM((clockMinutes + destRemainMin + 1440) % 1440);
    const origArrClock =
      arrMin !== null && delay > 0 ? formatClockHHMM((arrMin + 1440) % 1440) : null;

    let atStationIdx = -1;
    for (let i = 0; i < dirFracs.length; i++) {
      if (Math.abs(clampedU - dirFracs[i]) <= 0.012) {
        atStationIdx = i;
        break;
      }
    }
    const atStationId = atStationIdx >= 0 ? orderedIds[atStationIdx] : undefined;
    const atStationObj = atStationId ? stations[atStationId] : undefined;
    const atStationName = getStName(atStationId);
    const isAtStation = Boolean(atStationId && !isSkipped(atStationId));
    const isOriginStation = isAtStation && atStationIdx === 0;
    const isTerminusStation = isAtStation && atStationIdx === stopCount - 1;

    const prevIdx = Math.max(0, Math.min(passedCount, Math.max(0, stopCount - 1)));
    const prevStationId = orderedIds[prevIdx];
    const nextPassIdx = Math.min(stopCount - 1, passedCount + (clampedU < 0.985 ? 1 : 0));
    let nextStopStopIdx = nextPassIdx;
    while (nextStopStopIdx < stopCount - 1 && isSkipped(orderedIds[nextStopStopIdx])) {
      nextStopStopIdx++;
    }
    const nextPassId = orderedIds[nextPassIdx];
    const nextStopId = orderedIds[nextStopStopIdx];
    const nextPassIsSkip = isSkipped(nextPassId);
    const nextPassFrac = dirFracs[nextPassIdx] ?? 1;
    const nextStopFrac = dirFracs[nextStopStopIdx] ?? 1;
    const passRemainMin = Math.max(0, Math.round((nextPassFrac - clampedU) * estTotalMin));
    const stopRemainMin = Math.max(0, Math.round((nextStopFrac - clampedU) * estTotalMin));
    const passEtaClock = formatClockHHMM((clockMinutes + passRemainMin + 1440) % 1440);
    const stopEtaClock = formatClockHHMM((clockMinutes + stopRemainMin + 1440) % 1440);
    const isArrived = clampedU >= 0.98 || isTerminusStation;
    const nextStopIsTerminus = nextStopStopIdx === stopCount - 1;

    return (
      <>
      <div
        className={`mp-follow-card mp-wf-fc is-train ${isAtStation ? 'is-at-station' : 'is-moving'}`}
        role="status"
        aria-live="polite"
      >
        {/* Solid Line-Color Wayfinding Header Bar */}
        <div
          className="mp-wf-fc-header"
          style={{ backgroundColor: headerStyle.backgroundColor, color: headerStyle.color }}
        >
          <div className="mp-wf-fc-head-left">
            <span
              className={line.routeNumber ? 'mp-wf-fc-num' : 'mp-wf-fc-code'}
              style={{ borderColor: headerStyle.color }}
            >
              {badgeText}
            </span>
            <strong className="mp-wf-fc-line-name">
              <MarqueeText text={title} />
            </strong>
          </div>
          <div className="mp-wf-fc-head-right">
            <span
              className={`mp-follow-pace-pill ${snapshot.isWaitingBehind ? 'is-waiting' : ''}`}
              style={{
                borderColor: 'rgba(255,255,255,0.35)',
                backgroundColor: snapshot.isWaitingBehind
                  ? 'rgba(245,158,11,0.28)'
                  : 'rgba(0,0,0,0.22)',
                color: headerStyle.color,
              }}
            >
              {snapshot.isWaitingBehind
                ? language === 'th'
                  ? 'ชะลอตามขบวนหน้า'
                  : 'Holding behind'
                : language === 'th'
                  ? 'วิ่งปกติ'
                  : 'Normal'}
            </span>
            {delay > 0 && (
              <span className="mp-follow-delay">
                {language === 'th' ? `+${delay} นาที` : `+${delay}m`}
              </span>
            )}
            <button
              type="button"
              className="mp-follow-tts-btn"
              style={{ color: headerStyle.color }}
              onClick={() => setTtsOpen(true)}
              title={language === 'th' ? 'ดูตารางเทียบเวลา TTS ต้นทาง–ปลายทาง' : 'Open TTS trip timetable'}
            >
              TTS
            </button>
            <button
              type="button"
              className="mp-wf-fc-close"
              style={{ color: headerStyle.color }}
              onClick={stopFollowing}
              title={language === 'th' ? 'หยุดติดตาม (Esc)' : 'Stop following (Esc)'}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Main Wayfinding Body: Prominent Station Signboard when stopped at station, else Transit arrow strip */}
        {isAtStation ? (
          <div className="mp-wf-fc-station">
            <div className="mp-wf-fc-status-row">
              <span className="mp-wf-fc-live-dot" aria-hidden="true" />
              <span
                className={`mp-wf-fc-kicker ${isOriginStation || isTerminusStation ? 'is-terminus' : ''}`}
              >
                {isOriginStation
                  ? language === 'th'
                    ? 'สถานีต้นทาง'
                    : 'ORIGIN STATION'
                  : isTerminusStation
                    ? language === 'th'
                      ? 'สถานีปลายทาง'
                      : 'TERMINUS STATION'
                    : language === 'th'
                      ? 'ขณะนี้อยู่ที่สถานี'
                      : 'THIS STATION'}
              </span>
            </div>
            <div className="mp-wf-fc-station-main">
              {atStationObj && getStationCodeForLine(atStationObj, line.id) && (
                <span
                  className="mp-wf-fc-st-code"
                  style={{ backgroundColor: headerStyle.backgroundColor, color: headerStyle.color }}
                >
                  {getStationCodeForLine(atStationObj, line.id)}
                </span>
              )}
              <strong className="mp-wf-fc-st-name">{renderWrappedName(atStationName)}</strong>
            </div>
            {atStationIdx < stopCount - 1 && (
              <div className="mp-wf-fc-next-preview">
                <span className="mp-wf-fc-amber-arrow">›</span>
                <span>
                  {nextStopIsTerminus
                    ? language === 'th'
                      ? 'ปลายทาง'
                      : 'Terminus'
                    : language === 'th'
                      ? 'สถานีต่อไปที่จะจอด'
                      : 'Next stop'}
                  : <strong>{renderWrappedName(getStName(nextStopId))}</strong>
                </span>
                <span className="mp-wf-fc-eta">
                  ({stopEtaClock} · {formatRemain(stopRemainMin)})
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="mp-wf-fc-transit">
            <div className="mp-wf-fc-col is-from">
              <span className="mp-wf-fc-kicker is-muted">
                {prevIdx === 0
                  ? language === 'th'
                    ? 'ต้นทาง'
                    : 'ORIGIN'
                  : language === 'th'
                    ? 'สถานีก่อนหน้า'
                    : 'PREVIOUS'}
              </span>
              <span className="mp-wf-fc-stop-name">
                {renderWrappedName(getStName(prevStationId))}
              </span>
            </div>

            {/* High-contrast Signal-Amber Animated Wayfinding Track */}
            <div className="mp-wf-fc-track-anim" aria-hidden="true">
              <span className="mp-wf-fc-node is-done" />
              <div className="mp-wf-fc-rail">
                <div className="mp-wf-fc-chevron-stream">
                  <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                    <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                    <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                    <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                    <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
              <span className="mp-wf-fc-node is-target" />
            </div>

            <div className="mp-wf-fc-col is-to">
              <span className="mp-wf-fc-kicker is-signal">
                {isArrived
                  ? language === 'th'
                    ? 'ถึงปลายทาง'
                    : 'ARRIVED'
                  : nextStopIsTerminus
                    ? language === 'th'
                      ? 'สถานีปลายทาง'
                      : 'TERMINUS'
                    : language === 'th'
                      ? 'สถานีต่อไปที่จะจอด'
                      : 'NEXT STOP'}
              </span>
              <strong className="mp-wf-fc-stop-name is-next">
                {renderWrappedName(getStName(nextStopId))}
              </strong>
              {!isArrived && (
                <span className="mp-wf-fc-eta is-next">
                  {language === 'th' ? 'ถึง' : 'ETA'} {stopEtaClock} · {formatRemain(stopRemainMin)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Clean Split Footer: Bottom-Left = Next Passing | Bottom-Right = Terminus (no metro transfers) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
            gap: 10,
            padding: '7px 14px',
            borderTop: '1px solid rgba(148,163,184,0.16)',
            backgroundColor: 'rgba(2,6,23,0.38)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
            <span className="mp-wf-fc-kicker is-muted" style={{ fontSize: 10 }}>
              {language === 'th' ? 'สถานีที่จะผ่าน' : 'NEXT PASSING'}
            </span>
            <strong
              style={{
                color: '#f8fafc',
                fontSize: 12.5,
                opacity: nextPassIsSkip ? 0.92 : 1,
                lineHeight: 1.25,
              }}
            >
              {isArrived ? '—' : renderWrappedName(getStName(nextPassId))}
            </strong>
            {!isArrived && (
              <span className="mp-wf-fc-eta" style={{ fontSize: 10.5 }}>
                {passEtaClock} · {formatRemain(passRemainMin)}
              </span>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              textAlign: 'right',
              gap: 1,
              minWidth: 0,
            }}
          >
            <span className="mp-wf-fc-kicker is-muted" style={{ fontSize: 10 }}>
              {language === 'th' ? 'ปลายทาง' : 'TERMINUS'}
            </span>
            <strong style={{ color: '#f8fafc', fontSize: 12.5, lineHeight: 1.25 }}>
              {renderWrappedName(getStName(destId))}
            </strong>
            <span className="mp-wf-fc-eta" style={{ fontSize: 10.5 }}>
              {destEtaClock}
              {origArrClock && (
                <span style={{ opacity: 0.58, marginLeft: 4 }}>({origArrClock})</span>
              )}
              {!isArrived ? ` · ${formatRemain(destRemainMin)}` : ''}
            </span>
          </div>
        </div>

        {/* Bottom Hairline Route Progress */}
        <div className="mp-wf-fc-progress">
          <div
            className="mp-wf-fc-progress-bar"
            style={{ width: `${Math.round(clampedU * 100)}%` }}
          />
        </div>
      </div>
      <VehicleTtsModal
        open={ttsOpen}
        snapshot={snapshot}
        tripId={snapshot.tripId}
        onClose={() => setTtsOpen(false)}
      />
      </>
    );
  }

  // Collect interchange & walking-transfer details:
  // - Same station: line badge + line name ONLY (no redundant station name!)
  // - Walking transfer (different station): line badge + line name + target station name
  const getInterchangeItems = (stId?: string) => {
    if (!stId) {
      return [] as Array<{
        key: string;
        label: string;
        lineName: string;
        stationName?: string;
        color: string;
        isCircle: boolean;
      }>;
    }
    const seen = new Set<string>();
    const out: Array<{
      key: string;
      label: string;
      lineName: string;
      stationName?: string;
      color: string;
      isCircle: boolean;
    }> = [];

    // Direct interchange (same physical station — omit station name)
    getLinesStoppingStation(lines, stId).forEach((ol) => {
      if (ol.id === line.id || seen.has(`direct-${ol.id}`)) return;
      seen.add(`direct-${ol.id}`);
      const olName = (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code || ol.id;
      out.push({
        key: `direct-${ol.id}`,
        label: ol.routeNumber || ol.code || olName.slice(0, 2),
        lineName: olName,
        color: ol.color,
        isCircle: Boolean(ol.routeNumber),
      });
    });

    // Walking transfer to a different station — show target station name too!
    transfers.forEach((tr) => {
      const otherId =
        tr.stationAId === stId ? tr.stationBId : tr.stationBId === stId ? tr.stationAId : null;
      if (!otherId || otherId === stId) return;
      const otherSt = stations[otherId];
      const otherName = otherSt
        ? (language === 'th' ? otherSt.nameTh : otherSt.nameEn) || otherSt.code
        : '';
      const otherLines = getLinesStoppingStation(lines, otherId);
      if (otherLines.length === 0 && otherName) {
        out.push({
          key: `tr-${tr.id}-walk`,
          label: '⇄',
          lineName: language === 'th' ? 'ทางเชื่อม' : 'Transfer',
          stationName: otherName,
          color: '#334155',
          isCircle: false,
        });
        return;
      }
      otherLines.forEach((ol) => {
        if (ol.id === line.id || seen.has(`tr-${otherId}-${ol.id}`)) return;
        seen.add(`tr-${otherId}-${ol.id}`);
        const olName = (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code || ol.id;
        out.push({
          key: `tr-${tr.id}-${ol.id}`,
          label: ol.routeNumber || ol.code || olName.slice(0, 2),
          lineName: olName,
          stationName: otherName || undefined,
          color: ol.color,
          isCircle: Boolean(ol.routeNumber),
        });
      });
    });

    return out;
  };

  // Tight dwell check so leaving a station promptly flips to the running arrow strip
  let atStationIdx = -1;
  for (let i = 0; i < dirFracs.length; i++) {
    if (Math.abs(clampedU - dirFracs[i]) <= 0.012) {
      atStationIdx = i;
      break;
    }
  }
  const atStationId = atStationIdx >= 0 ? orderedIds[atStationIdx] : undefined;
  const atStationObj = atStationId ? stations[atStationId] : undefined;
  const atStationName = getStName(atStationId);
  // PATCH 35C: Non-train modes (BTS/MRT/ARL/Tram/etc.) NEVER show pass-through/skipped stations
  // as "FROM", "THIS STATION", or "NEXT STATION" — only real stopping stations.
  let prevStopIdx = Math.max(0, Math.min(passedCount, Math.max(0, stopCount - 1)));
  while (prevStopIdx > 0 && isSkipped(orderedIds[prevStopIdx])) {
    prevStopIdx--;
  }
  let nextStopIdx = nextIdx;
  while (nextStopIdx < stopCount - 1 && isSkipped(orderedIds[nextStopIdx])) {
    nextStopIdx++;
  }
  const prevStationId = orderedIds[prevStopIdx];
  const prevStationName = getStName(prevStationId);
  const nextStopId = orderedIds[nextStopIdx];
  const nextStopLabel = getStName(nextStopId);
  const isAtStation = Boolean(atStationId && !isSkipped(atStationId));
  const activeTransfers = getInterchangeItems(isAtStation ? atStationId : nextStopId);
  const headerStyle = getLineBadgeStyle(line.color);

  // Real ETA synced with clockMinutes & computeStationOffsetMin
  const profile = resolveTimetableProfile(line);
  const totalTravelMin = computeTotalLineTravelMin(
    line,
    stations,
    orderedIds,
    profile
  );
  const nextFrac = dirFracs[nextStopIdx] ?? clampedU;
  const nextEtaMin = Math.max(0, Math.round((nextFrac - clampedU) * totalTravelMin));
  const destEtaMin = Math.max(0, Math.round((1 - clampedU) * totalTravelMin));
  const nextEtaClock = formatClockHHMM(clockMinutes + nextEtaMin);
  const destEtaClock = formatClockHHMM(clockMinutes + destEtaMin);

  const isOriginStation = isAtStation && atStationIdx === 0;
  const isTerminusStation = isAtStation && atStationIdx === stopCount - 1;
  const nextIsTerminus = nextStopIdx === stopCount - 1;

  // Authentic Wayfinding Transfer Ledger (zero nested boxes — pure transit signage rows)
  const renderTransferStrip = (items: ReturnType<typeof getInterchangeItems>) => {
    if (items.length === 0) return null;
    return (
      <div className="mp-wf-fc-transfers">
        <div className="mp-wf-fc-tr-label">
          <span className="mp-wf-fc-tr-icon" aria-hidden="true">⇄</span>
          <span>{language === 'th' ? 'เชื่อมต่อ' : 'TRANSFER'}</span>
        </div>
        <div className="mp-wf-fc-tr-rows">
          {items.slice(0, 4).map((item) => (
            <div key={item.key} className="mp-wf-fc-tr-row">
              <span
                className={item.isCircle ? 'mp-wf-fc-tr-roundel' : 'mp-wf-fc-tr-badge'}
                style={getLineBadgeStyle(item.color)}
              >
                {item.label}
              </span>
              <span className="mp-wf-fc-tr-line">{item.lineName}</span>
              {item.stationName && (
                <span className="mp-wf-fc-tr-target">
                  <span className="mp-wf-fc-tr-arrow" aria-hidden="true">→</span>
                  <span>{item.stationName}</span>
                </span>
              )}
            </div>
          ))}
          {items.length > 4 && (
            <div className="mp-wf-fc-tr-row is-more">
              <span>
                {language === 'th'
                  ? `+ อีก ${items.length - 4} สาย`
                  : `+${items.length - 4} more lines`}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Authentic Bangkok Wayfinding / BTS–MRT Overhead Dynamic Route Display
  return (
    <>
    <div
      className={`mp-follow-card mp-wf-fc ${isAtStation ? 'is-at-station' : 'is-moving'}`}
      role="status"
      aria-live="polite"
    >
      {/* Solid Line-Color Wayfinding Header Bar */}
      <div
        className="mp-wf-fc-header"
        style={{ backgroundColor: headerStyle.backgroundColor, color: headerStyle.color }}
      >
        <div className="mp-wf-fc-head-left">
          <span
            className={line.routeNumber ? 'mp-wf-fc-num' : 'mp-wf-fc-code'}
            style={{ borderColor: headerStyle.color }}
          >
            {badgeText}
          </span>
          <strong className="mp-wf-fc-line-name">
            <MarqueeText text={lineName} />
          </strong>
        </div>
        <div className="mp-wf-fc-head-right">
          <span className="mp-wf-fc-dest">
            <MarqueeText
              text={
                isTerminusStation
                  ? language === 'th'
                    ? 'สิ้นสุดสาย'
                    : 'TERMINUS'
                  : `${language === 'th' ? 'ปลายทาง' : 'TO'} ${getStName(destId)} · ${destEtaClock}`
              }
            />
          </span>
          <button
            type="button"
            className="mp-follow-tts-btn"
            style={{ color: headerStyle.color }}
            onClick={() => setTtsOpen(true)}
            title={language === 'th' ? 'ดูตารางเทียบเวลา TTS ต้นทาง–ปลายทาง' : 'Open TTS trip timetable'}
          >
            TTS
          </button>
          <button
            type="button"
            className="mp-wf-fc-close"
            style={{ color: headerStyle.color }}
            onClick={stopFollowing}
            title={language === 'th' ? 'หยุดติดตาม (Esc)' : 'Stop following (Esc)'}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Main Wayfinding Board Body */}
      {isAtStation ? (
        <div className="mp-wf-fc-station">
          <div className="mp-wf-fc-status-row">
            <span className="mp-wf-fc-live-dot" aria-hidden="true" />
            <span
              className={`mp-wf-fc-kicker ${isOriginStation || isTerminusStation ? 'is-terminus' : ''}`}
            >
              {isOriginStation
                ? language === 'th'
                  ? 'สถานีต้นทาง'
                  : 'ORIGIN STATION'
                : isTerminusStation
                  ? language === 'th'
                    ? 'สถานีปลายทาง'
                    : 'TERMINUS STATION'
                  : language === 'th'
                    ? 'ขณะนี้อยู่ที่สถานี'
                    : 'THIS STATION'}
            </span>
          </div>
          <div className="mp-wf-fc-station-main">
            {atStationObj && getStationCodeForLine(atStationObj, line.id) && (
              <span
                className="mp-wf-fc-st-code"
                style={{ backgroundColor: headerStyle.backgroundColor, color: headerStyle.color }}
              >
                {getStationCodeForLine(atStationObj, line.id)}
              </span>
            )}
            <strong className="mp-wf-fc-st-name">{renderWrappedName(atStationName)}</strong>
          </div>
          {atStationIdx < stopCount - 1 && (
            <div className="mp-wf-fc-next-preview">
              <span className="mp-wf-fc-amber-arrow">›</span>
              <span>
                {nextIsTerminus
                  ? language === 'th'
                    ? 'ปลายทาง'
                    : 'Terminus'
                  : language === 'th'
                    ? 'สถานีต่อไป'
                    : 'Next station'}
                : <strong>{renderWrappedName(nextStopLabel)}</strong>
              </span>
              <span className="mp-wf-fc-eta">
                ({nextEtaClock}
                {nextEtaMin > 0
                  ? language === 'th'
                    ? ` · อีก ${nextEtaMin} นาที`
                    : ` · ${nextEtaMin} min`
                  : ''}
                )
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="mp-wf-fc-transit">
          <div className="mp-wf-fc-col is-from">
            <span className="mp-wf-fc-kicker is-muted">
              {prevStopIdx === 0
                ? language === 'th'
                  ? 'ต้นทาง'
                  : 'ORIGIN'
                : language === 'th'
                  ? 'ออกจาก'
                  : 'FROM'}
            </span>
            <span className="mp-wf-fc-stop-name">{renderWrappedName(prevStationName)}</span>
          </div>

          {/* High-contrast Signal-Amber Animated Wayfinding Track */}
          <div className="mp-wf-fc-track-anim" aria-hidden="true">
            <span className="mp-wf-fc-node is-done" />
            <div className="mp-wf-fc-rail">
              <div className="mp-wf-fc-chevron-stream">
                <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                  <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                  <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                  <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <svg viewBox="0 0 12 18" className="mp-wf-fc-chev">
                  <path d="M2 2L9 9L2 16" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <span className="mp-wf-fc-node is-target" />
          </div>

          <div className="mp-wf-fc-col is-to">
            <span className="mp-wf-fc-kicker is-signal">
              {nextIsTerminus
                ? language === 'th'
                  ? 'สถานีปลายทาง'
                  : 'TERMINUS'
                : language === 'th'
                  ? 'สถานีต่อไป'
                  : 'NEXT STATION'}
            </span>
            <strong className="mp-wf-fc-stop-name is-next">{renderWrappedName(nextStopLabel)}</strong>
            <span className="mp-wf-fc-eta is-next">
              {language === 'th' ? 'ถึง' : 'ETA'} {nextEtaClock}
              {nextEtaMin > 0
                ? language === 'th'
                  ? ` · อีก ${nextEtaMin} นาที`
                  : ` · ${nextEtaMin} min`
                : language === 'th'
                  ? ' · กำลังถึง'
                  : ' · Arriving'}
            </span>
          </div>
        </div>
      )}

      {/* Structured Wayfinding Transfer Bar */}
      {renderTransferStrip(activeTransfers)}

      {/* Bottom Hairline Route Progress */}
      <div className="mp-wf-fc-progress">
        <div
          className="mp-wf-fc-progress-bar"
          style={{ width: `${Math.round(clampedU * 100)}%` }}
        />
      </div>
    </div>
    <VehicleTtsModal
      open={ttsOpen}
      snapshot={snapshot}
      onClose={() => setTtsOpen(false)}
    />
    </>
  );
}
