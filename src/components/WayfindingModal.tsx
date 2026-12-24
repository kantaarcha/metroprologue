import { useEffect, useState } from 'react';
import { Download, SignpostBig, X } from 'lucide-react';
import {
  getLinesPassingStation,
  useTransitStore,
} from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';
import { splitPipeLines } from '../utils/textBreak';
import { PipeText } from './PipeText';
import type { DoorSide } from '../types/transit';

type SignTheme = 'bts' | 'mrt' | 'srt' | 'led';

const SIGN_THEMES: Record<
  SignTheme,
  { label: string; bg: string; fg: string; sub: string; border: string; accent?: string }
> = {
  bts: { label: 'BTS White', bg: '#ffffff', fg: '#0f172a', sub: '#475569', border: '#cbd5e1' },
  mrt: { label: 'MRT Navy', bg: '#1e3a8a', fg: '#ffffff', sub: '#bfdbfe', border: '#1d4ed8' },
  srt: { label: 'SRT Aphiwat', bg: '#1f2937', fg: '#f9fafb', sub: '#fca5a5', border: '#dc2626' },
  led: { label: 'LED Matrix', bg: '#09090b', fg: '#fbbf24', sub: '#4ade80', border: '#27272a' },
};

const ARROWS = ['↑', '↓', '←', '→', '↗', '↖', '↘', '↙'];

