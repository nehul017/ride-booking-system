export function money(cents, currency = 'usd') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format((cents || 0) / 100);
}

export function miles(meters) {
  return `${(meters / 1609.344).toFixed(1)} mi`;
}

export function minutes(seconds) {
  return `${Math.max(1, Math.round((seconds || 0) / 60))} min`;
}

export function when(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
