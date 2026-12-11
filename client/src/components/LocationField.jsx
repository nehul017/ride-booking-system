import { useEffect, useState } from 'react';
import api from '../services/api';
import { inputClass } from './ui';

export default function LocationField({ label, value, onChange, placeholder }) {
  const [query, setQuery] = useState(value?.address || '');
  const [places, setPlaces] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setQuery(value?.address || '');
  }, [value?.address]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setPlaces([]);
      return undefined;
    }
    const handle = setTimeout(async () => {
      const { data } = await api.get('/locations/search', { params: { q: query } });
      setPlaces(data.data.places || []);
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  return (
    <div className="relative">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        className={inputClass}
        value={query}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          onChange(null);
        }}
      />
      {open && places.length ? (
        <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          {places.map((place) => (
            <button
              key={place.id || place.placeId}
              type="button"
              className="block w-full px-4 py-3 text-left hover:bg-mist"
              onClick={() => {
                const next = {
                  id: place.id,
                  placeId: place.placeId,
                  name: place.name,
                  address: place.address,
                  lat: place.lat,
                  lng: place.lng,
                };
                setQuery(place.address);
                setOpen(false);
                onChange(next);
              }}
            >
              <span className="block text-sm font-semibold">{place.name}</span>
              <span className="block text-xs text-slate-500">{place.address}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
