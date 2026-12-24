import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ALL_FACILITIES, type StationFacility } from '../types/transit';
import { useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';

export function MultiSelectBar() {
  const language = useTransitStore((s) => s.language);
  const selectedStationIds = useTransitStore((s) => s.selectedStationIds);
  const addFacilityToSelectedStations = useTransitStore(
    (s) => s.addFacilityToSelectedStations
  );
  const deleteSelectedStations = useTransitStore((s) => s.deleteSelectedStations);
  const clearSelectedStations = useTransitStore((s) => s.clearSelectedStations);

  const [pickedFacility, setPickedFacility] = useState<StationFacility>('elevator');
  const t = TRANSLATIONS[language];

  if (selectedStationIds.length < 2) return null;

  return (
    <div className="mp-multiselect-bar" role="toolbar">
      <span className="mp-ms-count">
        {t.multiSelect.selected} <strong>{selectedStationIds.length}</strong>{' '}
        {t.sidebar.stationsCount}
      </span>

      <div className="mp-ms-facility">
        <select
          className="mp-ms-select"
          value={pickedFacility}
          onChange={(e) => setPickedFacility(e.target.value as StationFacility)}
        >
          {ALL_FACILITIES.map((fac) => (
            <option key={fac} value={fac}>
              {t.facilities[fac]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="mp-btn-primary mp-ms-btn"
          onClick={() => addFacilityToSelectedStations(pickedFacility)}
        >
          {t.multiSelect.addFacility}
        </button>
      </div>

      <button
        type="button"
        className="mp-btn-ghost is-danger mp-ms-btn"
        onClick={() => {
          if (window.confirm(t.multiSelect.confirmDeleteMany)) {
            deleteSelectedStations();
          }
        }}
      >
        <Trash2 size={14} />
        <span>{t.multiSelect.deleteSelected}</span>
      </button>

      <button
        type="button"
        className="mp-mini-btn"
        onClick={clearSelectedStations}
        title={t.multiSelect.clear}
      >
        <X size={15} />
      </button>
    </div>
  );
}
