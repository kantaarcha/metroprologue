import { useEffect, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import {
  getLineStationIds,
  getLinesStoppingStation,
  getStationCodeForLine,
  useTransitStore,
} from '../store/useTransitStore';
import { lineDistanceKm } from '../utils/geometry';
import { formatDistanceValue, getDistanceUnitLabel } from '../utils/units';
import { getLineBadgeStyle } from '../utils/color';
import { stripPipeBreaks } from '../utils/textBreak';
import type { TransitLine } from '../types/transit';
import { ModeIcon } from './ModeIcon';

interface LineStripModalProps {
  open: boolean;
  line: TransitLine;
  initialReverse?: boolean;
  onClose: () => void;
  onSelectStation: (stationId: string) => void;
}

export function LineStripModal({
  open,
  line,
  initialReverse = false,
  onClose,
  onSelectStation,
}: LineStripModalProps) {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const transfers = useTransitStore((s) => s.transfers);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const [reverse, setReverse] = useState(initialReverse);

  useEffect(() => {
    setReverse(initialReverse);
  }, [initialReverse, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rawIds = getLineStationIds(line);
  const skippedSet = new Set(line.skippedStationIds ?? []);
  const orderedIds = reverse ? [...rawIds].reverse() : rawIds;
  const visibleIds = orderedIds.filter(
    (sid, idx) => idx === 0 || idx === orderedIds.length - 1 || !skippedSet.has(sid)
  );
  if (visibleIds.length === 0) return null;

  const originSt = stations[visibleIds[0]];
  const destSt = stations[visibleIds[visibleIds.length - 1]];
  const originName = originSt
    ? stripPipeBreaks((language === 'th' ? originSt.nameTh : originSt.nameEn) || originSt.nameTh || originSt.code)
    : '—';
  const destName = destSt
    ? stripPipeBreaks((language === 'th' ? destSt.nameTh : destSt.nameEn) || destSt.nameTh || destSt.code)
    : '—';
  const headerStyle = getLineBadgeStyle(line.color);
  const lineName = (language === 'th' ? line.nameTh : line.nameEn) || line.code || line.id;
  const lineSub = language === 'th' ? line.nameEn : line.nameTh;
  const dist = formatDistanceValue(lineDistanceKm(line, stations), distanceUnit);
  const distLabel = getDistanceUnitLabel(distanceUnit, language);

  return (
    <div
      className="mp-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Expanded Line Strip Map"
    >
      <div className="mp-strip-card" onClick={(e) => e.stopPropagation()}>
        <div
          className="mp-strip-header"
          style={{ backgroundColor: headerStyle.backgroundColor, color: headerStyle.color }}
        >
          <div className="mp-strip-head-left">
            <span
              className={line.routeNumber ? 'mp-line-num-circle' : 'mp-wf-code is-lg'}
              style={{
                backgroundColor: 'rgba(255,255,255,0.2)',
                color: headerStyle.color,
                borderColor: headerStyle.color,
              }}
            >
              {line.routeNumber || line.code || <ModeIcon mode={line.mode} size={14} />}
            </span>
            <div className="mp-strip-titles">
              <strong>{lineName}</strong>
              <span>
                {lineSub && lineSub !== lineName ? `${lineSub} · ` : ''}
                {originName} ↔ {destName} · {visibleIds.length}{' '}
                {language === 'th' ? 'สถานี' : 'stops'} · {dist.toFixed(1)} {distLabel}
              </span>
            </div>
          </div>

          <div className="mp-strip-head-actions">
            <button
              type="button"
              className="mp-strip-action-btn"
              style={{ color: headerStyle.color, borderColor: headerStyle.color }}
              onClick={() => setReverse((v) => !v)}
              title={language === 'th' ? 'สลับทิศทาง' : 'Reverse direction'}
            >
              <ArrowLeftRight size={13} />
              <span>{language === 'th' ? 'สลับฝั่ง' : 'Flip'}</span>
            </button>
            <button
              type="button"
              className="mp-strip-close-btn"
              style={{ color: headerStyle.color }}
              onClick={onClose}
              title={language === 'th' ? 'ปิด (Esc)' : 'Close (Esc)'}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="mp-strip-scroll">
          <div
            className="mp-strip-track"
            style={{ '--strip-color': line.color } as React.CSSProperties}
          >
            {visibleIds.map((sid, idx) => {
              const st = stations[sid];
              if (!st) return null;
              const isFirst = idx === 0;
              const isLast = idx === visibleIds.length - 1;
              const isTerminus = isFirst || isLast;
              const code = getStationCodeForLine(st, line.id);
              const thName = stripPipeBreaks(st.nameTh || st.nameEn || code || sid);
              const enName = stripPipeBreaks(st.nameEn || '');
              const isTrainLine = line.mode === 'train';
              const otherLines = isTrainLine
                ? []
                : getLinesStoppingStation(lines, sid).filter(
                    (l) => l.id !== line.id && !l.skippedStationIds?.includes(sid)
                  );
              const walkLines = new Map<string, TransitLine>();
              if (!isTrainLine) {
                transfers.forEach((tr) => {
                  const otherId =
                    tr.stationAId === sid ? tr.stationBId : tr.stationBId === sid ? tr.stationAId : null;
                  if (!otherId) return;
                  getLinesStoppingStation(lines, otherId).forEach((ol) => {
                    if (ol.id !== line.id && !otherLines.some((x) => x.id === ol.id)) {
                      walkLines.set(ol.id, ol);
                    }
                  });
                });
              }
              const allInterchanges = [...otherLines, ...Array.from(walkLines.values())];
              const isHub = allInterchanges.length > 0;

              return (
                <button
                  key={`${sid}-${idx}`}
                  type="button"
                  className={`mp-strip-stop ${isTerminus ? 'is-terminus' : ''} ${isHub ? 'is-hub' : ''}`}
                  onClick={() => {
                    onSelectStation(sid);
                    onClose();
                  }}
                >
                  <div className="mp-strip-code-slot">
                    {code && (
                      <span
                        className="mp-strip-code-pill"
                        style={
                          isTerminus
                            ? { backgroundColor: line.color, color: headerStyle.color }
                            : undefined
                        }
                      >
                        {code}
                      </span>
                    )}
                  </div>

                  <div className="mp-strip-spine-cell">
                    {!isFirst && <span className="mp-strip-bar is-left" />}
                    {!isLast && <span className="mp-strip-bar is-right" />}
                    <span
                      className={`mp-strip-node ${isTerminus ? 'is-terminus' : isHub ? 'is-hub' : ''}`}
                    />
                  </div>

                  <div className="mp-strip-label">
                    <strong className={isTerminus ? 'is-terminus' : ''}>{thName}</strong>
                    {enName && enName !== thName && <span>{enName}</span>}
                  </div>

                  {allInterchanges.length > 0 && (
                    <div className="mp-strip-transfers">
                      {allInterchanges.slice(0, 5).map((ol) => (
                        <span
                          key={ol.id}
                          className="mp-strip-tr-badge"
                          style={getLineBadgeStyle(ol.color)}
                          title={(language === 'th' ? ol.nameTh : ol.nameEn) || ol.code}
                        >
                          {ol.routeNumber || ol.code || ol.nameTh.slice(0, 2)}
                        </span>
                      ))}
                      {allInterchanges.length > 5 && (
                        <span className="mp-strip-tr-more">+{allInterchanges.length - 5}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
