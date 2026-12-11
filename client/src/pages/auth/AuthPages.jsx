import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import api, { errorMessage } from '../../services/api';
import { useAuth } from '../../store/authStore';
import { Alert, Button, Card, Field, inputClass } from '../../components/ui';

const destinations = { rider: '/rider', driver: '/driver', admin: '/admin' };

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Enter a valid email'),
  phone: z.string().optional(),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .regex(/[A-Za-z]/, 'Include a letter')
    .regex(/\d/, 'Include a number'),
});

export function Login({ portal }) {
  const navigate = useNavigate();
  const { setSession, refreshMe } = useAuth();
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(loginSchema) });
  const title =
    portal === 'admin' ? 'Admin sign in' : portal === 'driver' ? 'Driver sign in' : 'Welcome back';

  async function onSubmit(values) {
    setError('');
    try {
      const { data } = await api.post('/auth/login', { ...values, portal });
      setSession(data.data);
      await refreshMe();
      navigate(destinations[portal]);
    } catch (err) {
      setError(errorMessage(err, 'Could not sign in'));
    }
  }

  return (
    <AuthFrame title={title} subtitle="Use the account that matches this portal.">
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <Alert>{error}</Alert> : null}
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className={inputClass} type="email" {...form.register('email')} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <input className={inputClass} type="password" {...form.register('password')} />
        </Field>
        <Button className="w-full" type="submit" disabled={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
      <div className="mt-4 flex justify-between text-sm">
        <Link className="font-semibold" to="/forgot-password">
          Forgot password
        </Link>
        {portal !== 'admin' ? (
          <Link
            className="font-semibold"
            to={portal === 'driver' ? '/driver/register' : '/register'}
          >
            Create account
          </Link>
        ) : null}
      </div>
    </AuthFrame>
  );
}

export function Register({ role }) {
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const form = useForm({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values) {
    setError('');
    try {
      const { data } = await api.post('/auth/register', { ...values, role });
      setDone(data.data);
    } catch (err) {
      setError(errorMessage(err, 'Could not create the account'));
    }
  }

  return (
    <AuthFrame
      title={role === 'driver' ? 'Apply to drive' : 'Create your rider account'}
      subtitle="We will ask you to verify email and phone before you rely on the account."
    >
      {done ? (
        <div className="space-y-3">
          <Alert tone="green">Account created for {done.user.email}.</Alert>
          {done.verification?.devEmailToken ? (
            <Alert tone="amber">
              Email delivery is not configured. Dev verification token:{' '}
              {done.verification.devEmailToken}
            </Alert>
          ) : (
            <p className="text-sm text-slate-600">Check your inbox for the verification link.</p>
          )}
          <Link to={role === 'driver' ? '/driver/login' : '/login'}>
            <Button>Continue to sign in</Button>
          </Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
          {error ? <Alert>{error}</Alert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" error={form.formState.errors.firstName?.message}>
              <input className={inputClass} {...form.register('firstName')} />
            </Field>
            <Field label="Last name" error={form.formState.errors.lastName?.message}>
              <input className={inputClass} {...form.register('lastName')} />
            </Field>
          </div>
          <Field label="Email" error={form.formState.errors.email?.message}>
            <input className={inputClass} type="email" {...form.register('email')} />
          </Field>
          <Field label="Phone" error={form.formState.errors.phone?.message}>
            <input
              className={inputClass}
              placeholder="+1 212 555 0101"
              {...form.register('phone')}
            />
          </Field>
          <Field label="Password" error={form.formState.errors.password?.message}>
            <input className={inputClass} type="password" {...form.register('password')} />
          </Field>
          <Button className="w-full" type="submit" disabled={form.formState.isSubmitting}>
            Create account
          </Button>
        </form>
      )}
    </AuthFrame>
  );
}

export function ForgotPassword() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const form = useForm({ resolver: zodResolver(z.object({ email: z.string().email() })) });
  async function onSubmit(values) {
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', values);
      setMessage(
        data.data.devResetToken
          ? `Dev reset token: ${data.data.devResetToken}`
          : 'If that email exists, a reset link is on the way.',
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <AuthFrame
      title="Reset your password"
      subtitle="We never reveal whether an email is registered."
    >
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <Alert>{error}</Alert> : null}
        {message ? <Alert tone="amber">{message}</Alert> : null}
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className={inputClass} type="email" {...form.register('email')} />
        </Field>
        <Button className="w-full" type="submit">
          Send reset link
        </Button>
      </form>
    </AuthFrame>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const form = useForm({
    resolver: zodResolver(
      z.object({
        password: z
          .string()
          .min(8)
          .regex(/[A-Za-z]/)
          .regex(/\d/),
      }),
    ),
    defaultValues: { password: '' },
  });
  async function onSubmit(values) {
    try {
      await api.post('/auth/reset-password', {
        token: params.get('token'),
        password: values.password,
      });
      navigate('/login');
    } catch (err) {
      setError(errorMessage(err, 'Reset link is invalid'));
    }
  }
  return (
    <AuthFrame title="Choose a new password" subtitle="This signs you out of other sessions.">
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <Alert>{error}</Alert> : null}
        <Field label="New password" error={form.formState.errors.password?.message}>
          <input className={inputClass} type="password" {...form.register('password')} />
        </Field>
        <Button className="w-full" type="submit">
          Update password
        </Button>
      </form>
    </AuthFrame>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState('Confirming your email…');
  useEffect(() => {
    api
      .post('/auth/verify-email', { token: params.get('token') })
      .then(() => setMessage('Email verified. You can sign in.'))
      .catch((err) => setMessage(errorMessage(err, 'This link is invalid or expired.')));
  }, [params]);
  return (
    <AuthFrame title="Email verification" subtitle={message}>
      <Link to="/login">
        <Button>Go to sign in</Button>
      </Link>
    </AuthFrame>
  );
}

function AuthFrame({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden bg-ink p-12 text-white lg:block">
        <p className="text-2xl font-extrabold">RideFlow</p>
        <p className="mt-8 max-w-md text-4xl font-extrabold leading-tight">
          Trips, drivers, and payouts in one operating system.
        </p>
      </div>
      <div className="flex items-center justify-center px-5 py-10">
        <Card className="w-full max-w-md p-6">
          <Link to="/" className="text-sm font-semibold text-slate-500">
            RideFlow
          </Link>
          <h1 className="mt-3 text-3xl font-extrabold">{title}</h1>
          <p className="mb-6 mt-2 text-sm text-slate-500">{subtitle}</p>
          {children}
        </Card>
      </div>
    </div>
  );
}
