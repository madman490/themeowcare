import { CITIES } from "./format";

type City = (typeof CITIES)[number];

// Approximate centre of each city we serve, used to turn the visitor's location into a city.
// Done in the browser: the coordinates are never sent anywhere.
const CENTRES: Record<City, [number, number]> = {
  "Tiranë": [41.3275, 19.8187], "Durrës": [41.3231, 19.4414], "Vlorë": [40.4661, 19.4914], "Shkodër": [42.0683, 19.5126],
  "Elbasan": [41.1125, 20.0822], "Korçë": [40.6186, 20.7808], "Fier": [40.7239, 19.5561], "Berat": [40.7058, 19.9522],
  "Sarandë": [39.8756, 20.0053], "Lushnjë": [40.9419, 19.705], "Kavajë": [41.1856, 19.5569], "Pogradec": [40.9025, 20.6525],
  "Gjirokastër": [40.0758, 20.1389], "Lezhë": [41.7836, 19.6436], "Kamëz": [41.3817, 19.7603],
};

function km([a, b]: [number, number], [c, d]: [number, number]) {
  const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
  return Math.hypot(x, y) * 6371;
}

/** The city we serve closest to a point, or null when the point is far from all of them (e.g. abroad). */
export function nearestCity(lat: number, lng: number): City | null {
  let best: City | null = null, dist = Infinity;
  for (const c of CITIES) {
    const d = km([lat, lng], CENTRES[c]);
    if (d < dist) { dist = d; best = c; }
  }
  // Kamëz touches Tirana: only pick it when the point is clearly in Kamëz itself
  if (best === "Kamëz" && dist > 2.5) best = "Tiranë";
  return dist <= 40 ? best : null;
}

/** Asks the browser where the visitor is and returns the nearest city (null if refused, unavailable or too far). */
export function locateCity(): Promise<City | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(nearestCity(p.coords.latitude, p.coords.longitude)),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 30 * 60 * 1000 },
    );
  });
}
