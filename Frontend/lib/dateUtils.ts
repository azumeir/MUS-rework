export function formatPostDate(rawDate?: string): string {
  if (!rawDate) return '';
  const date = new Date(rawDate);
  if (isNaN(date.getTime())) {
    return rawDate;
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  if (diffDays < 7) {
    return date.toLocaleDateString('en-AU', { weekday: 'long' });
  }

  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

const parseIsoDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export function formatDay(isoDate: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseIsoDate(isoDate).toLocaleDateString('en-AU', options).replace(',', '');
}

export function formatClock(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours < 12 ? 'am' : 'pm';
  return `${hours % 12 || 12}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''} ${suffix}`;
}

export function formatWhen(timestamp: string) {
  const date = new Date(timestamp);
  const day = date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${day}, ${formatClock(`${date.getHours()}:${date.getMinutes()}`)}`;
}

export const formatClassTime = (text: string) =>
  text.replace(/\b0?(\d{1,2}):(\d{2}) (AM|PM)/g, (_match, hours, minutes, half) =>
    `${hours}${minutes === '00' ? '' : `:${minutes}`} ${half.toLowerCase()}`
  );
