import { useEffect, useState } from 'react';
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
import { money, when } from '../../utils/format';

async function openProtectedFile(path, filename) {
  const response = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  if (filename) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  } else {
    window.open(url, '_blank');
  }
}

function useLoader(path) {
  const [state, setState] = useState({ data: null, error: '' });
  const reload = () =>
    api
      .get(path)
      .then(({ data }) => setState({ data: data.data, error: '' }))
      .catch((err) => setState({ data: null, error: errorMessage(err) }));
  useEffect(() => {
    reload();
  }, [path]);
  return { ...state, reload };
}

export function AdminOverview() {
  const overview = useLoader('/admin/overview');
  const analytics = useLoader('/admin/analytics');
  if (overview.error) return <Alert>{overview.error}</Alert>;
  if (!overview.data) return <Spinner />;
  const stats = [
    ['Riders', overview.data.riders],
    ['Drivers', overview.data.drivers],
    ['Online drivers', overview.data.activeDrivers],
    ['Pending approvals', overview.data.pendingDrivers],
    ['Rides', overview.data.rides],
    ['Ongoing', overview.data.ongoing],
    ['Completed', overview.data.completed],
    ['Cancelled', overview.data.cancelled],
    ['Revenue', money(overview.data.revenueCents)],
    ['Commission', money(overview.data.commissionCents)],
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-extrabold">Operations</h1>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-2 text-2xl font-extrabold">{value}</p>
          </Card>
        ))}
      </div>
      <Card className="h-80 p-4">
        <p className="mb-2 text-sm font-semibold">Rides, last 14 days</p>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={analytics.data || []}>
            <XAxis dataKey="_id" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="rides" fill="#101828" radius={6} />
            <Bar dataKey="completed" fill="#0f766e" radius={6} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

