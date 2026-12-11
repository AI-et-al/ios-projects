// widgy-icons: serves the right 3D weather icon for a forecast offset,
// consumed by Widgy image layers. Public endpoint (no auth): serves only
// weather-condition PNGs that are already public in AI-et-al/ios-projects.
//
// Deployed as Supabase Edge Function "icon" on project cusyejearwlwbqeabspa:
//   https://cusyejearwlwbqeabspa.supabase.co/functions/v1/icon
// GET ?offset=now|1h..6h|1d..7d [&set=full] [&lat=..&lon=..] [&debug=1]
// Weather from Open-Meteo (no key). Default location: Dallas, TX.
//
// Without `set` the answer is one of the 13 original prepped icons, as
// before. With set=full it is one of all 45, chosen by pick.ts.

import { pick } from "./pick.ts";

const ICON_BASE =
  "https://raw.githubusercontent.com/AI-et-al/ios-projects/18c0c465d14150b5f12a731d2b20ca96a55027c1/widgy/weather-widget/icons/prepped/";

// Pinned commit first; main as the fallback once that commit is merged.
const FULL_BASES = [
  "https://raw.githubusercontent.com/AI-et-al/ios-projects/49579a09ac3a46bb620d3e7ce0465c8fc6e387d5/widgy/weather-widget/icons/full/",
  "https://raw.githubusercontent.com/AI-et-al/ios-projects/main/widgy/weather-widget/icons/full/",
];

function condition(code: number, isDay: boolean): string {
  const dn = (d: string, n: string) => (isDay ? d : n);
  if (code === 0) return dn("clear-day", "clear-night");
  if (code === 1 || code === 2) return dn("partly-cloudy-day", "partly-cloudy-night");
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "sleet";
  if (code >= 51 && code <= 65) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 80 && code <= 82) return "rain";
  if (code === 95) return "thunderstorm";
  if (code === 96 || code === 99) return "hail";
  return "cloudy";
}

async function fetchFirst(urls: string[]): Promise<Response> {
  let last = "";
  for (const url of urls) {
    const r = await fetch(url);
    if (r.ok) return r;
    last = `${r.status} for ${url}`;
  }
  throw new Error(`icon fetch failed: ${last}`);
}

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : 0);

Deno.serve(async (req: Request) => {
  try {
    const u = new URL(req.url);
    const offset = u.searchParams.get("offset") ?? "now";
    const lat = u.searchParams.get("lat") ?? "32.7767";
    const lon = u.searchParams.get("lon") ?? "-96.797";
    const debug = u.searchParams.get("debug");
    const full = u.searchParams.get("set") === "full";
    const m = /^(?:now|([1-6])h|([1-7])d)$/.exec(offset);
    if (!m) {
      return Response.json({ error: "offset must be now|1h..6h|1d..7d" }, { status: 400 });
    }

    const wxUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
      `&longitude=${encodeURIComponent(lon)}` +
      `&hourly=weather_code,is_day,cloud_cover,rain,showers,snowfall,wind_gusts_10m,temperature_2m` +
      `&daily=weather_code,rain_sum,showers_sum,snowfall_sum,wind_gusts_10m_max,temperature_2m_max` +
      `&timezone=auto&forecast_days=8`;
    const wx = await (await fetch(wxUrl)).json();
    const H = wx.hourly, D = wx.daily;

    let code: number, isDay: boolean, when: string;
    let cloud = 0, rain = 0, snow = 0, gust = 0, temp = 0;
    let fullCode: number;
    if (offset === "now" || m[1]) {
      const n = offset === "now" ? 0 : parseInt(m[1], 10);
      const localNow = new Date(Date.now() + wx.utc_offset_seconds * 1000);
      const hourIso = localNow.toISOString().slice(0, 13) + ":00";
      let i = H.time.indexOf(hourIso);
      if (i < 0) i = 0;
      const j = Math.min(i + n, H.time.length - 1);
      code = H.weather_code[j];
      fullCode = code;
      isDay = H.is_day[j] === 1;
      when = H.time[j];
      cloud = num(H.cloud_cover[j]);
      rain = num(H.rain[j]) + num(H.showers[j]);
      snow = num(H.snowfall[j]);
      gust = num(H.wind_gusts_10m[j]);
      temp = num(H.temperature_2m[j]);
    } else {
      // Widgy convention (verified on-device): +1d = TODAY, +2d = tomorrow.
      const n = parseInt(m[2], 10) - 1;
      const j = Math.max(0, Math.min(n, D.time.length - 1));
      when = D.time[j];
      // Legacy set: the 1pm hourly code, because Open-Meteo's daily code is
      // the day's most severe condition and overweights brief events.
      const k = H.time.indexOf(when + "T13:00");
      code = k >= 0 ? H.weather_code[k] : D.weather_code[j];
      isDay = true; // daily rows always use day-variant icons
      // Full set: the daily code on purpose, so a day that has rain, snow
      // or a storm anywhere in it shows that icon.
      fullCode = D.weather_code[j];
      const a = H.time.indexOf(when + "T08:00"), b = H.time.indexOf(when + "T18:00");
      if (a >= 0 && b >= a) {
        const span = H.cloud_cover.slice(a, b + 1).map(num);
        cloud = span.reduce((s: number, v: number) => s + v, 0) / span.length;
      }
      rain = num(D.rain_sum[j]) + num(D.showers_sum[j]);
      snow = num(D.snowfall_sum[j]);
      gust = num(D.wind_gusts_10m_max[j]);
      temp = num(D.temperature_2m_max[j]);
    }

    if (full) {
      const alt = parseInt(when.slice(8, 10), 10) % 2 === 1;
      const input = { code: fullCode, isDay, cloud, rain, snow, gust, temp, alt };
      const p = pick(input);
      if (debug) return Response.json({ offset, when, set: "full", icon: p.id, why: p.why, ...input });
      const png = await fetchFirst(FULL_BASES.map((b) => `${b}${p.id}.png`));
      return new Response(await png.arrayBuffer(), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=1800",
        },
      });
    }

    const cond = condition(code, isDay);
    if (debug) {
      return Response.json({ offset, when, code, isDay, condition: cond });
    }

    const png = await fetch(ICON_BASE + cond + ".png");
    if (!png.ok) throw new Error(`icon fetch ${png.status} for ${cond}`);
    return new Response(await png.arrayBuffer(), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=1800",
      },
    });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
});
