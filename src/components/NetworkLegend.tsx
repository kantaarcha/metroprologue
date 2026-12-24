import { ChevronDown, ChevronUp, Flag, Map } from 'lucide-react';
import {
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { polylineDistanceKm } from '../utils/geometry';
import { formatDistanceValue, getDistanceUnitLabel } from '../utils/units';
import { TRANSLATIONS } from '../i18n/translations';
import { AnimatedNumber } from './AnimatedNumber';

export function NetworkLegend() {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const legendOpen = useTransitStore((s) => s.legendOpen);
  const distanceUnit = useTransitStore((s) => s.distanceUnit);
  const toggleLegendOpen = useTransitStore((s) => s.toggleLegendOpen);

  const t = TRANSLATIONS[language];

  const lineList = Object.values(lines);
  const stationList = Object.values(stations);

  let totalKm = 0;
  lineList.forEach((line) => {
    line.segments.forEach((seg) => {
      if (seg.fromStationId === seg.toStationId) return;
      const fromSt = stations[seg.fromStationId];
      const toSt = stations[seg.toStationId];
      if (!fromSt || !toSt) return;
      totalKm += polylineDistanceKm([
        fromSt.coordinates,
        ...seg.waypoints,
        toSt.coordinates,
      ]);
    });
  });

  const distVal = formatDistanceValue(totalKm, distanceUnit);
  const distUnitLabel = getDistanceUnitLabel(distanceUnit, language);

  const hubCount = stationList.filter(
    (st) => getLinesPassingStation(lines, st.id).length >= 2
  ).length;

  return (
    <div className={`mp-legend ${legendOpen ? 'is-open' : ''}`}>
      <button
        type="button"
        className="mp-legend-toggle"
        onClick={toggleLegendOpen}
        aria-expanded={legendOpen}
      >
        <Map size={14} />
        <span className="mp-legend-summary">
          <strong>
            <AnimatedNumber value={lineList.length} />
          </strong>{' '}
          {t.legend.lines} ·{' '}
          <strong>
            <AnimatedNumber value={stationList.length} />
          </strong>{' '}
          {t.legend.stations} ·{' '}
          <strong>
            <AnimatedNumber value={distVal} decimals={1} />
          </strong>{' '}
          {distUnitLabel}
        </span>
        {legendOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>

      {legendOpen && (
        <div className="mp-legend-body">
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

          <div className="mp-legend-section-title">{t.legend.modes}</div>
          <div className="mp-legend-symbols">
            <div className="mp-legend-row">
              <span className="mp-sym-line is-elevated" />
              <span>{t.grades.elevated}</span>
            </div>
            <div className="mp-legend-row">
              <span className="mp-sym-line is-at-grade" />
              <span>{t.grades['at-grade']}</span>
            </div>
            <div className="mp-legend-row">
              <span className="mp-sym-line is-underground" />
              <span>{t.grades.underground}</span>
            </div>
            <div className="mp-legend-row">
              <span className="mp-sym-hub" />
              <span>{t.legend.interchange}</span>
            </div>
            <div className="mp-legend-row">
              <span className="mp-sym-ferry">
                <Flag size={10} />
              </span>
              <span>{t.legend.ferryFlag}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
