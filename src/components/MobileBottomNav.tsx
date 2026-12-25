import { Cloud, Layers, Search, SlidersHorizontal } from 'lucide-react';
import { useTransitStore } from '../store/useTransitStore';
import type { CloudSyncState } from './CloudSyncModal';

export type MobileSheetMode = 'none' | 'lines' | 'details';

interface MobileBottomNavProps {
  activeSheet: MobileSheetMode;
  onToggleSheet: (mode: Exclude<MobileSheetMode, 'none'>) => void;
  onOpenSearch: () => void;
  onOpenCloudSync: () => void;
  cloudSyncStatus: CloudSyncState;
}

export function MobileBottomNav({
  activeSheet,
  onToggleSheet,
  onOpenSearch,
  onOpenCloudSync,
  cloudSyncStatus,
}: MobileBottomNavProps) {
  const language = useTransitStore((s) => s.language);

  return (
    <nav className="mp-mobile-nav" aria-label={language === 'th' ? 'เมนูมือถือ' : 'Mobile menu'}>
      <button
        type="button"
        className={`mp-mobile-nav-btn ${activeSheet === 'lines' ? 'is-active' : ''}`}
        onClick={() => onToggleSheet('lines')}
      >
        <Layers size={18} />
        <span>{language === 'th' ? 'สายรถ' : 'Lines'}</span>
      </button>

      <button type="button" className="mp-mobile-nav-btn" onClick={onOpenSearch}>
        <Search size={18} />
        <span>{language === 'th' ? 'ค้นหา' : 'Search'}</span>
      </button>

      <button
        type="button"
        className={`mp-mobile-nav-btn ${activeSheet === 'details' ? 'is-active' : ''}`}
        onClick={() => onToggleSheet('details')}
      >
        <SlidersHorizontal size={18} />
        <span>{language === 'th' ? 'ข้อมูล' : 'Info'}</span>
      </button>

      <button
        type="button"
        className={`mp-mobile-nav-btn ${cloudSyncStatus === 'synced' ? 'is-synced' : ''}`}
        onClick={onOpenCloudSync}
      >
        <Cloud size={18} />
        <span>{language === 'th' ? 'ซิงก์' : 'Sync'}</span>
      </button>
    </nav>
  );
}
