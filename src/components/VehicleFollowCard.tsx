import { Check, X } from 'lucide-react';
import {
  getLineStationIds,
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { useFollowStore } from '../store/useFollowStore';
import { TRAIN_SERVICE_TIER_LABELS } from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';

export function VehicleFollowCard() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const snapshot = useFollowStore((s) => s.snapshot);
  const stopFollowing = useFollowStore((s) => s.stopFollowing);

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
    return (language === 'th' ? st.nameTh : st.nameEn) || st.nameTh || st.nameEn || st.code || '—';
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
  const nextId = orderedIds[nextIdx];

  const skippedSet = new Set(line.skippedStationIds ?? []);
  const isSkipped = (id?: string) => Boolean(id && skippedSet.has(id));
  const nextIsPass = isSkipped(nextId);

  const passedIds = orderedIds.slice(0, passedCount + (clampedU >= 0.985 ? 1 : 0));
  const nextIdLabel = getStName(nextId);
  const destId = orderedIds[stopCount - 1];
  const lineName = (language === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;
  const badgeText = line.routeNumber || line.code || '•';

  // Train Sleeper-Cabin LCD Mode (shows Passed -> Next -> Destination clearly!)
  if (line.mode === 'train') {
    const tierText = snapshot.serviceTier
      ? TRAIN_SERVICE_TIER_LABELS[snapshot.serviceTier][language]
      : '';
    const title = [tierText, snapshot.tripLabel || lineName].filter(Boolean).join(' ');
    const delay = Math.max(0, Math.round(snapshot.delayMinutes ?? 0));
    const recentPassed = passedIds.slice(-3);
    const hiddenPassed = Math.max(0, passedIds.length - recentPassed.length);

    return (
      <div className="mp-follow-card is-train" role="status" aria-live="polite">
        <div className="mp-follow-head">
          <div className="mp-follow-title-wrap">
            <span
              className={line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
              style={getLineBadgeStyle(line.color)}
            >
              {badgeText}
            </span>
            <ModeIcon mode="train" size={14} />
            <strong className="mp-follow-title">{title}</strong>
            {delay > 0 && (
              <span className="mp-follow-delay">
                {language === 'th' ? `ช้า +${delay} นาที` : `DELAY +${delay}m`}
              </span>
            )}
          </div>

          <div className="mp-follow-head-right">
            {snapshot.departTime && snapshot.arriveTime && (
              <span className="mp-follow-sched">
                {snapshot.departTime} → {snapshot.arriveTime}
              </span>
            )}
            <button
              type="button"
              className="mp-follow-close"
              onClick={stopFollowing}
              title={language === 'th' ? 'หยุดติดตาม (Esc)' : 'Stop following (Esc)'}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Route progress strip: Passed -> Next -> Terminus */}
        <div className="mp-follow-train-strip">
          <div className="mp-follow-passed">
            <span className="mp-follow-kicker">
              {language === 'th' ? 'ผ่านแล้ว' : 'PASSED'}
            </span>
            <div className="mp-follow-passed-list">
              {passedIds.length === 0 ? (
                <span className="mp-follow-muted">
                  {language === 'th' ? 'กำลังออกต้นทาง' : 'Departing origin'}
                </span>
              ) : (
                <>
                  {hiddenPassed > 0 && (
                    <span className="mp-follow-chip is-passed">+{hiddenPassed}</span>
                  )}
                  {recentPassed.map((id, i) => (
                    <span
                      key={`${id}-${i}`}
                      className="mp-follow-chip is-passed"
                      style={isSkipped(id) ? { opacity: 0.58, borderStyle: 'dashed' } : undefined}
                      title={
                        isSkipped(id)
                          ? language === 'th'
                            ? 'วิ่งผ่านไม่จอด'
                            : 'Pass-through (no stop)'
                          : undefined
                      }
                    >
                      <Check size={10} />
                      <span>
                        {getStName(id)}
                        {isSkipped(id) ? (language === 'th' ? ' (ผ่าน)' : ' (PASS)') : ''}
                      </span>
                    </span>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="mp-follow-next">
            <span className="mp-follow-kicker is-amber">
              {clampedU >= 0.98
                ? language === 'th'
                  ? 'ถึงปลายทาง'
                  : 'ARRIVED'
                : nextIsPass
                  ? language === 'th'
                    ? 'กำลังผ่าน (ไม่จอด)'
                    : 'PASSING (NO STOP)'
                  : language === 'th'
                    ? 'สถานีถัดไป'
                    : 'NEXT STOP'}
            </span>
            <strong
              className="mp-follow-next-name"
              style={nextIsPass ? { opacity: 0.78 } : undefined}
            >
              {nextIdLabel}
            </strong>
          </div>

          <div className="mp-follow-dest">
            <span className="mp-follow-kicker">
              {language === 'th' ? 'ปลายทาง' : 'TERMINUS'}
            </span>
            <strong className="mp-follow-dest-name">{getStName(destId)}</strong>
          </div>
        </div>

        <div className="mp-follow-progress-track">
          <div
            className="mp-follow-progress-fill"
            style={{ width: `${Math.round(clampedU * 100)}%`, backgroundColor: line.color }}
          />
        </div>
      </div>
    );
  }

  // Collect interchange & walking-transfer line badges for a station
  const getInterchangeBadges = (stId?: string) => {
    if (!stId) return [] as Array<{ key: string; label: string; color: string; isCircle: boolean; tip: string }>;
    const seen = new Set<string>();
    const out: Array<{ key: string; label: string; color: string; isCircle: boolean; tip: string }> = [];

    getLinesPassingStation(lines, stId).forEach((ol) => {
      if (ol.id === line.id || seen.has(ol.id)) return;
      seen.add(ol.id);
      const name = (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code || ol.id;
      out.push({
        key: `direct-${ol.id}`,
        label: ol.routeNumber || ol.code || name.slice(0, 2),
        color: ol.color,
        isCircle: Boolean(ol.routeNumber),
        tip: name,
      });
    });

    transfers.forEach((tr) => {
      const otherId =
        tr.stationAId === stId ? tr.stationBId : tr.stationBId === stId ? tr.stationAId : null;
      if (!otherId) return;
      const otherSt = stations[otherId];
      const otherName = otherSt
        ? (language === 'th' ? otherSt.nameTh : otherSt.nameEn) || otherSt.code
        : '';
      getLinesPassingStation(lines, otherId).forEach((ol) => {
        if (ol.id === line.id || seen.has(`tr-${ol.id}`)) return;
        seen.add(`tr-${ol.id}`);
        const name = (language === 'th' ? ol.nameTh : ol.nameEn) || ol.code || ol.id;
        out.push({
          key: `tr-${tr.id}-${ol.id}`,
          label: ol.routeNumber || ol.code || name.slice(0, 2),
          color: ol.color,
          isCircle: Boolean(ol.routeNumber),
          tip: otherName ? `${name} · ${otherName}` : name,
        });
      });
    });

    return out;
  };

  // Determine whether vehicle is currently stopped right at a station (tight threshold so long lines switch to Next Station promptly!)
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
  const prevStationId = orderedIds[Math.max(0, Math.min(passedCount, Math.max(0, nextIdx - 1)))];
  const prevStationName = getStName(prevStationId);
  const isAtStation = Boolean(atStationId && !isSkipped(atStationId));
  const atBadges = getInterchangeBadges(atStationId);
  const nextBadges = getInterchangeBadges(nextId);

  const renderBadgeRow = (
    badges: ReturnType<typeof getInterchangeBadges>,
    align: 'center' | 'end' = 'center'
  ) => {
    if (badges.length === 0) return null;
    return (
      <div
        className="mp-follow-interchange-row"
        style={{ justifyContent: align === 'end' ? 'flex-end' : 'center' }}
      >
        <span className="mp-follow-interchange-label">
          {language === 'th' ? 'เชื่อม' : 'Transfer'}
        </span>
        {badges.slice(0, 6).map((b) => (
          <span
            key={b.key}
            className={b.isCircle ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
            style={getLineBadgeStyle(b.color)}
            title={b.tip}
          >
            {b.label}
          </span>
        ))}
        {badges.length > 6 && (
          <span className="mp-follow-interchange-more">+{badges.length - 6}</span>
        )}
      </div>
    );
  };

  // Compact Follow Card for Metro / Tram / Ferry / Bus / Local modes (BTS/MRT Overhead PID Style!)
  return (
    <div
      className={`mp-follow-card is-bts ${isAtStation ? 'is-at-station' : 'is-moving'}`}
      role="status"
      aria-live="polite"
      style={{ '--mp-follow-line-color': line.color } as React.CSSProperties}
    >
      <div className="mp-follow-bts-head">
        <div className="mp-follow-title-wrap">
          <span
            className={line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
            style={getLineBadgeStyle(line.color)}
          >
            {badgeText}
          </span>
          <strong className="mp-follow-compact-line">{lineName}</strong>
          <span className="mp-follow-bts-dest">
            → {getStName(destId)}
          </span>
        </div>
        <button
          type="button"
          className="mp-follow-close"
          onClick={stopFollowing}
          title={language === 'th' ? 'หยุดติดตาม (Esc)' : 'Stop following (Esc)'}
        >
          <X size={13} />
        </button>
      </div>

      {isAtStation ? (
        <div className="mp-follow-station-banner" style={{ borderColor: line.color }}>
          <span className="mp-follow-kicker is-amber">
            {language === 'th' ? 'สถานีปัจจุบัน' : 'CURRENT STATION'}
          </span>
          <div className="mp-follow-banner-main">
            {atStationObj?.code && (
              <span
                className="mp-follow-banner-code"
                style={getLineBadgeStyle(line.color)}
              >
                {atStationObj.code}
              </span>
            )}
            <strong className="mp-follow-banner-name">{atStationName}</strong>
          </div>
          {renderBadgeRow(atBadges, 'center')}
          {atStationIdx < stopCount - 1 && (
            <div className="mp-follow-sub-next">
              <span className="mp-follow-chev-mini" style={{ color: line.color }}>›</span>
              <span>
                {language === 'th' ? 'ต่อไป' : 'Next'}: <strong>{nextIdLabel}</strong>
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="mp-follow-arrow-strip">
          <div className="mp-follow-arrow-stop is-prev">
            <span className="mp-follow-kicker">
              {language === 'th' ? 'ออกจาก' : 'FROM'}
            </span>
            <span className="mp-follow-arrow-name">{prevStationName}</span>
          </div>

          <div className="mp-follow-chevrons" aria-hidden="true">
            <span className="mp-follow-chev" style={{ color: line.color }}>›</span>
            <span className="mp-follow-chev" style={{ color: line.color }}>›</span>
            <span className="mp-follow-chev" style={{ color: line.color }}>›</span>
            <span className="mp-follow-chev" style={{ color: line.color }}>›</span>
          </div>

          <div className="mp-follow-arrow-stop is-next">
            <span className="mp-follow-kicker is-amber">
              {nextIsPass
                ? language === 'th'
                  ? 'ผ่าน (ไม่จอด)'
                  : 'PASS (NO STOP)'
                : language === 'th'
                  ? 'สถานีต่อไป'
                  : 'NEXT STATION'}
            </span>
            <strong className="mp-follow-arrow-name is-next">{nextIdLabel}</strong>
            {renderBadgeRow(nextBadges, 'end')}
          </div>
        </div>
      )}

      <div className="mp-follow-progress-track">
        <div
          className="mp-follow-progress-fill"
          style={{ width: `${Math.round(clampedU * 100)}%`, backgroundColor: line.color }}
        />
      </div>
    </div>
  );
}
