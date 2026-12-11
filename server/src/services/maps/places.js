export const LOCAL_PLACES = [
  { id: 'nyc-times-square', name: 'Times Square', address: 'Times Square, Manhattan, NY', lat: 40.758, lng: -73.9855 },
  { id: 'nyc-central-park', name: 'Central Park', address: 'Central Park, New York, NY', lat: 40.7829, lng: -73.9654 },
  { id: 'nyc-empire', name: 'Empire State Building', address: '20 W 34th St, New York, NY', lat: 40.7484, lng: -73.9857 },
  { id: 'nyc-penn', name: 'Penn Station', address: 'Penn Station, New York, NY', lat: 40.7506, lng: -73.9935 },
  { id: 'nyc-grand-central', name: 'Grand Central', address: '89 E 42nd St, New York, NY', lat: 40.7527, lng: -73.9772 },
  { id: 'nyc-soho', name: 'SoHo', address: 'SoHo, New York, NY', lat: 40.7233, lng: -74.003 },
  { id: 'nyc-wall', name: 'Wall Street', address: 'Wall Street, New York, NY', lat: 40.7074, lng: -74.0113 },
  { id: 'nyc-brooklyn-bridge', name: 'Brooklyn Bridge', address: 'Brooklyn Bridge, New York, NY', lat: 40.7061, lng: -73.9969 },
  { id: 'nyc-williamsburg', name: 'Williamsburg', address: 'Williamsburg, Brooklyn, NY', lat: 40.7081, lng: -73.9571 },
  { id: 'nyc-columbia', name: 'Columbia University', address: 'Columbia University, New York, NY', lat: 40.8075, lng: -73.9626 },
  { id: 'nyc-jfk', name: 'JFK Airport', address: 'John F. Kennedy International Airport, Queens, NY', lat: 40.6413, lng: -73.7781 },
  { id: 'nyc-lga', name: 'LaGuardia Airport', address: 'LaGuardia Airport, Queens, NY', lat: 40.7769, lng: -73.874 },
  { id: 'sf-ferry', name: 'Ferry Building', address: 'Ferry Building, San Francisco, CA', lat: 37.7955, lng: -122.3937 },
  { id: 'sf-union', name: 'Union Square', address: 'Union Square, San Francisco, CA', lat: 37.7879, lng: -122.4075 },
  { id: 'sf-mission', name: 'Mission District', address: 'Mission District, San Francisco, CA', lat: 37.7599, lng: -122.4148 },
  { id: 'sf-wharf', name: 'Fisherman\'s Wharf', address: 'Fisherman\'s Wharf, San Francisco, CA', lat: 37.808, lng: -122.4177 },
  { id: 'sf-ggb', name: 'Golden Gate Bridge', address: 'Golden Gate Bridge, San Francisco, CA', lat: 37.8199, lng: -122.4783 },
  { id: 'sf-sfo', name: 'SFO Airport', address: 'San Francisco International Airport, CA', lat: 37.6213, lng: -122.379 },
  { id: 'la-lax', name: 'LAX Airport', address: 'Los Angeles International Airport, CA', lat: 33.9416, lng: -118.4085 },
  { id: 'la-santa-monica', name: 'Santa Monica Pier', address: 'Santa Monica Pier, Santa Monica, CA', lat: 34.0094, lng: -118.4973 },
  { id: 'la-hollywood', name: 'Hollywood', address: 'Hollywood, Los Angeles, CA', lat: 34.0928, lng: -118.3287 },
  { id: 'la-downtown', name: 'Downtown LA', address: 'Downtown Los Angeles, CA', lat: 34.0407, lng: -118.2468 },
  { id: 'chi-millennium', name: 'Millennium Park', address: 'Millennium Park, Chicago, IL', lat: 41.8826, lng: -87.6226 },
  { id: 'chi-ohare', name: "O'Hare Airport", address: "O'Hare International Airport, Chicago, IL", lat: 41.9742, lng: -87.9073 },
  { id: 'chi-navy', name: 'Navy Pier', address: 'Navy Pier, Chicago, IL', lat: 41.8917, lng: -87.6043 },
  { id: 'aus-downtown', name: 'Downtown Austin', address: 'Downtown Austin, TX', lat: 30.2672, lng: -97.7431 },
  { id: 'aus-ut', name: 'University of Texas', address: 'University of Texas at Austin, TX', lat: 30.2849, lng: -97.7341 },
  { id: 'aus-airport', name: 'Austin Airport', address: 'Austin-Bergstrom International Airport, TX', lat: 30.1975, lng: -97.6664 },
];

export function searchLocalPlaces(query) {
  const q = query.trim().toLowerCase();
  if (!q) return LOCAL_PLACES.slice(0, 8);
  return LOCAL_PLACES.filter((place) =>
    `${place.name} ${place.address}`.toLowerCase().includes(q)
  ).slice(0, 8);
}
