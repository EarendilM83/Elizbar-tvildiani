// The starting programme. The back office saves changes and new events in the database, and
// loadCatalog() puts them over these defaults. Stable slugs also identify order lines, so an
// event can be hidden but never removed.
const l = (en, ka) => ({ en, ka });
const communication = 'communication-and-conflict';
const mindset = 'self-awareness';
const session = (id, moduleId, art, date, title, description, question, exercise) => ({
  id,
  moduleId,
  art,
  title,
  description,
  question,
  exercise,
  startsAt: date + 'T15:00:00.000Z',
  durationMin: 90,
  priceCents: moduleId ? 2900 : 4900,
});

const defaultSessions = [
  session(
    'difficult-conversations',
    communication,
    1,
    '2027-01-14',
    l('Difficult Conversations', 'რთული საუბრები'),
    l(
      'Learn how to raise a sensitive subject without putting the other person on the defensive.',
      'ისწავლე, როგორ წამოჭრა რთული თემა ისე, რომ თანამოსაუბრეს თავდაცვა არ დასჭირდეს.'
    ),
    l(
      'Why does a small comment sometimes turn into an argument?',
      'რატომ გადაიზრდება ხოლმე ერთი შეხედვით უმნიშვნელო კომენტარი კამათში?'
    ),
    l(
      'Rewrite the first three sentences of a conversation you’ve been avoiding.',
      'თავიდან დაწერე იმ საუბრის პირველი სამი წინადადება, რომელსაც თავს არიდებ.'
    )
  ),
  session(
    'psychology-of-decisions',
    null,
    2,
    '2027-01-17',
    l('The Psychology of Decisions', 'გადაწყვეტილების ფსიქოლოგია'),
    l(
      'Bring a choice you keep revisiting and work through the trade-offs with a group.',
      'მოიტანე საკითხი, რომელზეც გადაწყვეტილებას ვერ იღებ და ჯგუფთან ერთად შეაფასე შესაძლო შედეგები.'
    ),
    l('What makes two good options feel like a trap?', 'რატომ გვიჭირს არჩევანის გაკეთება ორ კარგ ვარიანტს შორის?'),
    l(
      'Build a decision table with two options, a cost for each and one reversible step.',
      'შექმენი ცხრილი ორი ვარიანტით, თითოეულის დანახარჯით და ერთი შექცევადი ნაბიჯით.'
    )
  ),
  session(
    'art-of-listening',
    communication,
    3,
    '2027-01-21',
    l('The Art of Listening', 'მოსმენის ხელოვნება'),
    l(
      'Notice when you start rehearsing a reply and learn how to bring your attention back.',
      'შენიშნე, როდის იწყებ პასუხის წინასწარ მომზადებას და როგორ დაუბრუნდე მოსმენას.'
    ),
    l(
      'How can you check what you heard without sounding rehearsed?',
      'როგორ გადაამოწმო, სწორად გაიგე თუ არა ნათქვამი?'
    ),
    l(
      'Practice a one-minute reflection with a partner and ask them what you missed.',
      'ერთი წუთის განმავლობაში გადმოეცი მოსმენილი შენი სიტყვებით და ჰკითხე პარტნიორს, რა გამოგრჩა.'
    )
  ),
  session(
    'emotional-triggers',
    communication,
    4,
    '2027-01-28',
    l('Emotional Triggers', 'ემოციური გამღიზიანებლები'),
    l(
      'Trace the seconds between hearing a charged phrase and reacting to it.',
      'დააკვირდი რამდენიმე წამს, რომელიც მძაფრი ფრაზის მოსმენიდან რეაქციამდე გადის.'
    ),
    l('How do you recognize a familiar reaction before it takes over?', 'როგორ ამოვიცნოთ ჩვეული რეაქცია დროულად?'),
    l(
      'Map a recent exchange as a sequence of words, interpretations and actions.',
      'ჩამოწერე ბოლო დიალოგის სიტყვები, შენი ინტერპრეტაციები და ქმედებები.'
    )
  ),
  session(
    'patterns-of-conflict',
    communication,
    5,
    '2027-02-04',
    l('Breaking a Conflict Loop', 'კონფლიქტის წრის გარღვევა'),
    l(
      'Look for the moment when two people slip back into the same old argument.',
      'ამოიცანი მომენტი, როცა ორი ადამიანი ძველ კამათს უბრუნდება.'
    ),
    l(
      'What changes when one person stops following the script?',
      'რა იცვლება, როცა ერთი ადამიანი სცენარს აღარ მიჰყვება?'
    ),
    l(
      'Diagram a recurring disagreement and try two different turning points.',
      'დახაზე განმეორებადი უთანხმოების სქემა და სცადე ორი განსხვავებული გამოსავალი.'
    )
  ),
  session(
    'repairing-trust',
    communication,
    6,
    '2027-02-11',
    l('Repairing Trust', 'ნდობის აღდგენა'),
    l(
      'Explore how a specific apology and a realistic follow-up can reopen a conversation.',
      'გაიგე, როგორ შეიძლება გულწრფელი ბოდიშითა და კონკრეტული ქმედებით საუბრის განახლება.'
    ),
    l('What makes an apology sound sincere?', 'რა ხდის ბოდიშს გულწრფელს?'),
    l(
      'Draft a repair message that names the impact and offers a concrete change.',
      'დაწერე წერილი, რომელშიც აღიარებ შედეგს და შესთავაზებ კონკრეტულ ცვლილებას.'
    )
  ),
  session(
    'group-pressure',
    mindset,
    7,
    '2027-02-18',
    l('The Pull of the Group', 'ჯგუფის გავლენა'),
    l(
      'Explore how other people’s expectations shape the choices you make in private.',
      'დააკვირდი, როგორ მოქმედებს სხვისი მოლოდინები შენს პირად გადაწყვეტილებებზე.'
    ),
    l('Whose expectations are behind the goals you set?', 'ვისი მოლოდინები დგას შენი მიზნების უკან?'),
    l(
      'Separate one personal goal from the expectations of friends, family and colleagues.',
      'განაცალკევე ერთი პირადი მიზანი მეგობრების, ოჯახის და კოლეგების მოლოდინებისგან.'
    )
  ),
  session(
    'where-attention-goes',
    mindset,
    8,
    '2027-02-25',
    l('Where Attention Goes', 'საით მიდის ყურადღება'),
    l(
      'Study the small cues that decide what stands out and what passes unnoticed.',
      'შეისწავლე მინიშნებები, რომლებიც განსაზღვრავს, რას ვამჩნევთ და რა გვრჩება შეუმჩნეველი.'
    ),
    l('What are you missing when you focus closely?', 'რას ვერ ამჩნევ, როცა ერთ საკითხზე ხარ კონცენტრირებული?'),
    l(
      'Compare two readings of the same scene using different attention cues.',
      'სხვადასხვა დეტალზე დაკვირვებით შეადარე ერთი სცენის ორი ინტერპრეტაცია.'
    )
  ),
  session(
    'building-a-strategy',
    null,
    9,
    '2027-02-28',
    l('How to Build a Strategy', 'როგორ შევქმნათ სტრატეგია'),
    l(
      'Turn an ambitious goal into a set of priorities that fits the time you actually have.',
      'შეუსაბამე ამბიციური მიზნის პრიორიტეტები იმ დროს, რომელიც რეალურად გაქვს.'
    ),
    l(
      'Which part of your plan deserves the first hour of your week?',
      'გეგმის რომელ ნაწილს დაუთმობ კვირის პირველ საათს?'
    ),
    l(
      'Make a one-page plan with milestones and a short list of things to stop doing.',
      'შეადგინე მოკლე გეგმა ეტაპებით და იმ საქმეების სიით, რომელთა კეთებასაც შეწყვეტ.'
    )
  ),
  session(
    'changing-habits',
    mindset,
    10,
    '2027-03-04',
    l('How Habits Change', 'როგორ იცვლება ჩვევები'),
    l(
      'Find the everyday settings that make a routine easier or harder to keep.',
      'იპოვე გარემოებები, რომლებიც ჩვევის შენარჩუნებას ამარტივებს ან ართულებს.'
    ),
    l('Why is the first week often easier than the third?', 'რატომაა პირველი კვირა ხშირად მესამეზე მარტივი?'),
    l(
      'Design a seven-day experiment around one habit and one visible cue.',
      'დაგეგმე შვიდდღიანი ექსპერიმენტი ერთი ჩვევისა და ერთი თვალსაჩინო მინიშნების გარშემო.'
    )
  ),
  session(
    'stories-we-tell',
    mindset,
    11,
    '2027-03-11',
    l('The Stories We Tell Ourselves', 'რას ვუყვებით საკუთარ თავს'),
    l(
      'Separate the facts of an experience from the meaning you attach to it.',
      'განასხვავე ფაქტები იმ მნიშვნელობისგან, რომელსაც მათ ანიჭებ.'
    ),
    l(
      'How does a single mistake become part of your identity?',
      'როგორ იქცევა ერთი შეცდომა შენი იდენტობის ნაწილად?'
    ),
    l(
      'Tell a familiar story twice, once as an observer and once as a participant.',
      'მოყევი ნაცნობი ამბავი ორჯერ, დამკვირვებლისა და მონაწილის თვალით.'
    )
  ),
  session(
    'what-you-can-control',
    mindset,
    12,
    '2027-03-18',
    l('What You Can Control', 'რისი კონტროლი შეგიძლია'),
    l(
      'Try a Stoic exercise for separating your own actions from uncertain outcomes.',
      'სცადე სტოიკური სავარჯიშო საკუთარი ქმედებებისა და გაურკვეველი შედეგების გასარჩევად.'
    ),
    l(
      'Where can you act when the outcome depends on others?',
      'რა შეგიძლია გააკეთო, როცა შედეგი სხვებზეცაა დამოკიდებული?'
    ),
    l(
      'Sort one difficult situation into things to act on, influence or simply observe.',
      'დაყავი რთული სიტუაცია სამ ნაწილად იმის მიხედვით, თუ რისი შეცვლა, გავლენის მოხდენა ან დაკვირვება შეგიძლია.'
    )
  ),
];

