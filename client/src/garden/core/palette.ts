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
  waterShallow: string;
  waterDeep: string;
  lanternEmissive: number;
  fireflyOpacity: number;
  starOpacity: number;
  exposure: number;
}

export const TIME_PALETTES: Record<TimeOfDayPreset, WorldPalette> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    skyTop: '#4f9be8',
    skyMid: '#93cef5',
    skyHorizon: '#dff4ff',
    fogColor: '#d7eef7',
    fogDensity: 0.0085,
    sunColor: '#fff6de',
    sunIntensity: 2.35,
    sunElevation: 0.56,
    sunAzimuth: 0.72,
    hemiSky: '#b7e4ff',
    hemiGround: '#597a49',
    hemiIntensity: 1.05,
    ambientIntensity: 0.25,
    waterShallow: '#5ad6e2',
    waterDeep: '#1d7698',
    lanternEmissive: 0.25,
    fireflyOpacity: 0.2,
    starOpacity: 0,
    exposure: 1.06,
  },
  afternoon: {
    id: 'afternoon',
    label: 'Afternoon',
    skyTop: '#2b7de9',
    skyMid: '#7bc3ff',
    skyHorizon: '#e9f6ff',
    fogColor: '#d8eef8',
    fogDensity: 0.0072,
    sunColor: '#fffbef',
    sunIntensity: 2.65,
    sunElevation: 0.96,
    sunAzimuth: 1.65,
    hemiSky: '#c7ecff',
    hemiGround: '#608245',
    hemiIntensity: 1.15,
    ambientIntensity: 0.28,
    waterShallow: '#55e0ea',
    waterDeep: '#166f98',
    lanternEmissive: 0.15,
    fireflyOpacity: 0.08,
    starOpacity: 0,
    exposure: 1.08,
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset',
    skyTop: '#312c69',
    skyMid: '#b55670',
    skyHorizon: '#ffbc7d',
    fogColor: '#e49b7d',
    fogDensity: 0.0115,
    sunColor: '#ff9d57',
    sunIntensity: 2.1,
    sunElevation: 0.18,
    sunAzimuth: 2.55,
    hemiSky: '#ffba91',
    hemiGround: '#4a3f52',
    hemiIntensity: 0.92,
    ambientIntensity: 0.26,
    waterShallow: '#e59a7d',
    waterDeep: '#2e3e6b',
    lanternEmissive: 1.65,
    fireflyOpacity: 0.85,
    starOpacity: 0.25,
    exposure: 1.02,
  },
  night: {
    id: 'night',
    label: 'Night',
    skyTop: '#070b1f',
    skyMid: '#121d42',
    skyHorizon: '#233460',
    fogColor: '#192547',
    fogDensity: 0.0135,
    sunColor: '#b7d0ff',
    sunIntensity: 0.72,
    sunElevation: 0.62,
    sunAzimuth: -0.95,
    hemiSky: '#3b5791',
    hemiGround: '#1a2720',
    hemiIntensity: 0.68,
    ambientIntensity: 0.24,
    waterShallow: '#2d688f',
    waterDeep: '#0d223d',
    lanternEmissive: 2.4,
    fireflyOpacity: 1.0,
    starOpacity: 1.0,
    exposure: 0.98,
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
    fogMultiplier: 1.55,
    sunMultiplier: 0.62,
    rainOpacity: 0.65,
    windMultiplier: 1.75,
  },
  fog: {
    id: 'fog',
    label: 'Fog',
    fogMultiplier: 2.45,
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
