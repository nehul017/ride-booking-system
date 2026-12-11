import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../../services/api';
import { connectSocket, getSocket } from '../../services/socket';
import { useAuth } from '../../store/authStore';
import MapView from '../../components/MapView';
import LocationField from '../../components/LocationField';
import { Alert, Badge, Button, Card, Empty, Spinner, statusTone } from '../../components/ui';
import { miles, minutes, money, when } from '../../utils/format';

export function RiderHome() {
  const { user } = useAuth();
  const [active, setActive] = useState(undefined);
  const [favorites, setFavorites] = useState([]);
  useEffect(() => {
    api
      .get('/rides/active')
      .then(({ data }) => setActive(data.data))
      .catch(() => setActive(null));
    api
      .get('/riders/me')
      .then(({ data }) => setFavorites(data.data?.favoriteLocations || []))
      .catch(() => {});
  }, []);
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <Card className="p-6">
        <p className="text-sm font-semibold text-tide">Good to see you</p>
        <h1 className="mt-2 text-4xl font-extrabold">Where to, {user?.firstName}?</h1>
        <p className="mt-3 max-w-lg text-slate-600">
          Choose a pickup and destination. Economy, Comfort, Premium, and SUV prices come back from
          the fare service.
        </p>
        <Link to="/rider/book" className="mt-6 inline-block">
          <Button className="px-6">Book a ride</Button>
        </Link>
        {active ? (
          <Link
            to={`/rider/ride/${active._id || active.id}`}
            className="mt-6 block rounded-2xl bg-mist p-4"
          >
            <Badge tone={statusTone(active.status)}>{active.status}</Badge>
            <p className="mt-2 font-semibold">{active.pickup?.address}</p>
            <p className="text-sm text-slate-500">to {active.destination?.address}</p>
          </Link>
        ) : null}
        {!user?.emailVerified || !user?.phoneVerified ? (
          <div className="mt-6">
            <Alert tone="amber">
              Verify your email and phone from the profile page before you rely on trip updates.
            </Alert>
          </div>
        ) : null}
      </Card>
      <Card className="p-6">
        <h2 className="text-lg font-bold">Saved places</h2>
        <div className="mt-4 space-y-3">
          {favorites.length ? (
            favorites.map((place) => (
              <div key={place._id} className="rounded-2xl border border-line px-4 py-3">
                <p className="font-semibold">{place.label}</p>
                <p className="text-sm text-slate-500">{place.address}</p>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-500">
              Save home or work from a completed search on the booking screen.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}

export function BookRide() {
  const navigate = useNavigate();
  const [pickup, setPickup] = useState(null);
  const [destination, setDestination] = useState(null);
  const [quote, setQuote] = useState(null);
  const [category, setCategory] = useState('economy');
  const [coupon, setCoupon] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function estimate(event) {
    event?.preventDefault();
    if (!pickup || !destination)
      return setError('Choose both a pickup and a destination from the suggestions.');
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/fares/estimate', {
        pickup,
        destination,
        couponCode: coupon,
      });
      setQuote(data.data);
      if (!data.data.categories.some((item) => item.category === category))
        setCategory(data.data.categories[0]?.category);
    } catch (err) {
      setError(errorMessage(err, 'Could not estimate this route'));
    } finally {
      setLoading(false);
    }
  }

  async function book() {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post('/rides', {
        pickup,
        destination,
        category,
        couponCode: coupon,
      });
      navigate(`/rider/ride/${data.data._id || data.data.id}`);
    } catch (err) {
      setError(errorMessage(err, 'Could not book this ride'));
    } finally {
      setSaving(false);
    }
  }

  async function saveFavorite(place, label) {
    if (!place?.lat) return;
    await api.post('/riders/favorites', {
      label,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
    });
  }

  const selected = quote?.categories?.find((item) => item.category === category);

  return (
    <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
      <Card className="p-5">
        <h1 className="text-2xl font-extrabold">Book a ride</h1>
        <form className="mt-4 space-y-4" onSubmit={estimate}>
          <LocationField
            label="Pickup"
            value={pickup}
            onChange={setPickup}
            placeholder="Times Square"
          />
          <LocationField
            label="Destination"
            value={destination}
            onChange={setDestination}
            placeholder="Central Park"
          />
          <label className="block text-sm font-semibold">
            Promo code
            <input
              className="mt-1.5 w-full rounded-2xl border border-line px-3 py-3 text-sm"
              value={coupon}
              onChange={(event) => setCoupon(event.target.value)}
              placeholder="WELCOME10"
            />
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition((pos) =>
                  setPickup({
                    address: 'Current location',
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                  }),
                )
              }
            >
              Use my location
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Calculating' : 'See prices'}
            </Button>
          </div>
          {pickup?.lat ? (
            <button
              type="button"
              className="text-xs font-semibold text-tide"
              onClick={() => saveFavorite(pickup, 'Saved pickup')}
            >
              Save pickup
            </button>
          ) : null}
        </form>
        {error ? (
          <div className="mt-4">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        {quote ? (
          <div className="mt-5 space-y-3">
            <p className="text-sm text-slate-500">
              {miles(quote.route.distanceMeters)} · {minutes(quote.route.durationSeconds)} ·{' '}
              {quote.route.provider === 'google' ? 'Google route' : 'Estimated route'}
            </p>
            {quote.surge?.multiplier > 1 ? (
              <Badge tone="amber">Surge {quote.surge.multiplier}x</Badge>
            ) : null}
            {quote.categories.map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() => setCategory(item.category)}
                className={`block w-full rounded-2xl border px-4 py-3 text-left ${category === item.category ? 'border-ink bg-ink text-white' : 'border-line'}`}
              >
                <span className="flex items-center justify-between">
                  <span>
                    <span className="block font-bold">{item.displayName}</span>
                    <span
                      className={`block text-xs ${category === item.category ? 'text-white/70' : 'text-slate-500'}`}
                    >
                      {item.description} · {item.seats} seats
                    </span>
                  </span>
                  <span className="text-lg font-extrabold">{money(item.totalCents)}</span>
                </span>
              </button>
            ))}
            {selected ? (
              <div className="rounded-2xl bg-mist p-4 text-sm">
                <Row label="Base" value={money(selected.baseCents)} />
                <Row label="Distance" value={money(selected.distanceChargeCents)} />
                <Row label="Time" value={money(selected.timeChargeCents)} />
                <Row label="Booking fee" value={money(selected.bookingFeeCents)} />
                <Row label="Tax" value={money(selected.taxCents)} />
                {selected.discountCents ? (
                  <Row label="Promo" value={`-${money(selected.discountCents)}`} />
                ) : null}
              </div>
            ) : null}
            <Button className="w-full" onClick={book} disabled={saving || !selected}>
              {saving ? 'Requesting' : 'Confirm ride'}
            </Button>
          </div>
        ) : null}
      </Card>
      <div className="min-h-[420px]">
        <MapView
          pickup={quote?.pickup || pickup}
          destination={quote?.destination || destination}
          path={quote?.route?.path}
        />
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between py-1">
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