const defaultModules = [
  {
    id: communication,
    art: communication,
    title: l('Communication & Conflict', 'კომუნიკაცია და კონფლიქტი'),
    description: l(
      'Follow a difficult conversation from its first sentence to the work of rebuilding trust. Each week, bring one real exchange to practice with.',
      'გაიარე რთული საუბრის გზა პირველი წინადადებიდან ნდობის აღდგენამდე. ყოველ კვირას მოიტანე ერთი მაგალითი შენი გამოცდილებიდან.'
    ),
  },
  {
    id: mindset,
    art: mindset,
    title: l('The Practice of Self-Awareness', 'თვითშემეცნების პრაქტიკა'),
    description: l(
      'Explore the effects of attention, habit and other people’s expectations on your daily decisions through five guided experiments.',
      'ხუთი პრაქტიკული სავარჯიშოთი გამოიკვლიე, როგორ მოქმედებს ყურადღება, ჩვევები და სხვისი მოლოდინები ყოველდღიურ არჩევანზე.'
    ),
  },
];

// Live arrays. Every page reads these, so a saved change shows on the next request.
export const sessions = []; // on the site
export const modules = []; // on the site, with at least one visible webinar
export const allSessions = []; // including hidden ones, for past orders and the back office
export const allModules = [];

function readRows(db, table) {
  return db.prepare(`SELECT id, data FROM ${table} ORDER BY rowid`).all().map((row) => ({ ...JSON.parse(row.data), id: row.id }));
}

