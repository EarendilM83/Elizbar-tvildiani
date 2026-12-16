// "Add to calendar" for a bought webinar: an .ics file (Apple, Outlook, Google) and a Google Calendar link.
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function eventFor(webinar, baseUrl) {
  if (!webinar?.starts_at) return null;
  const start = new Date(webinar.starts_at);
  const end = new Date(start.getTime() + (webinar.duration_min || 60) * 60e3);
  const details = [webinar.description, webinar.meeting_url ? `Join: ${webinar.meeting_url}` : 'The join link will be in your account before the start.', `${baseUrl}/account.html`].filter(Boolean).join('\n\n');
  return { title: webinar.title, start, end, details, location: webinar.meeting_url || 'Online', uid: `webinar-${webinar.id}@${new URL(baseUrl).host}` };
}

export function ics(ev) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Elizbar//Webinars//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${ev.uid}`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(ev.start)}`, `DTEND:${stamp(ev.end)}`,
    `SUMMARY:${esc(ev.title)}`, `DESCRIPTION:${esc(ev.details)}`, `LOCATION:${esc(ev.location)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export function googleLink(ev) {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${stamp(ev.start)}/${stamp(ev.end)}`, details: ev.details, location: ev.location });
  return `https://calendar.google.com/calendar/render?${p}`;
}
