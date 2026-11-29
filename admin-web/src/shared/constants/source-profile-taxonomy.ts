import taxonomy from '../../../../data/source-profile-taxonomy.json';

type GeoDefaults = Record<string, { label?: string }>;
type VerticalDefaults = Record<string, { label?: string }>;

const geoDefaults = (taxonomy as { geoDefaults?: GeoDefaults }).geoDefaults ?? {};
const verticalDefaults = (taxonomy as { verticalDefaults?: VerticalDefaults }).verticalDefaults ?? {};

function slugOptions(slugs: string[], labels: Record<string, { label?: string }>) {
  return slugs.map((value) => ({ value, label: labels[value]?.label ?? value }));
}

export const SOURCE_PROFILE_GEO_MARKET_OPTIONS = slugOptions(taxonomy.geoMarkets, geoDefaults);
export const SOURCE_PROFILE_VERTICAL_OPTIONS = slugOptions(taxonomy.verticals, verticalDefaults);
export const SOURCE_PROFILE_INDUSTRY_OPTIONS = taxonomy.industries.map((value) => ({ value, label: value }));
export const SOURCE_PROFILE_LANGUAGE_OPTIONS = taxonomy.contentLanguages.map((value) => ({ value, label: value }));
export const SOURCE_PROFILE_CONTENT_TYPE_OPTIONS = taxonomy.contentTypes.map((value) => ({ value, label: value }));
export const SOURCE_PROFILE_UPDATE_CADENCE_OPTIONS = taxonomy.updateCadences.map((value) => ({ value, label: value }));
export const SOURCE_PROFILE_AUDIENCE_OPTIONS = taxonomy.audiences.map((value) => ({ value, label: value }));
