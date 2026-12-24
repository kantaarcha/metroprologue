import {
  ArrowLeft,
  Bus,
  CarFront,
  Flag,
  Layers,
  Ship,
  TrainFront,
  TrainTrack,
  TramFront,
} from 'lucide-react';
import {
  getLineStationIds,
  useTransitStore,
} from '../store/useTransitStore';
import { polylineDistanceKm } from '../utils/geometry';
import {
  formatDistanceValue,
  formatSpeed,
  getDistanceUnitLabel,
} from '../utils/units';
import { TRANSLATIONS } from '../i18n/translations';
import {
  MODE_META,
  type TrackGrade,
  type TransitLine,
  type TransitMode,
} from '../types/transit';
import { AnimatedNumber } from './AnimatedNumber';

const GRADES: TrackGrade[] = ['elevated', 'at-grade', 'underground'];

function ModeIcon({ mode, size = 14 }: { mode: TransitMode; size?: number }) {
  switch (mode) {
    case 'train':
      return <TrainTrack size={size} />;
    case 'metro':
      return <TrainFront size={size} />;
    case 'tram':
      return <TramFront size={size} />;
    case 'bus':
      return <Bus size={size} />;
    case 'ferry':
      return <Ship size={size} />;
    case 'van':
      return <CarFront size={size} />;
  }
}

