import { config } from './config.js';
import { sessions, byId } from './catalog.js';
import { sendEmail } from './email.js';
import { unsubscribeLink } from './newsletter.js';

function checkoutLetter(email, lang, items) {
  const titles = items.map((s) => '• ' + s.title[lang]).join('\n');
  const url = config.baseUrl + '/checkout?ids=' + items.map((s) => s.id).join(',') + '&lang=' + lang;
  const stop = unsubscribeLink(email, lang);
  return lang === 'ka'
    ? {
        subject: 'თქვენი შერჩეული ვებინარები',
        text: `თუ კვლავ გსურთ ჩვენთან ერთად სწავლა, შეგიძლიათ დაუბრუნდეთ თქვენს არჩევანს და დაასრულოთ გადახდა.\n\n${titles}\n\nგადახდის გაგრძელება\n${url}\n\nელიზბარი\n\nგამოწერის გაუქმება\n${stop}`,
      }
    : {
        subject: 'Your webinar selection',
        text: `If you’d still like to learn with us, you can return to your selection and finish checking out.\n\n${titles}\n\nContinue to checkout\n${url}\n\nElizbar\n\nUnsubscribe\n${stop}`,
      };
}

function eventLetter(lang, session) {
  const date = new Date(session.startsAt).toLocaleString(lang === 'ka' ? 'ka-GE' : 'en-US', {
    timeZone: 'Asia/Tbilisi',
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const url = config.baseUrl + '/account/webinars/' + session.id + '?lang=' + lang;
  return lang === 'ka'
    ? {
        subject: 'შეხსენება · ' + session.title.ka,
        text: `თქვენი ვებინარი „${session.title.ka}“ მალე დაიწყება.\n${date} (თბილისის დრო)\n\nვებინარის დეტალები და შესვლის ბმული\n${url}\n\nელიზბარი`,
      }
    : {
        subject: 'Webinar reminder · ' + session.title.en,
        text: `Your webinar “${session.title.en}” starts soon.\n${date} (Tbilisi time)\n\nOpen your account for the event details and joining link.\n${url}\n\nElizbar`,
      };
}

// Reserve each delivery before awaiting the mail provider. A failed delivery is retried on the next run.
export async function runReminders(db, time = Date.now(), deliver = sendEmail) {
  const timestamp = new Date(time).toISOString();
  const participants = db.prepare(`SELECT DISTINCT u.id, u.email, u.lang FROM order_sessions os
    JOIN orders o ON o.id = os.order_id JOIN users u ON u.id = o.user_id
    WHERE os.session_id = ? AND o.status = 'paid'`);
  const reserve = db.prepare('INSERT OR IGNORE INTO event_reminders(user_id,session_id) VALUES (?,?)');
  const retry = db.prepare('DELETE FROM event_reminders WHERE user_id = ? AND session_id = ?');
  for (const session of sessions) {
    const until = Date.parse(session.startsAt) - time;
    if (until <= 0 || until > 86400000) continue;
    for (const student of participants.all(session.id)) {
      if (!reserve.run(student.id, session.id).changes) continue;
      try {
        await deliver({ to: student.email, ...eventLetter(student.lang, session) });
      } catch (err) {
        retry.run(student.id, session.id);
        console.error('[event reminder]', err.message);
      }
    }
  }

  const checkouts = db
    .prepare(
      `SELECT i.*, u.email FROM checkout_intents i
    JOIN users u ON u.id = i.user_id JOIN newsletter_subscribers n ON n.email = u.email
    WHERE i.sent_at IS NULL AND datetime(i.created_at) <= datetime(?, '-2 hours')`
    )
    .all(timestamp);
  const alreadyJoined = db.prepare(`SELECT 1 FROM order_sessions os JOIN orders o ON o.id = os.order_id
    WHERE o.user_id = ? AND os.session_id = ? AND o.status IN ('paid','awaiting_confirmation')`);
  const claim = db.prepare(`UPDATE checkout_intents SET sent_at = ?
    WHERE user_id = ? AND ids = ? AND created_at = ? AND sent_at IS NULL
      AND EXISTS(SELECT 1 FROM newsletter_subscribers WHERE email = ?)`);
  const rollback = db.prepare('UPDATE checkout_intents SET sent_at = NULL WHERE user_id = ? AND sent_at = ?');
  for (const intent of checkouts) {
    const items = intent.ids.split(',').map(byId);
    if (!items.every((s) => s && Date.parse(s.startsAt) > time && !alreadyJoined.get(intent.user_id, s.id)))
      continue;
    if (!claim.run(timestamp, intent.user_id, intent.ids, intent.created_at, intent.email).changes) continue;
    try {
      await deliver({ to: intent.email, ...checkoutLetter(intent.email, intent.lang, items) });
    } catch (err) {
      rollback.run(intent.user_id, timestamp);
      console.error('[checkout reminder]', err.message);
    }
  }
}

export function startReminders(db) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await runReminders(db);
    } catch (err) {
      console.error('[reminders]', err.message);
    } finally {
      busy = false;
    }
  };
  tick();
  return setInterval(tick, 15 * 60000).unref();
}
