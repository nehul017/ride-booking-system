import { useEffect, useRef } from 'react';

function boundsOf(points) {
  const lngs = points.map((point) => point[0]);
  const lats = points.map((point) => point[1]);
  return {
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
  };
}

function SchematicMap({ pickup, destination, driver, path }) {
  const points = [];
  if (pickup) points.push([pickup.lng, pickup.lat]);
  if (destination) points.push([destination.lng, destination.lat]);
  if (driver?.lng != null) points.push([driver.lng, driver.lat]);
  (path || []).forEach((pair) => points.push(pair));
  const width = 640;
  const height = 420;
  const pad = 36;
  let project = () => [width / 2, height / 2];
  if (points.length) {
    const box = boundsOf(points);
    const spanLng = Math.max(box.maxLng - box.minLng, 0.01);
    const spanLat = Math.max(box.maxLat - box.minLat, 0.01);
    project = ([lng, lat]) => [
      pad + ((lng - box.minLng) / spanLng) * (width - pad * 2),
      height - pad - ((lat - box.minLat) / spanLat) * (height - pad * 2),
    ];
  }
  const line = (path?.length ? path : points)
    .map(project)
    .map((pair) => pair.join(','))
    .join(' ');
  const pickupPoint = pickup ? project([pickup.lng, pickup.lat]) : null;
  const dropPoint = destination ? project([destination.lng, destination.lat]) : null;
  const driverPoint = driver?.lng != null ? project([driver.lng, driver.lat]) : null;

  return (
    <div className="relative h-full min-h-[280px] overflow-hidden rounded-[28px] bg-[#e7eef2]">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full">
        <defs>
          <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M32 0H0V32" fill="none" stroke="#d5e0e6" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#grid)" />
        {line ? (
          <polyline
            points={line}
            fill="none"
            stroke="#0f766e"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {pickupPoint ? (
          <circle cx={pickupPoint[0]} cy={pickupPoint[1]} r="9" fill="#101828" />
        ) : null}
        {dropPoint ? <circle cx={dropPoint[0]} cy={dropPoint[1]} r="9" fill="#0f766e" /> : null}
        {driverPoint ? (
          <circle
            cx={driverPoint[0]}
            cy={driverPoint[1]}
            r="11"
            fill="#ffffff"
            stroke="#101828"
            strokeWidth="4"
          />
        ) : null}
      </svg>
      <div className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-slate-600">
        {import.meta.env.VITE_GOOGLE_MAPS_API_KEY
          ? 'Google Maps'
          : 'Route preview · add a Google Maps key for live tiles'}
      </div>
    </div>
  );
}

function GoogleMap({ pickup, destination, driver, path }) {
  const ref = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    function draw() {
      if (cancelled || !ref.current || !window.google?.maps) return;
      const center = pickup ? { lat: pickup.lat, lng: pickup.lng } : { lat: 40.758, lng: -73.9855 };
      if (!mapRef.current)
        mapRef.current = new window.google.maps.Map(ref.current, {
          center,
          zoom: 13,
          disableDefaultUI: true,
          zoomControl: true,
        });
      const map = mapRef.current;
      map.__markers?.forEach((marker) => marker.setMap(null));
      map.__line?.setMap(null);
      const markers = [];
      const add = (position, label) => {
        if (!position) return;
        markers.push(new window.google.maps.Marker({ position, map, label }));
      };
      add(pickup, 'A');
      add(destination, 'B');
      if (driver?.lat != null) add({ lat: driver.lat, lng: driver.lng }, 'D');
      if (path?.length) {
        map.__line = new window.google.maps.Polyline({
          path: path.map(([lng, lat]) => ({ lat, lng })),
          map,
          strokeColor: '#0f766e',
          strokeWeight: 5,
        });
      }
      map.__markers = markers;
      const focus = [pickup, destination, driver].filter((point) => point?.lat != null);
      if (focus.length > 1) {
        const bounds = new window.google.maps.LatLngBounds();
        focus.forEach((point) => bounds.extend(point));
        map.fitBounds(bounds, 48);
      } else {
        map.setCenter(center);
      }
    }
    if (window.google?.maps) draw();
    else {
      const existing = document.querySelector('script[data-google-maps]');
      if (!existing) {
        const script = document.createElement('script');
        script.src = `https://maps.googleapis.com/maps/api/js?key=${key}`;
        script.async = true;
        script.dataset.googleMaps = 'true';
        script.onload = draw;
        document.head.appendChild(script);
      } else {
        existing.addEventListener('load', draw);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [pickup, destination, driver, path]);

  return <div ref={ref} className="h-full min-h-[280px] rounded-[28px]" />;
}

export default function MapView(props) {
  if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return <SchematicMap {...props} />;
  return <GoogleMap {...props} />;
}
