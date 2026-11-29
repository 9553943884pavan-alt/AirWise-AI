import type { NAQICategory } from '@/lib/types';

export interface NAQICategoryMeta {
  category: NAQICategory;
  shortLabel: string;
  rangeLabel: string;
  accentHex: string;
  pillBg: string;
  pillBorder: string;
  pillInk: string;
  hazeClass: string;
  guidanceHint: string;
}

export const NAQI_CATEGORY_META: Record<NAQICategory, NAQICategoryMeta> = {
  Good: {
    category: 'Good',
    shortLabel: 'Good',
    rangeLabel: '0–50',
    accentHex: '#00B050',
    pillBg: '#E6F7EE',
    pillBorder: '#86EFAC',
    pillInk: '#0F172A',
    hazeClass: 'haze-good',
    guidanceHint: 'Minimal impact — normal outdoor routines are generally suitable.',
  },
  Satisfactory: {
    category: 'Satisfactory',
    shortLabel: 'Satisfactory',
    rangeLabel: '51–100',
    accentHex: '#92D050',
    pillBg: '#F1FAE6',
    pillBorder: '#BEF264',
    pillInk: '#0F172A',
    hazeClass: 'haze-satisfactory',
    guidanceHint: 'Minor breathing discomfort possible for unusually sensitive people.',
  },
  'Moderately Polluted': {
    category: 'Moderately Polluted',
    shortLabel: 'Moderate',
    rangeLabel: '101–200',
    accentHex: '#FFFF00',
    pillBg: '#FEFCE8',
    pillBorder: '#EAB308',
    pillInk: '#0F172A',
    hazeClass: 'haze-moderate',
    guidanceHint: 'Sensitive groups should pace outdoor exertion and check forecast windows.',
  },
  Poor: {
    category: 'Poor',
    shortLabel: 'Poor',
    rangeLabel: '201–300',
    accentHex: '#FF9900',
    pillBg: '#FFF4E5',
    pillBorder: '#F59E0B',
    pillInk: '#0F172A',
    hazeClass: 'haze-poor',
    guidanceHint: 'Consider an N95/FFP2 mask for longer outdoor commutes and limit heavy outdoor exercise.',
  },
  'Very Poor': {
    category: 'Very Poor',
    shortLabel: 'Very Poor',
    rangeLabel: '301–400',
    accentHex: '#FF0000',
    pillBg: '#FEECEC',
    pillBorder: '#FCA5A5',
    pillInk: '#0F172A',
    hazeClass: 'haze-very-poor',
    guidanceHint: 'Shift workouts indoors, keep windows closed during peak haze, and protect sensitive family members.',
  },
  Severe: {
    category: 'Severe',
    shortLabel: 'Severe',
    rangeLabel: '401–500+',
    accentHex: '#C00000',
    pillBg: '#FBEAEA',
    pillBorder: '#DC2626',
    pillInk: '#0F172A',
    hazeClass: 'haze-severe',
    guidanceHint: 'Avoid strenuous outdoor activity; prioritize indoor filtration and tight-fitting N95/FFP2 protection.',
  },
  'Insufficient Data': {
    category: 'Insufficient Data',
    shortLabel: 'Insufficient Data',
    rangeLabel: '—',
    accentHex: '#64748B',
    pillBg: '#F1F5F9',
    pillBorder: '#CBD5E1',
    pillInk: '#0F172A',
    hazeClass: 'haze-none',
    guidanceHint: 'Fewer than 3 CPCB pollutants (including PM2.5 or PM10) are currently available.',
  },
};

export function getNAQIMeta(category: NAQICategory): NAQICategoryMeta {
  return NAQI_CATEGORY_META[category] ?? NAQI_CATEGORY_META['Insufficient Data'];
}
