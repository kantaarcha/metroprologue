import { Sparkles, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG, CURRENT_PATCH } from '../constants/changelog';
import { useTransitStore } from '../store/useTransitStore';

export function ChangelogModal() {
  const changelogOpen = useTransitStore((s) => s.changelogOpen);
  const setChangelogOpen = useTransitStore((s) => s.setChangelogOpen);
  const language = useTransitStore((s) => s.language);

  if (!changelogOpen) return null;

  return (
    <div
      className="mp-modal-backdrop"
      onClick={() => setChangelogOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Update Patch Changelog"
    >
      <div className="mp-modal mp-cl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mp-modal-head">
          <div className="mp-modal-title">
            <Sparkles size={17} />
            <h2>
              {language === 'th' ? 'ประวัติการอัปเดต' : 'Update Patches'} ·{' '}
              <span className="mp-cl-cur">{APP_VERSION}</span>
            </h2>
          </div>
          <button
            type="button"
            className="mp-mini-btn"
            onClick={() => setChangelogOpen(false)}
            title={language === 'th' ? 'ปิด' : 'Close'}
          >
            <X size={18} />
          </button>
        </div>

        <div className="mp-modal-body mp-cl-list">
          {CHANGELOG.map((entry) => {
            const isCurrent = entry.patch === CURRENT_PATCH;
            const notes = language === 'th' ? entry.notesTh : entry.notesEn;
            return (
              <div
                key={entry.patch}
                className={`mp-cl-item ${isCurrent ? 'is-current' : ''}`}
              >
                <div className="mp-cl-item-head">
                  <span className="mp-cl-patch">{entry.patch}</span>
                  <span className="mp-cl-ver">{entry.version}</span>
                  {isCurrent && (
                    <span className="mp-cl-latest">
                      {language === 'th' ? 'ล่าสุด' : 'Latest'}
                    </span>
                  )}
                </div>
                <div className="mp-cl-title">
                  {language === 'th' ? entry.titleTh : entry.titleEn}
                </div>
                <ul className="mp-cl-notes">
                  {notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
