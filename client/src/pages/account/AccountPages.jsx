import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import api, { errorMessage } from '../../services/api';
import { useAuth } from '../../store/authStore';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Spinner,
  inputClass,
  statusTone,
} from '../../components/ui';
import { money, when } from '../../utils/format';

export function ProfilePage() {
  const { user, refreshMe } = useAuth();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [code, setCode] = useState('');
  const form = useForm({
    defaultValues: { firstName: user?.firstName || '', lastName: user?.lastName || '' },
  });

  async function onSubmit(values) {
    setError('');
    try {
      await api.patch('/auth/me', values);
      await refreshMe();
      setMessage('Profile saved.');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function requestCode() {
    const { data } = await api.post('/auth/phone/request', { phone });
    setMessage(data.data.devCode ? `Dev SMS code: ${data.data.devCode}` : 'Code sent.');
  }

  async function verifyCode() {
    await api.post('/auth/phone/verify', { code });
    await refreshMe();
    setMessage('Phone verified.');
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-3xl font-extrabold">Profile</h1>
        <form className="mt-4 space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          {error ? <Alert>{error}</Alert> : null}
          {message ? <Alert tone="green">{message}</Alert> : null}
          <Field label="First name">
            <input className={inputClass} {...form.register('firstName')} />
          </Field>
          <Field label="Last name">
            <input className={inputClass} {...form.register('lastName')} />
          </Field>
          <p className="text-sm text-slate-500">
            {user?.email} · {user?.emailVerified ? 'Email verified' : 'Email not verified'}
          </p>
          <Button type="submit">Save profile</Button>
        </form>
      </Card>
      <Card className="p-6">
        <h2 className="text-xl font-bold">Phone verification</h2>
        <p className="mt-2 text-sm text-slate-500">
          {user?.phoneVerified
            ? 'Your phone is verified.'
            : 'Verify a mobile number for account recovery.'}
        </p>
        <div className="mt-4 space-y-3">
          <input
            className={inputClass}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+12125550199"
          />
          <Button variant="ghost" onClick={requestCode}>
            Send code
          </Button>
          <input
            className={inputClass}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="4-digit code"
          />
          <Button onClick={verifyCode}>Verify phone</Button>
        </div>
      </Card>
    </div>
  );
}

export function PaymentsPage() {
  const [methods, setMethods] = useState(null);
  const [payments, setPayments] = useState([]);
  const [last4, setLast4] = useState('4242');
  const [brand, setBrand] = useState('Visa');
  const [error, setError] = useState('');

  async function load() {
    const [methodRes, paymentRes] = await Promise.all([
      api.get('/payments/methods'),
      api.get('/payments'),
    ]);
    setMethods(methodRes.data.data);
    setPayments(paymentRes.data.data);
  }
  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, []);

  async function addMethod(event) {
    event.preventDefault();
    try {
      await api.post('/payments/methods', { brand, last4 });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!methods) return error ? <Alert>{error}</Alert> : <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-3xl font-extrabold">Payment methods</h1>
        <p className="mt-2 text-sm text-slate-500">
          Provider: {methods.provider}. Card numbers are never stored. In development, save a
          display brand and last four only.
        </p>
        <div className="mt-4 space-y-3">
          {methods.methods?.map((method) => (
            <div key={method._id} className="rounded-2xl border border-line px-4 py-3">
              <p className="font-semibold">
                {method.brand} ···· {method.last4}
              </p>
              <p className="text-xs text-slate-500">
                {method.provider}
                {method.isDefault ? ' · default' : ''}
              </p>
            </div>
          ))}
        </div>
        {methods.provider === 'dev' ? (
          <form className="mt-4 space-y-3" onSubmit={addMethod}>
            <input
              className={inputClass}
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
            />
            <input
              className={inputClass}
              value={last4}
              maxLength={4}
              onChange={(event) => setLast4(event.target.value)}
            />
            <Button type="submit">Save display method</Button>
          </form>
        ) : (
          <Alert tone="amber">
            Stripe is the payment provider. Add a card through Stripe SetupIntent when the
            publishable key is configured.
          </Alert>
        )}
        {error ? (
          <div className="mt-3">
            <Alert>{error}</Alert>
          </div>
        ) : null}
      </Card>
      <Card className="p-6">
        <h2 className="text-xl font-bold">Receipts</h2>
        <div className="mt-4 space-y-3">
          {payments.length ? (
            payments.map((payment) => (
              <div key={payment._id} className="rounded-2xl bg-mist px-4 py-3 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">{payment.receiptNumber}</span>
                  <Badge tone={statusTone(payment.status)}>{payment.status}</Badge>
                </div>
                <p className="mt-1">
                  {money(payment.amountCents)} · {payment.kind} · {when(payment.createdAt)}
                </p>
              </div>
            ))
          ) : (
            <Empty title="No receipts" body="Completed trips create a receipt here." />
          )}
        </div>
      </Card>
    </div>
  );
}

export function SupportPage() {
  const [tickets, setTickets] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [reply, setReply] = useState('');
  const [active, setActive] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    const { data } = await api.get('/support');
    setTickets(data.data);
  }
  useEffect(() => {
    load().catch((err) => setError(errorMessage(err)));
  }, []);

  async function createTicket(event) {
    event.preventDefault();
    await api.post('/support', { subject, body });
    setSubject('');
    setBody('');
    await load();
  }

  async function sendReply(event) {
    event.preventDefault();
    await api.post(`/support/${active}/messages`, { body: reply });
    setReply('');
    await load();
  }

  const current = tickets?.find((ticket) => ticket._id === active);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <h1 className="text-3xl font-extrabold">Support</h1>
        {error ? (
          <div className="mt-3">
            <Alert>{error}</Alert>
          </div>
        ) : null}
        <form className="mt-4 space-y-3" onSubmit={createTicket}>
          <input
            className={inputClass}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="Subject"
          />
          <textarea
            className={inputClass}
            rows={4}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="What happened?"
          />
          <Button type="submit">Open ticket</Button>
        </form>
        <div className="mt-5 space-y-2">
          {tickets ? (
            tickets.map((ticket) => (
              <button
                key={ticket._id}
                type="button"
                onClick={() => setActive(ticket._id)}
                className="block w-full rounded-2xl border border-line px-4 py-3 text-left"
              >
                <span className="font-semibold">{ticket.subject}</span>
                <Badge tone={statusTone(ticket.status)}>{ticket.status}</Badge>
              </button>
            ))
          ) : (
            <Spinner />
          )}
        </div>
      </Card>
      <Card className="p-6">
        {current ? (
          <>
            <h2 className="text-xl font-bold">{current.subject}</h2>
            <div className="mt-4 space-y-2">
              {current.messages.map((message) => (
                <p key={message._id} className="rounded-2xl bg-mist px-3 py-2 text-sm">
                  <span className="font-semibold">{message.senderRole}: </span>
                  {message.body}
                </p>
              ))}
            </div>
            <form className="mt-4 space-y-2" onSubmit={sendReply}>
              <textarea
                className={inputClass}
                rows={3}
                value={reply}
                onChange={(event) => setReply(event.target.value)}
              />
              <Button type="submit">Send</Button>
            </form>
          </>
        ) : (
          <Empty
            title="Select a ticket"
            body="Replies stay on the ticket so support can see the full thread."
          />
        )}
      </Card>
    </div>
  );
}
