import { Check, Navigation, X } from 'lucide-react';
import { getLineStationIds, useTransitStore } from '../store/useTransitStore';
import { useFollowStore } from '../store/useFollowStore';
import { TRAIN_SERVICE_TIER_LABELS } from '../types/transit';
import { getLineBadgeStyle } from '../utils/color';
import { ModeIcon } from './ModeIcon';

export function VehicleFollowCard() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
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

  // Compact Follow Card for Metro / Tram / Ferry / Bus / Local modes
  return (
    <div className="mp-follow-card is-compact" role="status" aria-live="polite">
      <div className="mp-follow-compact-inner">
        <Navigation size={13} className="mp-follow-nav-icon" />
        <span
          className={line.routeNumber ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
          style={getLineBadgeStyle(line.color)}
        >
          {badgeText}
        </span>
        <strong className="mp-follow-compact-line">{lineName}</strong>
        <span className="mp-follow-compact-sep">·</span>
        <span className="mp-follow-compact-next">
          {nextIsPass
            ? language === 'th'
              ? 'ผ่าน (ไม่จอด)'
              : 'Pass'
            : language === 'th'
              ? 'ถัดไป'
              : 'Next'}
          : <strong>{nextIdLabel}</strong>
        </span>
        <span className="mp-follow-compact-sep">→</span>
        <span className="mp-follow-compact-dest">{getStName(destId)}</span>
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
  );
}
