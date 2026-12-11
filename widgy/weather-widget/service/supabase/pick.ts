// Chooses one of the 45 icons in icons/full for a set of forecast values.
// Pure function, no I/O, so it can be tested outside the edge runtime.

export interface Wx {
  code: number;     // WMO weather code (Open-Meteo)
  isDay: boolean;
  cloud: number;    // cloud cover, %
  rain: number;     // rain + showers, mm
  snow: number;     // snowfall, cm
  gust: number;     // wind gusts, km/h
  temp: number;     // air temperature, °C
  alt: boolean;     // flips between pixel-identical twins (odd day of month)
}

export const THICK_CLOUD = 85;   // % cover at which the solid-cloud art takes over
export const DUST_GUST = 60;     // km/h, dry and this windy: blowing dust
export const TORNADO_GUST = 120; // km/h
export const HEAT = 38;          // °C (100 °F): sun-and-haze instead of plain sun

export function pick(w: Wx): { id: number; why: string } {
  const dn = (d: number, n: number) => (w.isDay ? d : n);
  const twin = (a: number, b: number) => (w.alt ? b : a);
  const thick = w.cloud >= THICK_CLOUD;
  const c = w.code;

  if (w.gust >= TORNADO_GUST) return { id: twin(1088, 1105), why: "destructive wind" };

  if (c === 96 || c === 99) {
    return thick
      ? { id: dn(1104, 1110), why: "thunderstorm with hail, thick cloud" }
      : { id: dn(1071, 1080), why: "thunderstorm with hail, broken cloud" };
  }
  if (c === 95) {
    return thick
      ? { id: dn(1100, 1109), why: "thunderstorm, thick cloud" }
      : { id: dn(1070, 1076), why: "thunderstorm, broken cloud" };
  }

  if (c === 56 || c === 57 || c === 66 || c === 67) return { id: dn(1092, 1101), why: "freezing rain" };
  if (w.rain >= 0.5 && w.snow >= 0.3) return { id: thick ? 1098 : 1087, why: "rain and snow mixed" };

  if (c === 71 || c === 77) return { id: 1097, why: "light snow" };
  if (c === 73) return { id: 1091, why: "snow" };
  if (c === 75 || c === 86) return { id: 1086, why: "heavy snow" };
  if (c === 85) return { id: twin(1064, 1084), why: "snow showers" };

  if (c === 51 || c === 53 || c === 55) return { id: dn(1065, 1077), why: "drizzle" };

  if (c === 80) return { id: dn(1067, 1079), why: "light showers" };
  if (c === 81 || c === 82) return { id: dn(1063, 1078), why: "heavy showers" };
  if (c === 61) {
    return thick
      ? { id: dn(1096, 1103), why: "light rain, thick cloud" }
      : { id: dn(1067, 1079), why: "light rain, broken cloud" };
  }
  if (c === 63 || c === 65) {
    return thick
      ? { id: dn(1090, 1102), why: "rain, thick cloud" }
      : { id: dn(1063, 1078), why: "rain, broken cloud" };
  }

  if (c === 45 || c === 48) return { id: dn(1095, 1106), why: "fog" };

  // dry from here on
  if (w.gust >= DUST_GUST) return { id: twin(1085, 1094), why: "dry and very windy" };
  const hot = w.isDay && w.temp >= HEAT;
  if (c === 0) return hot ? { id: 1066, why: "clear and hot" } : { id: dn(1068, twin(1075, 1093)), why: "clear" };
  if (c === 1) return hot ? { id: 1066, why: "mostly clear and hot" } : { id: dn(1073, 1082), why: "mostly clear" };
  if (c === 2) {
    return w.cloud >= 60
      ? { id: dn(1107, 1111), why: "partly cloudy, more cloud than sky" }
      : { id: dn(twin(1069, 1072), 1081), why: "partly cloudy" };
  }
  return { id: dn(1107, 1112), why: "overcast" };
}
