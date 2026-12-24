import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import {
  getActiveStationList,
  getLineStationIds,
  useTransitStore,
} from '../store/useTransitStore';
import { getLineBadgeStyle } from '../utils/color';
import { getMapInstance } from '../utils/mapBridge';
import { ModeIcon } from './ModeIcon';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  key: string;
  kind: 'line' | 'station';
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  badgeColor: string;
  isCircle?: boolean;
  mode?: 'train' | 'metro' | 'tram' | 'bus' | 'ferry' | 'van' | 'songthaew' | 'redtruck' | 'subaru' | 'popbus';
  flyTo?: [number, number];
}

export function SearchModal({ open, onClose }: SearchModalProps) {
  const language = useTransitStore((s) => s.language);
  const lines = useTransitStore((s) => s.lines);
  const stations = useTransitStore((s) => s.stations);
  const setActiveLineId = useTransitStore((s) => s.setActiveLineId);
  const setSelectedStationId = useTransitStore((s) => s.setSelectedStationId);

  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    Object.values(lines).forEach((line) => {
      const hay = [
        line.nameTh,
        line.nameEn,
        line.code,
        line.routeNumber ?? '',
        line.system ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!q || hay.includes(q)) {
        const ids = getLineStationIds(line);
        const firstSt = ids[0] ? stations[ids[0]] : undefined;
        hits.push({
          key: `line_${line.id}`,
          kind: 'line',
          id: line.id,
          title: (language === 'th' ? line.nameTh : line.nameEn) || line.code || line.id,
          subtitle:
            language === 'th'
              ? `สาย · ${ids.length} สถานี${line.system ? ` · ${line.system}` : ''}`
              : `Line · ${ids.length} stations${line.system ? ` · ${line.system}` : ''}`,
          badgeText: line.routeNumber || line.code || '•',
          badgeColor: line.color,
          isCircle: Boolean(line.routeNumber),
          mode: line.mode,
          flyTo: firstSt?.coordinates,
        });
      }
    });

    getActiveStationList(stations, lines).forEach((st) => {
      const hay = [st.nameTh, st.nameEn, st.code].join(' ').toLowerCase();
      if (!q || hay.includes(q)) {
        const line = Object.values(lines).find((l) =>
          l.segments.some((s) => s.fromStationId === st.id || s.toStationId === st.id)
        );
        hits.push({
          key: `st_${st.id}`,
          kind: 'station',
          id: st.id,
          title:
            (language === 'th' ? st.nameTh : st.nameEn) ||
            st.nameTh ||
            st.nameEn ||
            st.code ||
            (language === 'th' ? 'สถานีใหม่' : 'Unnamed station'),
          subtitle: line
            ? `${(language === 'th' ? line.nameTh : line.nameEn) || line.code}`
            : language === 'th'
              ? 'สถานีอิสระ'
              : 'Standalone station',
          badgeText: st.code || line?.routeNumber || line?.code || '•',
          badgeColor: line?.color || '#2563eb',
          flyTo: st.coordinates,
        });
      }
    });

    return hits.slice(0, 30);
  }, [query, lines, stations, language]);

  const choose = (hit: SearchHit) => {
    const map = getMapInstance();
    if (hit.kind === 'line') {
      setActiveLineId(hit.id);
      if (map && hit.flyTo) {
        map.flyTo({ center: hit.flyTo, zoom: Math.max(map.getZoom(), 12), duration: 650 });
      }
    } else {
      setSelectedStationId(hit.id);
      if (map && hit.flyTo) {
        map.flyTo({ center: hit.flyTo, zoom: Math.max(map.getZoom(), 14), duration: 650 });
      }
    }
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="mp-modal-backdrop mp-search-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={language === 'th' ? 'ค้นหาสถานีและสาย' : 'Search stations and lines'}
    >
      <div className="mp-search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-search-input-row">
          <Search size={16} className="mp-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="mp-search-input"
            placeholder={
              language === 'th'
                ? 'ค้นหาชื่อสถานี, รหัส, ชื่อสาย หรือหมายเลขสาย...'
                : 'Search station, code, line name, or route no...'
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                e.preventDefault();
                choose(results[activeIdx]);
              }
            }}
          />
          <kbd className="mp-search-kbd">ESC</kbd>
          <button type="button" className="mp-mini-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="mp-search-list">
          {results.length === 0 ? (
            <div className="mp-list-empty">
              {language === 'th' ? 'ไม่พบสถานีหรือสายที่ตรงกัน' : 'No matching stations or lines'}
            </div>
          ) : (
            results.map((hit, idx) => (
              <button
                key={hit.key}
                type="button"
                className={`mp-search-item ${idx === activeIdx ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => choose(hit)}
              >
                <span
                  className={hit.isCircle ? 'mp-line-num-circle is-xs' : 'mp-wf-code'}
                  style={getLineBadgeStyle(hit.badgeColor)}
                >
                  {hit.badgeText}
                </span>
                <span className="mp-search-item-text">
                  <strong>{hit.title}</strong>
                  <span>
                    {hit.kind === 'line' && hit.mode ? (
                      <ModeIcon mode={hit.mode} size={11} />
                    ) : (
                      <MapPin size={11} />
                    )}{' '}
                    {hit.subtitle}
                  </span>
                </span>
                <span className="mp-search-kind">
                  {hit.kind === 'line'
                    ? language === 'th'
                      ? 'สาย'
                      : 'Line'
                    : language === 'th'
                      ? 'สถานี'
                      : 'Station'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