export function RideTracker() {
  const { id } = useParams();
  const [ride, setRide] = useState(null);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('Plans changed');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [chat, setChat] = useState('');
  const [paymentNote, setPaymentNote] = useState('');

  async function load() {
    const { data } = await api.get(`/rides/${id}`);
    setRide(data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
    const socket = connectSocket();
    socket?.emit('ride:subscribe', id);
    const refresh = () => load().catch(() => {});
    [
      'ride:searching',
      'ride:driver-assigned',
      'ride:driver-arrived',
      'ride:started',
      'ride:location-updated',
      'ride:completed',
      'ride:cancelled',
      'ride:expired',
      'ride:message',
      'ride:payment-paid',
    ].forEach((event) => socket?.on(event, refresh));
    return () => {
      [
        'ride:searching',
        'ride:driver-assigned',
        'ride:driver-arrived',
        'ride:started',
        'ride:location-updated',
        'ride:completed',
        'ride:cancelled',
        'ride:expired',
        'ride:message',
        'ride:payment-paid',
      ].forEach((event) => socket?.off(event, refresh));
    };
  }, [id]);

  if (error) return <Alert>{error}</Alert>;
  if (!ride) return <Spinner label="Loading ride" />;

  const driver = ride.driverCard;
  const active = ['searching', 'accepted', 'arrived', 'in_progress'].includes(ride.status);

  async function cancel() {
    try {
      await api.post(`/rides/${id}/cancel`, { reason });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function pay() {
    const payments = await api.get('/payments');
    const payment = (payments.data.data || []).find(
      (item) => String(item.ride) === String(ride._id || ride.id) && item.status !== 'paid',
    );
    if (!payment) return setPaymentNote('No open balance.');
    if (payment.provider === 'dev') {
      await api.post(`/payments/${payment._id}/confirm-dev`);
      setPaymentNote(`Paid. Receipt ${payment.receiptNumber}`);
      await load();
      return;
    }
    setPaymentNote(
      'Stripe is configured. Complete the PaymentIntent with the publishable key on this screen when Stripe.js is enabled.',
    );
  }

  async function sendMessage(event) {
    event.preventDefault();
    await api.post(`/rides/${id}/messages`, { body: chat });
    setChat('');
    await load();
  }

  async function review(event) {
    event.preventDefault();
    await api.post('/reviews', { rideId: id, rating: Number(rating), comment });
    setPaymentNote('Thanks for the rating.');
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <MapView
        pickup={{
          address: ride.pickup.address,
          lat: ride.pickup.location.coordinates[1],
          lng: ride.pickup.location.coordinates[0],
        }}
        destination={{
          address: ride.destination.address,
          lat: ride.destination.location.coordinates[1],
          lng: ride.destination.location.coordinates[0],
        }}
        driver={driver?.location}
        path={ride.routePath}
      />
      <Card className="p-5">
        <Badge tone={statusTone(ride.status)}>{ride.status.replaceAll('_', ' ')}</Badge>
        <h1 className="mt-3 text-2xl font-extrabold">
          {ride.status === 'searching' ? 'Finding a driver' : ride.destination.address}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{ride.pickup.address}</p>
        {ride.status === 'searching' ? (
          <div className="mt-4">
            <Spinner label="Matching nearby drivers" />
          </div>
        ) : null}
        {ride.status === 'expired' ? (
          <div className="mt-4">
            <Alert tone="amber">
              No drivers accepted. Try another category or a pickup closer to Midtown in the demo.
            </Alert>
          </div>
        ) : null}
        {driver ? (
          <div className="mt-4 rounded-2xl bg-mist p-4">
            <p className="text-lg font-bold">
              {driver.firstName} {driver.lastInitial}
            </p>
            <p className="text-sm text-slate-500">
              {driver.ratingAvg?.toFixed?.(1) || driver.ratingAvg} · {driver.ratingCount} ratings
            </p>
            {driver.vehicle ? (
              <p className="mt-2 text-sm">
                {driver.vehicle.color} {driver.vehicle.make} {driver.vehicle.model} ·{' '}
                {driver.vehicle.plate}
              </p>
            ) : null}
            {ride.startPin ? (
              <p className="mt-3 text-sm">
                Trip PIN{' '}
                <span className="text-2xl font-extrabold tracking-widest">{ride.startPin}</span>
              </p>
            ) : null}
            <div className="mt-3 flex gap-2">
              <Button
                variant="ghost"
                onClick={async () =>
                  setPaymentNote((await api.post(`/rides/${id}/call-request`)).data.data.message)
                }
              >
                Contact
              </Button>
            </div>
          </div>
        ) : null}
        <p className="mt-4 text-sm">
          Estimate {money(ride.estimate?.totalCents)}{' '}
          {ride.finalFare ? `· Final ${money(ride.finalFare.totalCents)}` : ''}
        </p>
        {paymentNote ? (
          <div className="mt-3">
            <Alert tone="green">{paymentNote}</Alert>
          </div>
        ) : null}
        {ride.status === 'completed' &&
        ride.paymentStatus !== 'paid' &&
        ride.paymentStatus !== 'waived' ? (
          <Button className="mt-4 w-full" onClick={pay}>
            Pay {money(ride.finalFare?.totalCents)}
          </Button>
        ) : null}
        {ride.paymentStatus === 'paid' ? (
          <p className="mt-3 text-sm font-semibold text-tide">Payment received</p>
        ) : null}
        {active && ride.status !== 'in_progress' ? (
          <div className="mt-4 space-y-2">
            <input
              className="w-full rounded-2xl border border-line px-3 py-3 text-sm"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Button variant="danger" className="w-full" onClick={cancel}>
              Cancel ride
            </Button>
          </div>
        ) : null}
        {driver && ['accepted', 'arrived', 'in_progress'].includes(ride.status) ? (
          <form className="mt-4 space-y-2" onSubmit={sendMessage}>
            <div className="max-h-36 space-y-2 overflow-auto">
              {(ride.messages || []).map((message) => (
                <p key={message._id} className="rounded-2xl bg-mist px-3 py-2 text-sm">
                  <span className="font-semibold">{message.senderRole}: </span>
                  {message.body}
                </p>
              ))}
            </div>
            <input
              className="w-full rounded-2xl border border-line px-3 py-3 text-sm"
              value={chat}
              onChange={(event) => setChat(event.target.value)}
              placeholder="Message your driver"
            />
          </form>
        ) : null}
        {ride.status === 'completed' ? (
          <form className="mt-4 space-y-2" onSubmit={review}>
            <select
              className="w-full rounded-2xl border border-line px-3 py-3"
              value={rating}
              onChange={(event) => setRating(event.target.value)}
            >
              {[5, 4, 3, 2, 1].map((score) => (
                <option key={score} value={score}>
                  {score} stars
                </option>
              ))}
            </select>
            <input
              className="w-full rounded-2xl border border-line px-3 py-3 text-sm"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="How was the trip?"
            />
            <Button type="submit" variant="tide" className="w-full">
              Submit rating
            </Button>
          </form>
        ) : null}
        <p className="mt-4 text-xs text-slate-400">
          Phone numbers stay hidden. Contact stays in the trip chat.
        </p>
        {getSocket() ? null : null}
      </Card>
    </div>
  );
}

export function RideHistory() {
  const [rides, setRides] = useState(null);
  useEffect(() => {
    api.get('/rides').then(({ data }) => setRides(data.data));
  }, []);
  if (!rides) return <Spinner />;
  if (!rides.length)
    return (
      <Empty title="No trips yet" body="Your completed and cancelled rides will show up here." />
    );
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-extrabold">Trips</h1>
      {rides.map((ride) => (
        <Link
          key={ride._id}
          to={`/rider/history/${ride._id}`}
          className="block rounded-3xl border border-line bg-white p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">{ride.pickup.address}</p>
              <p className="text-sm text-slate-500">to {ride.destination.address}</p>
            </div>
            <div className="text-right">
              <Badge tone={statusTone(ride.status)}>{ride.status}</Badge>
              <p className="mt-2 text-sm font-semibold">
                {money(ride.finalFare?.totalCents || ride.estimate?.totalCents)}
              </p>
              <p className="text-xs text-slate-400">{when(ride.createdAt)}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function RideDetail() {
  const { id } = useParams();
  const [ride, setRide] = useState(null);
  const [receipt, setReceipt] = useState(null);
  useEffect(() => {
    api.get(`/rides/${id}`).then(({ data }) => setRide(data.data));
    api
      .get('/payments')
      .then(({ data }) => setReceipt((data.data || []).find((item) => String(item.ride) === id)));
  }, [id]);
  if (!ride) return <Spinner />;
  const fare = ride.finalFare || ride.estimate;
  return (
    <Card className="p-6">
      <Badge tone={statusTone(ride.status)}>{ride.status}</Badge>
      <h1 className="mt-3 text-3xl font-extrabold">{ride.destination.address}</h1>
      <p className="text-slate-500">From {ride.pickup.address}</p>
      <div className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
        <Row label="Category" value={ride.category} />
        <Row label="Distance" value={miles(ride.actualDistanceMeters || ride.distanceMeters)} />
        <Row label="Duration" value={minutes(ride.actualDurationSeconds || ride.durationSeconds)} />
        <Row label="Total" value={money(fare?.totalCents)} />
        <Row label="Tax" value={money(fare?.taxCents)} />
        <Row label="Payment" value={ride.paymentStatus} />
      </div>
      {receipt ? (
        <div className="mt-6 rounded-2xl bg-mist p-4 text-sm">
          <p className="font-bold">Receipt {receipt.receiptNumber}</p>
          <p>
            {money(receipt.amountCents)} · {receipt.status}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
