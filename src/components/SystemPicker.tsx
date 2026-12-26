import { Plus, X } from 'lucide-react';
import {
  formatSystemLabel,
  SYSTEM_PRESETS,
  type TransitMode,
} from '../types/transit';
import { useTransitStore } from '../store/useTransitStore';

interface SystemPickerProps {
  mode: TransitMode;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}

export function SystemPicker({
  mode,
  value,
  onChange,
  label,
  placeholder,
}: SystemPickerProps) {
  const customSystems = useTransitStore((s) => s.customSystems);
  const addCustomSystem = useTransitStore((s) => s.addCustomSystem);
  const removeCustomSystem = useTransitStore((s) => s.removeCustomSystem);
  const language = useTransitStore((s) => s.language);

  const builtIn = SYSTEM_PRESETS[mode] ?? [];
  const custom = customSystems[mode] ?? [];

  const handleSaveCustom = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!builtIn.includes(trimmed) && !custom.includes(trimmed)) {
      addCustomSystem(mode, trimmed);
    }
  };

  return (
    <div className="mp-sys-picker">
      <span className="mp-label">{label}</span>
      <div className="mp-system-chips">
        {builtIn.map((p) => (
          <button
            key={p}
            type="button"
            className={`mp-system-chip ${value === p ? 'is-active' : ''}`}
            onClick={() => onChange(value === p ? '' : p)}
          >
            {formatSystemLabel(p, language)}
          </button>
        ))}
        {custom.map((c) => (
          <span
            key={c}
            className={`mp-system-chip is-custom ${value === c ? 'is-active' : ''}`}
          >
            <button
              type="button"
              className="mp-chip-text-btn"
              onClick={() => onChange(value === c ? '' : c)}
            >
              {c}
            </button>
            <button
              type="button"
              className="mp-chip-rm-btn"
              onClick={() => removeCustomSystem(mode, c)}
              title={language === 'th' ? 'ลบรายการนี้' : 'Remove'}
            >
              <X size={10} />
            </button>
          </span>
        ))}
      </div>
      <div className="mp-sys-input-row">
        <input
          type="text"
          className="mp-input"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={28}
        />
        <button
          type="button"
          className="mp-btn-primary mp-sys-add-btn"
          onClick={handleSaveCustom}
          disabled={!value.trim()}
          title={
            language === 'th'
              ? 'เพิ่มเป็นสัมปทาน / ระบบที่บันทึกไว้'
              : 'Save as custom concession / system'
          }
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
