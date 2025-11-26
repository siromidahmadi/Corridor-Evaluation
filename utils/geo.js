// utils/geo.js
const EARTH_RADIUS_METERS = 6371000;

function deg2rad(d) { return d * Math.PI / 180; }

function haversineDistance(lat1, lon1, lat2, lon2) {
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return EARTH_RADIUS_METERS * c;
}

function findNearby(lat, lon, locationsObj, radiusMeters = 500) {
  const results = [];
  Object.keys(locationsObj).forEach(name => {
    const p = locationsObj[name];
    const d = haversineDistance(lat, lon, p.lat, p.lon);
    if (d <= radiusMeters) results.push({ name, lat: p.lat, lon: p.lon, distance_m: Math.round(d) });
  });
  // sort by distance
  results.sort((a,b) => a.distance_m - b.distance_m);
  return results;
}

function generateNavigation(coords) {
  // Minimal nav payload for Unreal: target lat/lon and suggested zoom & tilt
  return {
    target: { lat: coords.lat, lon: coords.lon },
    camera: {
      zoom: 120000,       // approximate map zoom scale (tweak in Unreal mapping)
      pitch: 45,
      heading: 0
    },
    message: `Navigate to ${coords.lat}, ${coords.lon}` 
  };
}

module.exports = { haversineDistance, findNearby, generateNavigation };
