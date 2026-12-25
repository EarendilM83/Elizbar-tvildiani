import { translator } from './content/texts.js';

const stamp = (d) =>
  new Date(d)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const esc = (s) =>
  String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

// Fold by UTF-8 octets, preserving Georgian characters.
function fold(line) {
  let text = '',
    length = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (length + size > 75) {
      text += '\r\n ';
      length = 1;
    }
    text += char;
    length += size;
  }
  return text;
}

export function eventFor(session, baseUrl, meetingUrl, lang) {
  const start = new Date(session.startsAt);
  const end = new Date(start.getTime() + session.durationMin * 60e3);
  const t = translator(lang);
  const note = t('Find the meeting link in your account.', 'შეხვედრის ბმულს თქვენს ანგარიშში ნახავთ.');
  return {
    title: session.title[lang],
    start,
    end,
    details: [meetingUrl || note, baseUrl + '/account'].join('\n\n'),
    location: meetingUrl || t('Online', 'ონლაინ'),
    uid: `webinar-${session.id}@${new URL(baseUrl).hostname}`,
  };
}

export function ics(ev) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Elizbar//Webinars//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.uid}`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(ev.start)}`,
    `DTEND:${stamp(ev.end)}`,
    `SUMMARY:${esc(ev.title)}`,
    `DESCRIPTION:${esc(ev.details)}`,
    `LOCATION:${esc(ev.location)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(ev.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

export function googleLink(ev) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${stamp(ev.start)}/${stamp(ev.end)}`,
    details: ev.details,
    location: ev.location,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}