export function PeoplePage({ role }) {
  const { data, error, reload } = useLoader(`/admin/users/${role}`);
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <div>
      <h1 className="mb-4 text-3xl font-extrabold capitalize">{role}s</h1>
      <div className="space-y-2">
        {data.map((user) => (
          <Card key={user._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {user.firstName} {user.lastName}
              </p>
              <p className="text-sm text-slate-500">{user.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={statusTone(user.status)}>{user.status}</Badge>
              <Button
                variant="ghost"
                onClick={async () => {
                  await api.patch(`/admin/users/${user._id}/status`, {
                    status: user.status === 'active' ? 'suspended' : 'active',
                  });
                  reload();
                }}
              >
                {user.status === 'active' ? 'Suspend' : 'Restore'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DriversAdmin() {
  const { data, error, reload } = useLoader('/admin/drivers');
  const [reason, setReason] = useState('Documents need another look');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  async function decide(id, decision) {
    await api.post(`/admin/drivers/${id}/verification`, { decision, reason });
    reload();
  }
  return (
    <div className="space-y-3">
      <h1 className="text-3xl font-extrabold">Driver verification</h1>
      <input
        className={inputClass}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {data.map((driver) => (
        <Card key={driver._id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-bold">
                {driver.user?.firstName} {driver.user?.lastName}
              </p>
              <p className="text-sm text-slate-500">
                {driver.user?.email} ·{' '}
                {driver.vehicle
                  ? `${driver.vehicle.category} ${driver.vehicle.plate}`
                  : 'No vehicle'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {['license', 'registration', 'insurance', 'photo'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    className="text-xs font-semibold underline"
                    onClick={() =>
                      openProtectedFile(`/admin/drivers/${driver.user?._id}/documents/${type}`)
                    }
                  >
                    {type}: {driver.documents?.[type]?.status}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone={statusTone(driver.verificationStatus)}>
                {driver.verificationStatus}
              </Badge>
              <Button onClick={() => decide(driver.user._id, 'approved')}>Approve</Button>
              <Button variant="danger" onClick={() => decide(driver.user._id, 'rejected')}>
                Reject
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function VehiclesAdmin() {
  const { data, error, reload } = useLoader('/admin/vehicles');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <div className="space-y-2">
      <h1 className="mb-4 text-3xl font-extrabold">Vehicles</h1>
      {data.map((vehicle) => (
        <Card key={vehicle._id} className="flex items-center justify-between p-4">
          <div>
            <p className="font-semibold">
              {vehicle.year} {vehicle.make} {vehicle.model}
            </p>
            <p className="text-sm text-slate-500">
              {vehicle.plate} · {vehicle.category} · {vehicle.driver?.firstName}
            </p>
          </div>
          <Button
            variant="ghost"
            onClick={async () => {
              await api.patch(`/admin/vehicles/${vehicle._id}`, {
                status: vehicle.status === 'active' ? 'suspended' : 'active',
              });
              reload();
            }}
          >
            {vehicle.status}
          </Button>
        </Card>
      ))}
    </div>
  );
}

export function RidesAdmin() {
  const { data, error } = useLoader('/admin/rides');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  if (!data.length)
    return <Empty title="No rides" body="Bookings from the rider portal appear here." />;
  return (
    <div className="space-y-2">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">Rides</h1>
        <button
          type="button"
          className="text-sm font-semibold underline"
          onClick={() => openProtectedFile('/admin/reports/rides.csv', 'rides.csv')}
        >
          Export CSV
        </button>
      </div>
      {data.map((ride) => (
        <Card key={ride._id} className="p-4">
          <div className="flex justify-between gap-3">
            <div>
              <p className="font-semibold">{ride.pickup.address}</p>
              <p className="text-sm text-slate-500">to {ride.destination.address}</p>
              <p className="text-xs text-slate-400">
                {ride.rider?.firstName} · {ride.driver?.firstName || 'Unassigned'} ·{' '}
                {when(ride.createdAt)}
              </p>
            </div>
            <div className="text-right">
              <Badge tone={statusTone(ride.status)}>{ride.status}</Badge>
              <p className="mt-2 text-sm">
                {money(ride.finalFare?.totalCents || ride.estimate?.totalCents)}
              </p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function LiveAdmin() {
  const [data, setData] = useState(null);
  async function load() {
    const res = await api.get('/admin/live');
    setData(res.data.data);
  }
  useEffect(() => {
    load();
    const socket = connectSocket();
    socket?.on('admin:live-ride-update', load);
    socket?.on('admin:driver-location-update', load);
    const timer = setInterval(load, 10000);
    return () => {
      clearInterval(timer);
      socket?.off('admin:live-ride-update', load);
      socket?.off('admin:driver-location-update', load);
    };
  }, []);
  if (!data) return <Spinner />;
  const focus = data.drivers[0];
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <MapView pickup={focus ? { lat: focus.lat, lng: focus.lng } : null} driver={focus} />
      <div className="space-y-3">
        <Card className="p-4">
          <h2 className="font-bold">Online drivers</h2>
          {data.drivers.length ? (
            data.drivers.map((driver) => (
              <p key={driver.driverId} className="mt-2 text-sm">
                {driver.name} · {driver.lat.toFixed(3)}, {driver.lng.toFixed(3)}
              </p>
            ))
          ) : (
            <p className="mt-2 text-sm text-slate-500">No drivers are online.</p>
          )}
        </Card>
        <Card className="p-4">
          <h2 className="font-bold">Live rides</h2>
          {data.rides.length ? (
            data.rides.map((ride) => (
              <p key={ride._id} className="mt-2 text-sm">
                {ride.status} · {ride.pickup.address}
              </p>
            ))
          ) : (
            <p className="mt-2 text-sm text-slate-500">No rides in progress.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

export function FaresAdmin() {
  const { data, error, reload } = useLoader('/fares');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {data.map((fare) => (
        <FareEditor key={fare._id} fare={fare} onSaved={reload} />
      ))}
    </div>
  );
}

function FareEditor({ fare, onSaved }) {
  const [form, setForm] = useState(fare);
  const fields = [
    'baseFareCents',
    'perMileCents',
    'perMinuteCents',
    'bookingFeeCents',
    'minimumFareCents',
    'cancellationFeeCents',
  ];
  return (
    <Card className="p-5">
      <h2 className="text-xl font-bold">{fare.displayName}</h2>
      <p className="text-sm text-slate-500">Amounts are cents. These are demonstration rates.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {fields.map((field) => (
          <label key={field} className="text-xs font-semibold">
            {field}
            <input
              className={`${inputClass} mt-1`}
              type="number"
              value={form[field]}
              onChange={(event) => setForm({ ...form, [field]: Number(event.target.value) })}
            />
          </label>
        ))}
      </div>
      <Button
        className="mt-3"
        onClick={async () => {
          await api.patch(`/admin/fares/${fare.category}`, form);
          onSaved();
        }}
      >
        Save {fare.category}
      </Button>
    </Card>
  );
}

export function CouponsAdmin() {
  const { data, error, reload } = useLoader('/admin/coupons');
  const [form, setForm] = useState({ code: '', type: 'percent', percentOff: 10, usageLimit: 100 });
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <h1 className="text-2xl font-extrabold">New coupon</h1>
        <form
          className="mt-3 space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            await api.post('/admin/coupons', {
              ...form,
              percentOff: Number(form.percentOff),
              usageLimit: Number(form.usageLimit),
            });
            reload();
          }}
        >
          <input
            className={inputClass}
            placeholder="Code"
            value={form.code}
            onChange={(event) => setForm({ ...form, code: event.target.value })}
          />
          <input
            className={inputClass}
            type="number"
            value={form.percentOff}
            onChange={(event) => setForm({ ...form, percentOff: event.target.value })}
          />
          <Button type="submit">Create percent coupon</Button>
        </form>
      </Card>
      <div className="space-y-2">
        {data.map((coupon) => (
          <Card key={coupon._id} className="p-4">
            <p className="font-bold">{coupon.code}</p>
            <p className="text-sm text-slate-500">
              {coupon.type} · used {coupon.usedCount}/{coupon.usageLimit}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PaymentsAdmin() {
  const { data, error, reload } = useLoader('/admin/payments');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  return (
    <div className="space-y-2">
      <h1 className="mb-4 text-3xl font-extrabold">Payments</h1>
      {data.map((payment) => (
        <Card key={payment._id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{payment.receiptNumber}</p>
            <p className="text-sm text-slate-500">
              {money(payment.amountCents)} · {payment.provider} · {payment.kind}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={statusTone(payment.status)}>{payment.status}</Badge>
            {payment.status === 'paid' ? (
              <Button
                variant="danger"
                onClick={async () => {
                  await api.post(`/admin/payments/${payment._id}/refund`, { note: 'Admin refund' });
                  reload();
                }}
              >
                Refund
              </Button>
            ) : null}
          </div>
        </Card>
      ))}
      {!data.length ? (
        <Empty title="No payments" body="Completed trips create payment records." />
      ) : null}
    </div>
  );
}

export function PayoutsAdmin() {
  const drivers = useLoader('/admin/drivers?verificationStatus=approved');
  const payouts = useLoader('/admin/payouts');
  const [driverId, setDriverId] = useState('');
  const [amount, setAmount] = useState(2000);
  if (!drivers.data || !payouts.data) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <h1 className="text-2xl font-extrabold">Create payout</h1>
        <p className="mt-2 text-sm text-slate-500">
          This records the ledger payout. A Stripe Connect transfer runs only after driver connected
          accounts are configured.
        </p>
        <select
          className={`${inputClass} mt-3`}
          value={driverId}
          onChange={(event) => setDriverId(event.target.value)}
        >
          <option value="">Select driver</option>
          {drivers.data.map((driver) => (
            <option key={driver.user?._id} value={driver.user?._id}>
              {driver.user?.firstName} {driver.user?.email}
            </option>
          ))}
        </select>
        <input
          className={`${inputClass} mt-3`}
          type="number"
          value={amount}
          onChange={(event) => setAmount(Number(event.target.value))}
        />
        <Button
          className="mt-3"
          onClick={async () => {
            await api.post('/admin/payouts', {
              driverId,
              amountCents: amount,
              note: 'Manual payout',
            });
            payouts.reload();
          }}
        >
          Queue payout
        </Button>
      </Card>
      <div className="space-y-2">
        {payouts.data.map((payout) => (
          <Card key={payout._id} className="flex items-center justify-between p-4">
            <div>
              <p className="font-semibold">
                {payout.driver?.firstName} · {money(payout.amountCents)}
              </p>
              <p className="text-sm text-slate-500">{payout.status}</p>
            </div>
            {payout.status === 'pending' ? (
              <Button
                onClick={async () => {
                  await api.patch(`/admin/payouts/${payout._id}`, { status: 'paid' });
                  payouts.reload();
                }}
              >
                Mark paid
              </Button>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ReviewsAdmin() {
  const { data, error } = useLoader('/admin/reviews');
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  if (!data.length)
    return <Empty title="No reviews" body="Ratings appear after completed trips." />;
  return (
    <div className="space-y-2">
      {data.map((review) => (
        <Card key={review._id} className="p-4">
          <p className="font-bold">{review.rating} / 5</p>
          <p className="text-sm">{review.comment}</p>
          <p className="text-xs text-slate-400">
            {review.reviewer?.firstName} on {review.reviewee?.firstName}
          </p>
        </Card>
      ))}
    </div>
  );
}

export function ReportsAdmin() {
  const { data, error } = useLoader('/admin/audit-logs');
  if (error) return <Alert>{error}</Alert>;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h1 className="text-2xl font-extrabold">Reports</h1>
        <button
          type="button"
          className="mt-3 font-semibold underline"
          onClick={() => openProtectedFile('/admin/reports/rides.csv', 'rides.csv')}
        >
          Download ride CSV
        </button>
      </Card>
      <Card className="p-5">
        <h2 className="font-bold">Audit log</h2>
        {!data ? (
          <Spinner />
        ) : (
          data.map((item) => (
            <p key={item._id} className="mt-2 text-sm">
              {when(item.createdAt)} · {item.action} · {item.actor?.email || 'system'}
            </p>
          ))
        )}
      </Card>
    </div>
  );
}

export function SettingsAdmin() {
  const { data, error, reload } = useLoader('/admin/settings');
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (data) setForm(data);
  }, [data]);
  if (error) return <Alert>{error}</Alert>;
  if (!form) return <Spinner />;
  const fields = [
    'taxRate',
    'commissionRate',
    'surgeMultiplier',
    'matchRadiusMeters',
    'offerTimeoutSeconds',
    'maxDispatchAttempts',
    'offerBatchSize',
  ];
  return (
    <Card className="max-w-xl p-5">
      <h1 className="text-2xl font-extrabold">Platform settings</h1>
      <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={form.surgeEnabled}
          onChange={(event) => setForm({ ...form, surgeEnabled: event.target.checked })}
        />{' '}
        Surge pricing
      </label>
      <div className="mt-3 grid gap-3">
        {fields.map((field) => (
          <label key={field} className="text-sm font-semibold">
            {field}
            <input
              className={`${inputClass} mt-1`}
              type="number"
              step="0.01"
              value={form[field]}
              onChange={(event) => setForm({ ...form, [field]: Number(event.target.value) })}
            />
          </label>
        ))}
      </div>
      <Button
        className="mt-4"
        onClick={async () => {
          await api.patch('/admin/settings', form);
          reload();
        }}
      >
        Save settings
      </Button>
    </Card>
  );
}

export function SupportAdmin() {
  const { data, error, reload } = useLoader('/support');
  const [reply, setReply] = useState('');
  const [active, setActive] = useState(null);
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  const ticket = data.find((item) => item._id === active) || data[0];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        {data.map((item) => (
          <button
            key={item._id}
            className="block w-full rounded-2xl bg-white p-4 text-left"
            onClick={() => setActive(item._id)}
          >
            <span className="font-semibold">{item.subject}</span>{' '}
            <Badge tone={statusTone(item.status)}>{item.status}</Badge>
          </button>
        ))}
      </div>
      {ticket ? (
        <Card className="p-5">
          <h2 className="font-bold">{ticket.subject}</h2>
          {ticket.messages.map((message) => (
            <p key={message._id} className="mt-2 text-sm">
              <span className="font-semibold">{message.senderRole}: </span>
              {message.body}
            </p>
          ))}
          <textarea
            className={`${inputClass} mt-3`}
            rows={3}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <Button
              onClick={async () => {
                await api.post(`/support/${ticket._id}/messages`, {
                  body: reply,
                  status: 'pending',
                });
                setReply('');
                reload();
              }}
            >
              Reply
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await api.post(`/support/${ticket._id}/messages`, {
                  body: reply || 'Resolved',
                  status: 'resolved',
                });
                setReply('');
                reload();
              }}
            >
              Resolve
            </Button>
          </div>
        </Card>
      ) : (
        <Empty title="No tickets" body="Rider and driver requests show up here." />
      )}
    </div>
  );
}
