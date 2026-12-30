import type { TimeOfDayPreset, WeatherKind } from './types';

export interface WorldPalette {
  id: TimeOfDayPreset;
  label: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunElevation: number; // radians
  sunAzimuth: number; // radians
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  rimColor: string;
  rimIntensity: number;
  cloudLit: string;
  cloudShadow: string;
  waterShallow: string;
  waterDeep: string;
  lanternEmissive: number;
  fireflyOpacity: number;
  starOpacity: number;
  moonOpacity: number;
  grassTint: string;
  grassSunTint: string;
  exposure: number;
}

/**
 * Enchanted Bamboo Sanctuary unified art direction palettes:
 * Forest green #183D32 · Bamboo #6DAD53 · Meadow #91B965 · Sunlight #FFD89C
 * Turquoise #58BFC2 · Blossom pink #EFA8BA · Stone #8C94A0 · Night #18263F
 */
export const SANCTUARY_COLORS = {
  forestGreen: '#183D32',
  bamboo: '#6DAD53',
  meadow: '#91B965',
  sunlight: '#FFD89C',
  turquoise: '#58BFC2',
  blossomPink: '#EFA8BA',
  stone: '#8C94A0',
  night: '#18263F',
} as const;

export const TIME_PALETTES: Record<TimeOfDayPreset, WorldPalette> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    skyTop: '#4A89C8',
    skyMid: '#8FC8EA',
    skyHorizon: '#F2E7D3',
    fogColor: '#DCE8E0',
    fogDensity: 0.0044,
    sunColor: '#FFE1AD',
    sunIntensity: 2.55,
    sunElevation: 0.48,
    sunAzimuth: 0.78,
    hemiSky: '#B9E2F5',
    hemiGround: '#32523E',
    hemiIntensity: 1.08,
    ambientIntensity: 0.18,
    rimColor: '#9EDBD9',
    rimIntensity: 0.55,
    cloudLit: '#FFF6E6',
    cloudShadow: '#A9C3D9',
    waterShallow: '#58BFC2',
    waterDeep: '#185F73',
    lanternEmissive: 0.55,
    fireflyOpacity: 0.34,
    starOpacity: 0,
    moonOpacity: 0,
    grassTint: '#91B965',
    grassSunTint: '#FFD89C',
    exposure: 1.04,
  },
  afternoon: {
    id: 'afternoon',
    label: 'Afternoon',
    skyTop: '#2E72C4',
    skyMid: '#72B9EA',
    skyHorizon: '#DCEFF5',
    fogColor: '#CEE4E8',
    fogDensity: 0.004,
    sunColor: '#FFF2D6',
    sunIntensity: 2.75,
    sunElevation: 0.88,
    sunAzimuth: 1.58,
    hemiSky: '#BFE7FF',
    hemiGround: '#2C503B',
    hemiIntensity: 1.05,
    ambientIntensity: 0.16,
    rimColor: '#8ED6DB',
    rimIntensity: 0.48,
    cloudLit: '#FFFFFF',
    cloudShadow: '#9CBAD6',
    waterShallow: '#58BFC2',
    waterDeep: '#145873',
    lanternEmissive: 0.25,
    fireflyOpacity: 0.14,
    starOpacity: 0,
    moonOpacity: 0,
    grassTint: '#84B45E',
    grassSunTint: '#FFE6B3',
    exposure: 1.05,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    skyTop: '#273059',
    skyMid: '#B86A80',
    skyHorizon: '#FFD19A',
    fogColor: '#D9A183',
    fogDensity: 0.0076,
    sunColor: '#FFB36B',
    sunIntensity: 2.35,
    sunElevation: 0.19,
    sunAzimuth: 2.48,
    hemiSky: '#F0AE99',
    hemiGround: '#283635',
    hemiIntensity: 0.88,
    ambientIntensity: 0.2,
    rimColor: '#8FA0D4',
    rimIntensity: 0.65,
    cloudLit: '#FFD8A8',
    cloudShadow: '#6E5A7A',
    waterShallow: '#D99B7F',
    waterDeep: '#243C61',
    lanternEmissive: 2.0,
    fireflyOpacity: 0.9,
    starOpacity: 0.35,
    moonOpacity: 0.4,
    grassTint: '#7C9E55',
    grassSunTint: '#FFBA70',
    exposure: 1.02,
  },
  night: {
    id: 'night',
    label: 'Night',
    skyTop: '#0E1930',
    skyMid: '#18263F',
    skyHorizon: '#2B456B',
    fogColor: '#1B2D4B',
    fogDensity: 0.0086,
    sunColor: '#B8D4FF',
    sunIntensity: 1.25,
    sunElevation: 0.6,
    sunAzimuth: -0.92,
    hemiSky: '#5278B5',
    hemiGround: '#1D3B32',
    hemiIntensity: 0.92,
    ambientIntensity: 0.24,
    rimColor: '#58BFC2',
    rimIntensity: 0.48,
    cloudLit: '#4A638A',
    cloudShadow: '#1A2740',
    waterShallow: '#31768F',
    waterDeep: '#0E243D',
    lanternEmissive: 2.8,
    fireflyOpacity: 1.0,
    starOpacity: 1.0,
    moonOpacity: 1.0,
    grassTint: '#2E5947',
    grassSunTint: '#74B3C7',
    exposure: 1.06,
  },
};

export interface WeatherConfig {
  id: WeatherKind;
  label: string;
  fogMultiplier: number;
  sunMultiplier: number;
  rainOpacity: number;
  windMultiplier: number;
}

export const WEATHER_CONFIGS: Record<WeatherKind, WeatherConfig> = {
  clear: {
    id: 'clear',
    label: 'Clear',
    fogMultiplier: 1.0,
    sunMultiplier: 1.0,
    rainOpacity: 0,
    windMultiplier: 1.0,
  },
  rain: {
    id: 'rain',
    label: 'Rain',
    fogMultiplier: 1.5,
    sunMultiplier: 0.6,
    rainOpacity: 0.72,
    windMultiplier: 1.65,
  },
  fog: {
    id: 'fog',
    label: 'Fog',
    fogMultiplier: 2.25,
    sunMultiplier: 0.74,
    rainOpacity: 0,
    windMultiplier: 0.65,
  },
};

export const TIME_CYCLE_ORDER: readonly TimeOfDayPreset[] = [
  'morning',
  'afternoon',
  'sunset',
  'night',
];

export function timeOfDayFromNormalized(t: number): TimeOfDayPreset {
  const n = ((t % 1) + 1) % 1;
  if (n < 0.28) return 'morning';
  if (n < 0.56) return 'afternoon';
  if (n < 0.78) return 'sunset';
  return 'night';
}