// Pages can print either language without checking. English stands in for missing Georgian.
const words = ['title', 'description', 'question', 'exercise', 'audience'];
function complete(item) {
  const result = { ...item };
  for (const key of words)
    if (item[key]) result[key] = { en: item[key].en || item[key].ka, ka: item[key].ka || item[key].en };
  return result;
}
export const isBuiltIn = (id) => [...defaultSessions, ...defaultModules].some((item) => item.id === id);

function merge(defaults, rows) {
  const saved = new Map(rows.map((row) => [row.id, row]));
  const items = defaults.map((item) => ({ visible: true, ...item, ...saved.get(item.id) }));
  return items.concat(rows.filter((row) => !defaults.some((item) => item.id === row.id))).map(complete);
}
const replace = (list, items) => list.splice(0, list.length, ...items);

export function loadCatalog(db) {
  const rows = db ? [readRows(db, 'webinars'), readRows(db, 'learning_modules')] : [[], []];
  const every = merge(defaultSessions, rows[0]).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const groups = merge(defaultModules, rows[1]).map((item) => {
    const group = every.filter((s) => s.moduleId === item.id && s.visible);
    return {
      ...item,
      startsAt: group[0]?.startsAt,
      sessionIds: group.map((s) => s.id),
      priceCents: group.reduce((n, s) => n + s.priceCents, 0),
      durationMin: group.reduce((n, s) => n + s.durationMin, 0),
    };
  });
  replace(allSessions, every);
  replace(allModules, groups);
  replace(modules, groups.filter((m) => m.visible && m.sessionIds.length)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)));
  // While its module is hidden, a visible webinar stands on its own.
  replace(sessions, every.filter((s) => s.visible)
    .map((s) => (s.moduleId && !groupFor(s.moduleId) ? { ...s, moduleId: null } : s)));
}
export function byId(id) {
  return sessions.find((s) => s.id === id);
}
export function groupFor(id) {
  return modules.find((m) => m.id === id);
}
loadCatalog();

// A buyer keeps access to a webinar that was later hidden.
export const anySession = (id) => allSessions.find((s) => s.id === id);
export const anyModule = (id) => allModules.find((m) => m.id === id);
