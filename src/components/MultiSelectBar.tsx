import { Trash2, X } from 'lucide-react';
import { useTransitStore } from '../store/useTransitStore';
import { TRANSLATIONS } from '../i18n/translations';

export function MultiSelectBar() {
  const language = useTransitStore((s) => s.language);
  const selectedStationIds = useTransitStore((s) => s.selectedStationIds);
  const deleteSelectedStations = useTransitStore((s) => s.deleteSelectedStations);
  const clearSelectedStations = useTransitStore((s) => s.clearSelectedStations);

  const t = TRANSLATIONS[language];

  if (selectedStationIds.length < 2) return null;

  return (
    <div className="mp-multiselect-bar" role="toolbar">
      <span className="mp-ms-count">
        {t.multiSelect.selected} <strong>{selectedStationIds.length}</strong>{' '}
        {t.sidebar.stationsCount}
      </span>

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
