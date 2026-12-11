import { env } from '../../config/env.js';
import {
  estimateDurationSeconds,
  haversineMeters,
  interpolatePath,
  isValidCoord,
} from '../../utils/geo.js';
import { ApiError } from '../../utils/ApiError.js';
import { searchLocalPlaces } from './places.js';

function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;
    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;
    points.push([lng / 1e5, lat / 1e5]);
  }
  return points;
}

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2)
    return {
      provider: env.googleMapsApiKey ? 'google' : 'local',
      places: searchLocalPlaces(query || ''),
    };
  if (!env.googleMapsApiKey) {
    return { provider: 'local', places: searchLocalPlaces(query) };
  }
  const url = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
  url.searchParams.set('input', query);
  url.searchParams.set('types', 'geocode');
  url.searchParams.set('components', 'country:us');
  url.searchParams.set('key', env.googleMapsApiKey);
  const response = await fetch(url);
  const payload = await response.json();
  if (payload.status !== 'OK' && payload.status !== 'ZERO_RESULTS') {
    return {
      provider: 'local',
      places: searchLocalPlaces(query),
      warning: payload.error_message || payload.status,
    };
  }
  const places = (payload.predictions || []).slice(0, 6).map((item) => ({
    id: item.place_id,
    name: item.structured_formatting?.main_text || item.description,
    address: item.description,
    provider: 'google',
    placeId: item.place_id,
  }));
  return { provider: 'google', places };
}

export async function resolvePlace(place) {
  if (place.lat != null && place.lng != null) {
    const lat = Number(place.lat);
    const lng = Number(place.lng);
    if (!isValidCoord(lat, lng)) throw new ApiError(400, 'Invalid coordinates');
    return { address: place.address || place.name || 'Pinned location', lat, lng };
  }
  if (place.placeId && env.googleMapsApiKey) {
    const url = new URL('https://maps.googleapis.com/maps/api/place/details/json');
    url.searchParams.set('place_id', place.placeId);
    url.searchParams.set('fields', 'geometry,formatted_address,name');
    url.searchParams.set('key', env.googleMapsApiKey);
    const response = await fetch(url);
    const payload = await response.json();
    const loc = payload.result?.geometry?.location;
    if (!loc) throw new ApiError(400, 'Could not resolve that place');
    return {
      address: payload.result.formatted_address || payload.result.name,
      lat: loc.lat,
      lng: loc.lng,
    };
  }
  const match = searchLocalPlaces(place.address || place.name || place.id || '').find(
    (item) => item.id === place.id || item.address === place.address,
  );
  if (!match) throw new ApiError(400, 'Choose a location from search results');
  return { address: match.address, lat: match.lat, lng: match.lng };
}

export async function buildRoute(pickup, destination) {
  const straight = haversineMeters(pickup.lng, pickup.lat, destination.lng, destination.lat);
  if (straight < 30) throw new ApiError(400, 'Pickup and destination are too close');

  if (env.googleMapsApiKey) {
    const url = new URL('https://maps.googleapis.com/maps/api/directions/json');
    url.searchParams.set('origin', `${pickup.lat},${pickup.lng}`);
    url.searchParams.set('destination', `${destination.lat},${destination.lng}`);
    url.searchParams.set('mode', 'driving');
    url.searchParams.set('key', env.googleMapsApiKey);
    const response = await fetch(url);
    const payload = await response.json();
    const leg = payload.routes?.[0]?.legs?.[0];
    if (payload.status === 'OK' && leg) {
      return {
        provider: 'google',
        distanceMeters: leg.distance.value,
        durationSeconds: leg.duration.value,
        path: decodePolyline(payload.routes[0].overview_polyline.points),
      };
    }
  }

  const distanceMeters = Math.round(straight * 1.28);
  return {
    provider: 'estimated',
    distanceMeters,
    durationSeconds: estimateDurationSeconds(distanceMeters),
    path: interpolatePath([pickup.lng, pickup.lat], [destination.lng, destination.lat]),
  };
}
