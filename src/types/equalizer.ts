export type EqualizerSettings = {
  enabled: boolean;
  bands: number[];
  preampDb?: number;
  mono?: boolean;
  balance?: number;
};

export const EQUALIZER_BANDS = [
  { label: '60', name: 'SUB BASS', frequency: 60 },
  { label: '250', name: 'BASS', frequency: 250 },
  { label: '1K', name: 'LOW MID', frequency: 1000 },
  { label: '4K', name: 'HIGH MID', frequency: 4000 },
  { label: '16K', name: 'TREBLE', frequency: 16000 },
] as const;

export const EQUALIZER_PRESETS = [
  { name: 'Flat', bands: [0, 0, 0, 0, 0] },
  { name: 'Bass', bands: [7, 5, 1, 0, 1] },
  { name: 'Vocal', bands: [-2, 0, 4, 3, 1] },
  { name: 'Treble', bands: [-1, 0, 1, 4, 7] },
  { name: 'Rock', bands: [5, 3, -1, 2, 4] },
  { name: 'Jazz', bands: [3, 1, 1, 2, 3] },
  { name: 'Classical', bands: [3, 2, -1, 2, 3] },
  { name: 'Electronic', bands: [5, 3, 0, 2, 5] },
] as const;

export function isEqualizerSettings(value: unknown): value is EqualizerSettings {
  if (typeof value !== 'object' || value === null) return false;
  const settings = value as Partial<EqualizerSettings>;
  return (
    typeof settings.enabled === 'boolean' &&
    Array.isArray(settings.bands) &&
    settings.bands.length === EQUALIZER_BANDS.length &&
    settings.bands.every(
      (band) => typeof band === 'number' && Number.isFinite(band) && band >= -12 && band <= 12,
    ) &&
    (settings.preampDb === undefined ||
      (typeof settings.preampDb === 'number' &&
        Number.isFinite(settings.preampDb) &&
        settings.preampDb >= -12 &&
        settings.preampDb <= 12)) &&
    (settings.mono === undefined || typeof settings.mono === 'boolean') &&
    (settings.balance === undefined ||
      (typeof settings.balance === 'number' &&
        Number.isFinite(settings.balance) &&
        settings.balance >= -1 &&
        settings.balance <= 1))
  );
}
