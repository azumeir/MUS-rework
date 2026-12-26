const EVENTS = [
  {
    type: 'Social Event',
    title: 'Clubs and societies fair',
    daysAhead: 4,
    startTime: '11:00',
    capacity: null,
    venue: 'Bush Court',
    description: 'Around 30 clubs will have a table. Sign up on the day, most are free to join.'
  },
  {
    type: 'Campus Event',
    title: 'Resume and interview workshop',
    daysAhead: 9,
    startTime: '14:00',
    capacity: 40,
    venue: 'Boola Katitjin, Room 2.012',
    description: 'Bring a printed copy of your resume. The careers team will go through it with you one to one.'
  },
  {
    type: 'Campus Event',
    title: 'Student project showcase',
    daysAhead: 16,
    startTime: '17:30',
    capacity: 120,
    venue: 'Nexus Theatre foyer',
    description: 'Final-year IT and engineering students show what they built this year. Drinks and snacks from 5 pm.'
  }
];

const COMPETITIONS = [
  {
    title: 'Beginner capture the flag',
    hosts: ['Computing Club'],
    reward: '500 points',
    points: 500,
    venue: 'Boola Katitjin, Room 3.001',
    maxParticipants: 100,
    daysAhead: 25,
    description: 'Teams of up to four solve web, forensics and crypto puzzles over one afternoon. No experience needed.'
  },
  {
    title: 'Campus wildlife photo competition',
    hosts: ['Photography Club', 'Student Life'],
    reward: '250 points',
    points: 250,
    venue: 'Anywhere on campus',
    maxParticipants: 50,
    daysAhead: 30,
    description: 'Send in up to three photos of animals or plants taken on campus. Phone photos are fine.'
  },
  {
    title: 'Line-following robot race',
    hosts: ['Robotics Club'],
    reward: '450 points',
    points: 450,
    venue: 'Building 240, Robotics Lab',
    maxParticipants: 60,
    daysAhead: 35,
    description: 'Build a robot from the club kit and race it around the track. Fastest of three laps wins.'
  }
];

const POLLS = [
  {
    title: 'Which film should we show at the next movie night?',
    description: 'The one with the most votes gets shown.',
    daysOpen: 14,
    options: [
      { label: 'Spirited Away', votes: 14 },
      { label: 'The Martian', votes: 9 },
      { label: 'Paddington 2', votes: 11 }
    ]
  },
  {
    title: 'How late should the library stay open before exams?',
    description: 'The Guild will pass the result on to the library.',
    daysOpen: 7,
    options: [
      { label: 'Midnight', votes: 6 },
      { label: '2 am', votes: 8 },
      { label: 'All night', votes: 17 }
    ]
  }
];

const NEWS = [
  {
    daysAgo: 1,
    title: 'Level 3 study pods closed on Thursday morning',
    summary: 'The pods on Level 3 of Boola Katitjin are closed from 8 am to noon for cleaning.',
    body: 'The study pods on Level 3 of Boola Katitjin are closed from 8 am to noon on Thursday for cleaning. Pods in the other buildings can be booked as usual.'
  },
  {
    daysAgo: 4,
    title: '3D printers open to all students',
    summary: 'You no longer need to be enrolled in an engineering unit to use them.',
    body: 'The 3D printers in the makerspace are now open to every student. You need to do a 20 minute safety induction first. Ask at the makerspace desk for the next one.'
  }
];

const CALENDAR_ITEMS = [
  { title: 'Library tour', daysAhead: 3, time: '10:00', location: 'Library entrance', category: 'Campus' },
  { title: 'Last day to change units', daysAhead: 12, time: '17:00', location: null, category: 'Important date' }
];

const insertDemoContent = async (client) => {
  const { rows: existing } = await client.query('SELECT 1 FROM campus_news LIMIT 1');
  if (existing.length > 0) return;

  for (const event of EVENTS) {
    await client.query(
      `INSERT INTO events (type, title, date, start_time, capacity, venue, description)
       VALUES ($1, $2, CURRENT_DATE + $3::INT, $4, $5, $6, $7)`,
      [event.type, event.title, event.daysAhead, event.startTime, event.capacity, event.venue, event.description]
    );
  }

  for (const competition of COMPETITIONS) {
    const { rows } = await client.query(
      `INSERT INTO competition (hosts, title, reward, venue, max_participants, due, description)
       VALUES ($1, $2, $3, $4, $5, CURRENT_DATE + $6::INT, $7)
       RETURNING id`,
      [
        competition.hosts,
        competition.title,
        competition.reward,
        competition.venue,
        competition.maxParticipants,
        competition.daysAhead,
        competition.description
      ]
    );
    const { id } = rows[0];
    await client.query('INSERT INTO participation (competition_id, participants_token) VALUES ($1, $2)', [id, `COMP-${id}-DEMO`]);
    await client.query('INSERT INTO reward (competition_id, rewardToken, points) VALUES ($1, $2, $3)', [
      id, `REWD-${id}-DEMO`, competition.points
    ]);
  }

  for (const poll of POLLS) {
    const { rows } = await client.query(
      `INSERT INTO polls (title, description, expires_at)
       VALUES ($1, $2, NOW() + MAKE_INTERVAL(days => $3::INT))
       RETURNING id`,
      [poll.title, poll.description, poll.daysOpen]
    );
    for (const option of poll.options) {
      await client.query(
        `WITH new_option AS (
           INSERT INTO poll_options (poll_id, label) VALUES ($1, $2) RETURNING id
         )
         INSERT INTO poll_votes (poll_id, option_id, created_at)
         SELECT $1, new_option.id, NOW() - INTERVAL '2 days'
           FROM new_option, GENERATE_SERIES(1, $3::INT)`,
        [rows[0].id, option.label, option.votes]
      );
    }
  }

  for (const item of NEWS) {
    await client.query(
      `INSERT INTO campus_news (title, summary, body, published_at)
       VALUES ($1, $2, $3, NOW() - MAKE_INTERVAL(days => $4::INT))`,
      [item.title, item.summary, item.body, item.daysAgo]
    );
  }

  for (const item of CALENDAR_ITEMS) {
    await client.query(
      `INSERT INTO calendar_items (title, start_time, location, category)
       VALUES ($1, (CURRENT_DATE + $2::INT + $3::TIME) AT TIME ZONE 'Asia/Singapore', $4, $5)`,
      [item.title, item.daysAhead, item.time, item.location, item.category]
    );
  }
};

module.exports = { insertDemoContent };
