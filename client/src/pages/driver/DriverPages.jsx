import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../../services/api';
import { connectSocket } from '../../services/socket';
import MapView from '../../components/MapView';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  Spinner,
  inputClass,
  statusTone,
} from '../../components/ui';
import { miles, minutes, money, when } from '../../utils/format';

export function DriverDashboard() {
  const [profile, setProfile] = useState(null);
  const [online, setOnline] = useState(false);
  const [offers, setOffers] = useState([]);
  const [active, setActive] = useState(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  async function load() {
    const [me, offerRes, activeRes] = await Promise.all([
      api.get('/drivers/me'),
      api.get('/drivers/offers'),
      api.get('/rides/active'),
    ]);
    setProfile(me.data.data.profile);
    setOnline(Boolean(me.data.data.profile?.isOnline));
    setOffers(offerRes.data.data || []);
    setActive(activeRes.data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
    const socket = connectSocket();
    const refresh = () => load().catch(() => {});
    socket?.on('driver:ride-request', refresh);
    socket?.on('driver:ride-closed', refresh);
    socket?.on('ride:cancelled', refresh);
    socket?.on('notification', refresh);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(clock);
      socket?.off('driver:ride-request', refresh);
      socket?.off('driver:ride-closed', refresh);
      socket?.off('ride:cancelled', refresh);
      socket?.off('notification', refresh);
    };
  }, []);

  useEffect(() => {
    if (!online) return undefined;
    const send = () => {
      navigator.geolocation?.getCurrentPosition((position) => {
        connectSocket()?.emit('driver:location-update', {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          heading: position.coords.heading || 0,
          speed: position.coords.speed || 0,
        });
      });
    };
    send();
    const timer = setInterval(send, 8000);
    return () => clearInterval(timer);
  }, [online]);

  async function toggle() {
    setError('');
    try {
      if (!online) {
        const position = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject),
        );
        await api.post('/drivers/availability', {
          online: true,
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      } else {
        await api.post('/drivers/availability', { online: false });
      }
      await load();
    } catch (err) {
      setError(errorMessage(err, 'Location permission is required to go online'));
    }
  }

  async function respond(rideId, accept) {
    if (accept) await api.post(`/rides/${rideId}/accept`);
    else await api.post(`/rides/${rideId}/reject`);
    await load();
  }

  if (!profile)
    return error ? <Alert>{error}</Alert> : <Spinner label="Loading driver dashboard" />;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="text-sm text-slate-500">Verification</p>
            <h1 className="text-3xl font-extrabold">{profile.verificationStatus}</h1>
            <p className="text-sm text-slate-500">
              {profile.vehicle
                ? `${profile.vehicle.color} ${profile.vehicle.make} ${profile.vehicle.model}`
                : 'Add a vehicle before going online.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={online ? 'tide' : 'primary'} onClick={toggle}>
              {online ? 'Online' : 'Go online'}
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await api.post('/drivers/availability', {
                  online: true,
                  lat: 40.758,
                  lng: -73.9855,
                });
                await load();
              }}
            >
              Use Midtown demo location
            </Button>
          </div>
        </Card>
        {error ? <Alert>{error}</Alert> : null}
        {profile.verificationStatus !== 'approved' ? (
          <Alert tone="amber">
            An admin must approve your license, registration, insurance, photo, and vehicle.
          </Alert>
        ) : null}
        {offers.map((offer) => {
          const seconds = Math.max(0, Math.round((new Date(offer.expiresAt) - now) / 1000));
          return (
            <Card key={offer.rideId} className="p-5">
              <div className="flex items-center justify-between">
                <Badge tone="amber">{offer.category}</Badge>
                <span className="font-bold">{seconds}s</span>
              </div>
              <h2 className="mt-3 text-2xl font-extrabold">
                {money(offer.fare.driverEarningsCents)}
              </h2>
              <p className="text-sm text-slate-500">
                Your earnings estimate · rider pays {money(offer.fare.totalCents)}
              </p>
              <p className="mt-3 font-semibold">{offer.pickup.address}</p>
              <p className="text-sm text-slate-500">to {offer.destination.address}</p>
              <p className="mt-2 text-sm">
                {miles(offer.distanceMeters)} · {minutes(offer.durationSeconds)} ·{' '}
                {offer.rider.firstName}
              </p>
              <div className="mt-4 flex gap-2">
                <Button onClick={() => respond(offer.rideId, true)}>Accept</Button>
                <Button variant="ghost" onClick={() => respond(offer.rideId, false)}>
                  Decline
                </Button>
              </div>
            </Card>
          );
        })}
        {!offers.length && !active ? (
          <Empty
            title="No ride requests"
            body="Stay online near the pickup. Demo drivers are seeded around Midtown Manhattan."
          />
        ) : null}
        {active ? <ActiveTrip ride={active} pin={pin} setPin={setPin} reload={load} /> : null}
      </div>
      <MapView
        pickup={active ? point(active.pickup) : offers[0]?.pickup}
        destination={active ? point(active.destination) : offers[0]?.destination}
        path={active?.routePath}
      />
    </div>
  );
}