export function WayfindingModal() {
  const wayfindingOpen = useTransitStore((s) => s.wayfindingOpen);
  const setWayfindingOpen = useTransitStore((s) => s.setWayfindingOpen);
  const language = useTransitStore((s) => s.language);
  const selectedStationId = useTransitStore((s) => s.selectedStationId);
  const stations = useTransitStore((s) => s.stations);
  const lines = useTransitStore((s) => s.lines);

  const [signTheme, setSignTheme] = useState<SignTheme>('bts');
  const [arrow, setArrow] = useState('↑');
  const [lineCode, setLineCode] = useState('BTS');
  const [lineColor, setLineColor] = useState('#76b82a');
  const [destTh, setDestTh] = useState('สถานีกลางกรุงเทพอภิวัฒน์');
  const [destEn, setDestEn] = useState('Krung Thep Aphiwat');
  const [platform, setPlatform] = useState('1');
  const [exitLabel, setExitLabel] = useState('');
  const [doorSide, setDoorSide] = useState<DoorSide>('left');

  useEffect(() => {
    if (!wayfindingOpen || !selectedStationId) return;
    const st = stations[selectedStationId];
    if (!st) return;
    const passing = getLinesPassingStation(lines, st.id);
    if (passing.length > 0) {
      setLineCode(passing[0].code);
      setLineColor(passing[0].color);
      const pf = st.platforms?.find((p) => p.lineId === passing[0].id);
      if (pf) {
        setPlatform(pf.platform);
        setDoorSide(pf.doorSide);
      }
    }
    setDestTh(st.nameTh);
    setDestEn(st.nameEn);
    if (st.exits.length > 0) setExitLabel(st.exits[0].label);
  }, [wayfindingOpen, selectedStationId, stations, lines]);

  if (!wayfindingOpen) return null;

  const t = TRANSLATIONS[language];
  const palette = SIGN_THEMES[signTheme];
  const doorText =
    doorSide === 'left'
      ? t.stationCard.doorLeft
      : doorSide === 'right'
        ? t.stationCard.doorRight
        : t.stationCard.doorBoth;

  const handleExportPng = () => {
    const w = 960;
    const h = 320;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background sign body
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, w, h);

    // Top stripe with line color
    ctx.fillStyle = lineColor;
    ctx.fillRect(0, 0, w, 18);

    // Arrow
    ctx.fillStyle = palette.fg;
    ctx.font = '700 96px "Google Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(arrow, 48, h / 2 + 8);

    // Line code pill
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.roundRect(156, 74, 130, 58, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Google Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lineCode || 'LINE', 221, 104);
    ctx.textAlign = 'left';

    // Destination TH (pipe breaks supported)
    ctx.fillStyle = palette.fg;
    ctx.font = '700 42px "Google Sans", "Noto Sans Thai", sans-serif';
    const thLines = splitPipeLines(destTh);
    thLines.slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, 306, 96 + idx * 48);
    });

    // Destination EN
    ctx.fillStyle = palette.sub;
    ctx.font = '500 26px "Google Sans", sans-serif';
    const enY = thLines.length > 1 ? 196 : 152;
    splitPipeLines(destEn).slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, 306, enY + idx * 32);
    });

    // Bottom info pills (Platform / Exit / Door Side)
    let pillX = 156;
    const pillY = h - 76;
    const drawPill = (text: string, bg: string, fg: string) => {
      ctx.font = '700 22px "Google Sans", "Noto Sans Thai", sans-serif';
      const tw = ctx.measureText(text).width + 30;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, tw, 44, 10);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(text, pillX + 15, pillY + 23);
      pillX += tw + 12;
    };

    if (platform.trim()) {
      drawPill(`${t.wayfinding.platformLabel} ${platform}`, palette.fg, palette.bg);
    }
    if (exitLabel.trim()) {
      drawPill(`${t.wayfinding.exitLabel} ${exitLabel}`, '#f59e0b', '#0f172a');
    }
    drawPill(`${t.wayfinding.doorLabel}: ${doorText}`, 'rgba(148,163,184,0.28)', palette.fg);

    const a = document.createElement('a');
    a.download = `wayfinding-${lineCode || 'sign'}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div
      className="mp-modal-backdrop"
      onClick={() => setWayfindingOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label={t.wayfinding.title}
    >
      <div className="mp-modal mp-wf-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-modal-head">
          <div className="mp-modal-title">
            <SignpostBig size={18} />
            <h2>{t.wayfinding.title}</h2>
          </div>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setWayfindingOpen(false)}
            title={t.wayfinding.close}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mp-modal-body">
          {/* Live Sign Preview */}
          <div
            className="mp-wf-preview"
            style={{
              backgroundColor: palette.bg,
              color: palette.fg,
              borderColor: palette.border,
            }}
          >
            <div className="mp-wf-topstripe" style={{ backgroundColor: lineColor }} />
            <div className="mp-wf-main">
              <span className="mp-wf-arrow">{arrow}</span>
              <div className="mp-wf-content">
                <div className="mp-wf-line-row">
                  <span className="mp-wf-badge" style={{ backgroundColor: lineColor }}>
                    {lineCode || 'LINE'}
                  </span>
                  <div className="mp-wf-dest">
                    <div className="mp-wf-th">
                      <PipeText text={destTh || '—'} />
                    </div>
                    <div className="mp-wf-en" style={{ color: palette.sub }}>
                      <PipeText text={destEn || ''} />
                    </div>
                  </div>
                </div>
                <div className="mp-wf-meta-pills">
                  {platform.trim() && (
                    <span
                      className="mp-wf-pill"
                      style={{ backgroundColor: palette.fg, color: palette.bg }}
                    >
                      {t.wayfinding.platformLabel} {platform}
                    </span>
                  )}
                  {exitLabel.trim() && (
                    <span className="mp-wf-pill is-exit">
                      {t.wayfinding.exitLabel} {exitLabel}
                    </span>
                  )}
                  <span className="mp-wf-pill is-door">
                    {t.wayfinding.doorLabel}: {doorText}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="mp-wf-controls">
            <label className="mp-field">
              <span>{t.wayfinding.themeLabel}</span>
              <div className="mp-system-chips">
                {(Object.keys(SIGN_THEMES) as SignTheme[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`mp-system-chip ${signTheme === key ? 'is-active' : ''}`}
                    onClick={() => setSignTheme(key)}
                  >
                    {SIGN_THEMES[key].label}
                  </button>
                ))}
              </div>
            </label>

            <label className="mp-field">
              <span>{t.wayfinding.arrowLabel}</span>
              <div className="mp-system-chips">
                {ARROWS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`mp-system-chip ${arrow === a ? 'is-active' : ''}`}
                    onClick={() => setArrow(a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </label>

            <div className="mp-wf-grid-2">
              <label className="mp-field">
                <span>{t.wayfinding.lineCodeLabel}</span>
                <div className="mp-color-row">
                  <input
                    type="color"
                    className="mp-color-wheel-sm"
                    value={lineColor}
                    onChange={(e) => setLineColor(e.target.value)}
                  />
                  <input
                    type="text"
                    className="mp-input"
                    value={lineCode}
                    onChange={(e) => setLineCode(e.target.value.toUpperCase())}
                    maxLength={8}
                  />
                </div>
              </label>

              <label className="mp-field">
                <span>{t.wayfinding.doorLabel}</span>
                <select
                  className="mp-select-input"
                  value={doorSide}
                  onChange={(e) => setDoorSide(e.target.value as DoorSide)}
                >
                  <option value="left">{t.stationCard.doorLeft}</option>
                  <option value="right">{t.stationCard.doorRight}</option>
                  <option value="both">{t.stationCard.doorBoth}</option>
                </select>
              </label>
            </div>

            <div className="mp-wf-grid-2">
              <label className="mp-field">
                <span>{t.wayfinding.destThLabel}</span>
                <input
                  type="text"
                  className="mp-input"
                  value={destTh}
                  onChange={(e) => setDestTh(e.target.value)}
                />
              </label>
              <label className="mp-field">
                <span>{t.wayfinding.destEnLabel}</span>
                <input
                  type="text"
                  className="mp-input"
                  value={destEn}
                  onChange={(e) => setDestEn(e.target.value)}
                />
              </label>
            </div>

            <div className="mp-wf-grid-2">
              <label className="mp-field">
                <span>{t.wayfinding.platformLabel}</span>
                <input
                  type="text"
                  className="mp-input"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  placeholder="1, 2, A..."
                />
              </label>
              <label className="mp-field">
                <span>{t.wayfinding.exitLabel}</span>
                <input
                  type="text"
                  className="mp-input"
                  value={exitLabel}
                  onChange={(e) => setExitLabel(e.target.value)}
                  placeholder="1, 2, 3..."
                />
              </label>
            </div>
          </div>

          <div className="mp-card-footer">
            <button type="button" className="mp-btn-primary" onClick={handleExportPng}>
              <Download size={14} />
              <span>{t.wayfinding.exportSign}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
