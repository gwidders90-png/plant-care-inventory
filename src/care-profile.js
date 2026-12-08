// Care profile: the advice shown on a plant's listing.
// Each field remembers where it came from and whether the gardener edited it (constitution III).

export const CARE_FIELDS = [
  { key: 'description', label: 'About' },
  { key: 'commonNames', label: 'Also known as' },
  { key: 'family', label: 'Plant family' },
  { key: 'plantType', label: 'Type & life cycle' },
  { key: 'watering', label: 'Watering' },
  { key: 'light', label: 'Light' },
  { key: 'soil', label: 'Soil' },
  { key: 'hardiness', label: 'Hardiness' },
  { key: 'feeding', label: 'Feeding' },
  { key: 'pruning', label: 'Pruning' },
  { key: 'pests', label: 'Pests & diseases' },
  { key: 'toxicity', label: 'Toxicity (people & pets)' },
  { key: 'size', label: 'Mature size' },
  { key: 'timings', label: 'Seasonal timings' },
];

const KEYS = new Set(CARE_FIELDS.map((f) => f.key));
const MAX_LEN = 4000;

export function emptyCare() {
  return { fields: {}, importedFrom: [] };
}

export function parseCare(json) {
  try {
    const c = JSON.parse(json || '{}');
    return { fields: c.fields ?? {}, importedFrom: c.importedFrom ?? [] };
  } catch {
    return emptyCare();
  }
}

function clean(text) {
  if (text == null) return '';
  return String(text).trim().slice(0, MAX_LEN);
}

/**
 * Merge imported advice into an existing profile.
 * A field is replaced only when it is empty, was not edited by the gardener, or `overwrite` is set.
 * @param {object} care existing profile
 * @param {{source:string,sourceUrl?:string,id?:string,fields:Record<string,string>}} imported
 */
export function mergeImport(care, imported, { overwrite = false, now = new Date().toISOString() } = {}) {
  const fields = { ...care.fields };
  const changed = [];
  const kept = [];
  for (const [key, raw] of Object.entries(imported.fields ?? {})) {
    if (!KEYS.has(key)) continue;
    const value = clean(raw);
    if (!value) continue;
    const existing = fields[key];
    if (existing?.value && existing.edited && !overwrite) {
      kept.push(key);
      continue;
    }
    fields[key] = { value, source: imported.source, sourceUrl: imported.sourceUrl ?? null, edited: false };
    changed.push(key);
  }
  const importedFrom = [
    ...care.importedFrom.filter((i) => !(i.source === imported.source && i.id === imported.id)),
    { source: imported.source, id: imported.id ?? null, url: imported.sourceUrl ?? null, at: now },
  ];
  return { care: { fields, importedFrom }, changed, kept };
}

/** Apply the gardener's own edits. Empty text removes the field. */
export function applyEdits(care, edits) {
  const fields = { ...care.fields };
  for (const [key, raw] of Object.entries(edits ?? {})) {
    if (!KEYS.has(key)) continue;
    const value = clean(raw);
    if (!value) delete fields[key];
    else if (fields[key]?.value !== value) fields[key] = { value, source: 'You', sourceUrl: null, edited: true };
  }
  return { ...care, fields };
}
