import type { PollutantCode } from '@/lib/types';

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const IST_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatIstDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return `${IST_DATE_TIME_FORMATTER.format(date)} IST`;
}

export function formatIstTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return `${IST_TIME_FORMATTER.format(date)} IST`;
}

export function formatIstHourTick(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '';
  return hour ? `${hour}h` : '';
}

const POLLUTANT_LABELS: Record<PollutantCode | string, string> = {
  pm2_5: 'PM2.5',
  pm10: 'PM10',
  no2: 'NO₂',
  o3: 'O₃',
  co: 'CO',
  so2: 'SO₂',
};

export function formatPollutantName(code: string | null | undefined): string {
  if (!code) return 'Not determined';
  const normalized = code.toLowerCase();
  return POLLUTANT_LABELS[normalized] ?? code.toUpperCase();
}