function point(place) {
  if (!place?.location && place?.lat != null) return place;
  if (!place?.location) return null;
  return {
    lat: place.location.coordinates[1],
    lng: place.location.coordinates[0],
    address: place.address,
  };
}

function ActiveTrip({ ride, pin, setPin, reload }) {
  const [error, setError] = useState('');
  const id = ride._id;
  async function run(action) {
    setError('');
    try {
      if (action === 'arrived') await api.post(`/rides/${id}/arrived`);
      if (action === 'start') await api.post(`/rides/${id}/start`, { pin });
      if (action === 'complete') await api.post(`/rides/${id}/complete`);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Card className="p-5">
      <Badge tone={statusTone(ride.status)}>{ride.status.replaceAll('_', ' ')}</Badge>
      <h2 className="mt-2 text-2xl font-extrabold">Active trip</h2>
      <p className="font-semibold">{ride.pickup.address}</p>
      <p className="text-sm text-slate-500">to {ride.destination.address}</p>
      {error ? (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {ride.status === 'accepted' ? (
          <Button onClick={() => run('arrived')}>Arrived at pickup</Button>
        ) : null}
        {ride.status === 'arrived' ? (
          <>
            <input
              className={`${inputClass} max-w-[140px]`}
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="Rider PIN"
            />
            <Button onClick={() => run('start')}>Start trip</Button>
          </>
        ) : null}
        {ride.status === 'in_progress' ? (
          <Button variant="tide" onClick={() => run('complete')}>
            Complete trip
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function DriverDocuments() {
  const [profile, setProfile] = useState(null);
  const [vehicle, setVehicle] = useState({
    make: '',
    model: '',
    year: 2022,
    color: '',
    plate: '',
    category: 'economy',
    seats: 4,
  });
  const [message, setMessage] = useState('');

  async function load() {
    const { data } = await api.get('/drivers/me');
    setProfile(data.data.profile);
    if (data.data.profile?.vehicle)
      setVehicle({ ...data.data.profile.vehicle, year: data.data.profile.vehicle.year });
  }
  useEffect(() => {
    load();
  }, []);

  async function saveVehicle(event) {
    event.preventDefault();
    await api.put('/drivers/vehicle', {
      ...vehicle,
      year: Number(vehicle.year),
      seats: Number(vehicle.seats),
    });
    setMessage('Vehicle saved.');
    await load();
  }

  async function upload(type, file) {
    const body = new FormData();
    body.append('file', file);
    await api.post(`/drivers/documents/${type}`, body);
    setMessage(`${type} uploaded.`);
    await load();
  }

  if (!profile) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-3xl font-extrabold">Vehicle</h1>
        {message ? (
          <div className="mt-3">
            <Alert tone="green">{message}</Alert>
          </div>
        ) : null}
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={saveVehicle}>
          {['make', 'model', 'color', 'plate'].map((key) => (
            <input
              key={key}
              className={inputClass}
              placeholder={key}
              value={vehicle[key] || ''}
              onChange={(event) => setVehicle({ ...vehicle, [key]: event.target.value })}
            />
          ))}
          <input
            className={inputClass}
            type="number"
            value={vehicle.year}
            onChange={(event) => setVehicle({ ...vehicle, year: event.target.value })}
          />
          <select
            className={inputClass}
            value={vehicle.category}
            onChange={(event) => setVehicle({ ...vehicle, category: event.target.value })}
          >
            {['economy', 'comfort', 'premium', 'suv'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <Button className="sm:col-span-2" type="submit">
            Save vehicle
          </Button>
        </form>
      </Card>
      <Card className="p-6">
        <h2 className="text-xl font-bold">Documents</h2>
        <div className="mt-4 space-y-4">
          {['license', 'registration', 'insurance', 'photo'].map((type) => (
            <label key={type} className="block rounded-2xl border border-line px-4 py-3 text-sm">
              <span className="font-semibold capitalize">{type}</span>
              <Badge tone={statusTone(profile.documents?.[type]?.status || 'missing')}>
                {profile.documents?.[type]?.status || 'missing'}
              </Badge>
              <input
                className="mt-2 block w-full text-sm"
                type="file"
                accept="image/*,.pdf"
                onChange={(event) => event.target.files?.[0] && upload(type, event.target.files[0])}
              />
            </label>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function DriverEarnings() {
  const [data, setData] = useState(null);
  useEffect(() => {
    api.get('/drivers/earnings').then((res) => setData(res.data.data));
  }, []);
  if (!data) return <Spinner />;
  const chart = [
    { name: 'Today', cents: data.todayCents },
    { name: 'Week', cents: data.weekCents },
    { name: 'Month', cents: data.monthCents },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Today" value={money(data.todayCents)} />
        <Stat label="This week" value={money(data.weekCents)} />
        <Stat label="This month" value={money(data.monthCents)} />
        <Stat label="Available" value={money(data.availableCents)} />
      </div>
      <Card className="h-72 p-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart}>
            <XAxis dataKey="name" />
            <YAxis tickFormatter={(value) => `$${Math.round(value / 100)}`} />
            <Tooltip formatter={(value) => money(value)} />
            <Bar dataKey="cents" fill="#0f766e" radius={8} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">Payouts</h2>
        {data.payouts?.length ? (
          data.payouts.map((payout) => (
            <p key={payout._id} className="mt-2 text-sm">
              {when(payout.createdAt)} · {money(payout.amountCents)} · {payout.status}
            </p>
          ))
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            Admin creates payouts from the ledger. Stripe Connect transfers are not sent until a
            connected account is configured.
          </p>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-extrabold">{value}</p>
    </Card>
  );
}

export function DriverHistory() {
  const [rides, setRides] = useState(null);
  useEffect(() => {
    api.get('/rides').then(({ data }) => setRides(data.data));
  }, []);
  if (!rides) return <Spinner />;
  if (!rides.length)
    return <Empty title="No trips yet" body="Accepted trips will be listed here." />;
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-extrabold">Trip history</h1>
      {rides.map((ride) => (
        <Link key={ride._id} to="/driver" className="block rounded-3xl bg-white p-4">
          <div className="flex justify-between gap-3">
            <div>
              <p className="font-semibold">{ride.pickup.address}</p>
              <p className="text-sm text-slate-500">{ride.destination.address}</p>
            </div>
            <div className="text-right">
              <Badge tone={statusTone(ride.status)}>{ride.status}</Badge>
              <p className="mt-2 text-sm">
                {money(ride.finalFare?.driverEarningsCents || ride.estimate?.driverEarningsCents)}
              </p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