export function RouteInspector() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const activeLineId = useTransitStore((s) => s.activeLineId);
  const defaultGrade = useTransitStore((s) => s.defaultGrade);
  const rightPanelOpen = useTransitStore((s) => s.rightPanelOpen);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const speedUnit = useTransitStore((s) => s.speedUnit);

  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setDefaultGrade = useTransitStore((s) => s.setDefaultGrade);
  const setSegmentGrade = useTransitStore((s) => s.setSegmentGrade);
  const updateLineColor = useTransitStore((s) => s.updateLineColor);
  const updateLineFlagColor = useTransitStore((s) => s.updateLineFlagColor);
  const updateLineVehicleCount = useTransitStore((s) => s.updateLineVehicleCount);
  const updateLineStyle = useTransitStore((s) => s.updateLineStyle);

  const t = TRANSLATIONS[language];
  if (!rightPanelOpen) return null;

  const lineList = Object.values(lines);
  const activeLine: TransitLine | undefined = activeLineId
    ? lines[activeLineId]
    : undefined;
  const distUnitLabel = getDistanceUnitLabel(distanceUnit, language);

  const computeLineDistance = (line: TransitLine): number => {
    let totalKm = 0;
    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      const fromSt = stations[seg.fromStationId];
      const toSt = stations[seg.toStationId];
      if (!fromSt || !toSt) return;
      totalKm += polylineDistanceKm([fromSt.coordinates, ...seg.waypoints, toSt.coordinates]);
    });
    return formatDistanceValue(totalKm, distanceUnit);
  };

  return (
    <aside className="mp-inspector">
      <div className="mp-inspector-header">
        <div className="mp-inspector-title">
          <Layers size={15} />
          <h2>{t.inspector.title}</h2>
        </div>
        {activeLine && (
          <button
            type="button"
            className="mp-link-btn"
            onClick={() => setActiveLineId(null)}
          >
            <ArrowLeft size={13} />
            <span>{t.inspector.backToList}</span>
          </button>
        )}
      </div>

      <div className="mp-grade-bar">
        <span className="mp-label">{t.inspector.defaultGrade}</span>
        <div className="mp-grade-pills">
          {GRADES.map((g) => (
            <button
              key={g}
              type="button"
              className={`mp-grade-pill ${defaultGrade === g ? 'is-active' : ''}`}
              onClick={() => setDefaultGrade(g)}
            >
              {t.grades[g]}
            </button>
          ))}
        </div>
      </div>

      <div className="mp-inspector-body">
        {lineList.length === 0 ? (
          <div className="mp-list-empty">{t.inspector.empty}</div>
        ) : activeLine ? (
          <div className="mp-detail-view">
            <div className="mp-detail-head">
              <span
                className="mp-line-badge"
                style={{ backgroundColor: activeLine.color }}
              >
                {activeLine.code}
              </span>
              <div className="mp-line-info">
                <div className="mp-line-name">
                  {language === 'th' ? activeLine.nameTh : activeLine.nameEn}
                </div>
                <div className="mp-line-meta">
                  <ModeIcon mode={activeLine.mode} size={12} />
                  <span>{t.modes[activeLine.mode]}</span>
                  <span>·</span>
                  <span>
                    <AnimatedNumber value={computeLineDistance(activeLine)} decimals={2} />{' '}
                    {distUnitLabel}
                  </span>
                  <span>·</span>
                  <span>
                    {formatSpeed(MODE_META[activeLine.mode].defaultSpeedKmh, speedUnit, language)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mp-inline-colors">
              <label className="mp-inline-color-field">
                <span>{t.inspector.editColor}</span>
                <input
                  type="color"
                  className="mp-color-wheel-sm"
                  value={activeLine.color}
                  onChange={(e) => updateLineColor(activeLine.id, e.target.value)}
                />
              </label>

              {activeLine.mode === 'ferry' && (
                <label className="mp-inline-color-field">
                  <span>
                    <Flag size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                    {t.inspector.ferryFlag}
                  </span>
                  <input
                    type="color"
                    className="mp-color-wheel-sm"
                    value={activeLine.flagColor || activeLine.color}
                    onChange={(e) => updateLineFlagColor(activeLine.id, e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="mp-control-block">
              <div className="mp-control-row">
                <span className="mp-label">{t.inspector.vehiclesLabel}</span>
                <strong>{activeLine.vehicleCount ?? 2}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={activeLine.vehicleCount ?? 2}
                onChange={(e) =>
                  updateLineVehicleCount(activeLine.id, parseInt(e.target.value, 10))
                }
              />
            </div>

            <div className="mp-control-block">
              <span className="mp-label">{t.inspector.lineStyleLabel}</span>
              <div className="mp-grade-pills" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                {(['polyline', 'smooth'] as const).map((styleOpt) => (
                  <button
                    key={styleOpt}
                    type="button"
                    className={`mp-grade-pill is-sm ${(activeLine.lineStyle ?? 'polyline') === styleOpt ? 'is-active' : ''}`}
                    onClick={() => updateLineStyle(activeLine.id, styleOpt)}
                  >
                    {t.lineStyles[styleOpt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="mp-section-label">{t.inspector.segmentsTitle}</div>

            {activeLine.segments.filter((s) => s.fromStationId !== s.toStationId).length ===
            0 ? (
              <div className="mp-list-empty">{t.inspector.noSegments}</div>
            ) : (
              <div className="mp-segment-list">
                {activeLine.segments
                  .filter((seg) => seg.fromStationId !== seg.toStationId)
                  .map((seg) => {
                    const fromSt = stations[seg.fromStationId];
                    const toSt = stations[seg.toStationId];
                    if (!fromSt || !toSt) return null;
                    const segDist = formatDistanceValue(
                      polylineDistanceKm([
                        fromSt.coordinates,
                        ...seg.waypoints,
                        toSt.coordinates,
                      ]),
                      distanceUnit
                    );
                    return (
                      <div key={seg.id} className="mp-segment-item">
                        <div className="mp-segment-route">
                          <strong>
                            {fromSt.code} → {toSt.code}
                          </strong>
                          <span>
                            {segDist.toFixed(2)} {distUnitLabel}
                            {seg.waypoints.length > 0
                              ? ` · ${seg.waypoints.length} ${t.inspector.waypointsCount}`
                              : ''}
                          </span>
                        </div>
                        <div className="mp-grade-pills">
                          {GRADES.map((g) => (
                            <button
                              key={g}
                              type="button"
                              className={`mp-grade-pill is-sm ${seg.grade === g ? 'is-active' : ''}`}
                              onClick={() => setSegmentGrade(activeLine.id, seg.id, g)}
                            >
                              {t.grades[g]}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : (
          <div className="mp-route-summary-list">
            {lineList.map((line) => {
              const stCount = getLineStationIds(line).length;
              const dist = computeLineDistance(line);
              const realSegs = line.segments.filter(
                (s) => s.fromStationId !== s.toStationId
              );
              const elevatedCount = realSegs.filter((s) => s.grade === 'elevated').length;
              const atGradeCount = realSegs.filter((s) => s.grade === 'at-grade').length;
              const undergroundCount = realSegs.filter((s) => s.grade === 'underground').length;

              return (
                <button
                  key={line.id}
                  type="button"
                  className="mp-summary-card"
                  onClick={() => setActiveLineId(line.id)}
                >
                  <div className="mp-summary-top">
                    <span
                      className="mp-line-badge"
                      style={{ backgroundColor: line.color }}
                    >
                      {line.code}
                    </span>
                    <div className="mp-line-info">
                      <div className="mp-line-name">
                        {language === 'th' ? line.nameTh : line.nameEn}
                      </div>
                      <div className="mp-line-meta">
                        <ModeIcon mode={line.mode} size={12} />
                        <span>{t.modes[line.mode]}</span>
                        {line.mode === 'ferry' && line.flagColor && (
                          <span
                            className="mp-flag-pill"
                            style={{ backgroundColor: line.flagColor }}
                          >
                            <Flag size={10} />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mp-summary-stats">
                    <span>
                      <AnimatedNumber value={stCount} /> {t.sidebar.stationsCount}
                    </span>
                    <span>
                      <AnimatedNumber value={dist} decimals={2} /> {distUnitLabel}
                    </span>
                  </div>
                  {realSegs.length > 0 && (
                    <div className="mp-summary-grades">
                      {elevatedCount > 0 && (
                        <span className="mp-grade-chip is-elevated">
                          {t.grades.elevated} {elevatedCount}
                        </span>
                      )}
                      {atGradeCount > 0 && (
                        <span className="mp-grade-chip is-at-grade">
                          {t.grades['at-grade']} {atGradeCount}
                        </span>
                      )}
                      {undergroundCount > 0 && (
                        <span className="mp-grade-chip is-underground">
                          {t.grades.underground} {undergroundCount}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
