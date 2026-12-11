import { env } from '../config/env.js';

export async function sendEmail({ to, subject, text }) {
  if (!env.resendApiKey) return { delivered: false, provider: 'unconfigured' };
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.emailFrom, to, subject, text }),
  });
  return { delivered: response.ok, provider: 'resend' };
}

export async function sendSms({ to, body }) {
  if (!env.twilioAccountSid || !env.twilioAuthToken || !env.twilioFrom) {
    return { delivered: false, provider: 'unconfigured' };
  }
  const auth = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
  const form = new URLSearchParams({ To: to, From: env.twilioFrom, Body: body });
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
    { method: 'POST', headers: { Authorization: `Basic ${auth}` }, body: form },
  );
  return { delivered: response.ok, provider: 'twilio' };
}
