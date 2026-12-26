const EVENTS = [
  {
    type: 'Campus Event',
    title: 'Murdoch AI & Innovation Expo',
    daysAhead: 12,
    venue: 'Nexus Theatre & ECL Atrium',
    description: 'Experience student robotics showcases, autonomous agent demonstrations, and industry keynote speakers.',
    imageUrl: '/assets/logo.png'
  },
  {
    type: 'Social Event',
    title: 'Student Guild Spring Carnival',
    daysAhead: 20,
    venue: 'Bush Court Lawn',
    description: 'Live music performances, club food stalls, carnival games, and free university merchandise giveaways.',
    imageUrl: '/assets/crest.png'
  },
  {
    type: 'Competition',
    title: 'Cyber Security Hackathon Finals',
    daysAhead: 30,
    venue: 'Library Tech Lab B',
    description: 'Top student teams compete to resolve red-team vulnerability simulations for $3,000 in grand prizes.',
    imageUrl: '/assets/trophy.png'
  }
];

const COMPETITIONS = [
  {
    title: 'Cyber Security Capture The Flag (CTF)',
    hosts: ['Murdoch Computing Guild'],
    reward: '500 Points + Certificate',
    points: 500,
    venue: 'Boola Katitjin Room 3.001 / Discord',
    maxParticipants: 100,
    daysAhead: 25,
    description: 'Team-based ethical hacking, forensics, cryptography, and binary analysis competition.'
  },
  {
    title: 'Campus Wildlife & Flora Photography Award',
    hosts: ['Murdoch Creative Arts', 'Student Life Team'],
    reward: '250 Points + Guild Voucher',
    points: 250,
    venue: 'Bush Court & Native Trails',
    maxParticipants: 50,
    daysAhead: 30,
    description: 'Submit your best native flora and fauna photos captured across the Murdoch South Street campus.'
  },
  {
    title: 'Robotics Autonomous Rover Showcase',
    hosts: ['Engineering Guild', 'Robotics Club'],
    reward: '450 Points + Trophy',
    points: 450,
    venue: 'Bldg 240 Robotics Lab',
    maxParticipants: 60,
    daysAhead: 35,
    description: 'Design and code autonomous rovers for lunar terrain traversal.'
  }
];

const POLLS = [
  {
    title: 'What should be the theme for the next Murdoch Week?',
    description: 'Cast your vote to help the Student Guild finalize the campus festival theme.',
    daysOpen: 14,
    options: ['Retro 90s Cyber Arcade', 'Eco Sustainability & Green Tech', 'Interstellar Space Odyssey']
  },
  {
    title: 'Preferred quiet study hours extension during exam periods',
    description: 'Library facility management proposal for 24/7 quiet zone operations.',
    daysOpen: 7,
    options: ['24/7 Level 3 Access', 'Extend to 2:00 AM Only']
  }
];

const NEWS = [
  {
    title: 'Welcome to the New Academic Semester',
    summary: 'Key highlights and campus initiatives launching this month.',
    body: 'Classes are back in session with fresh initiatives from student guild and clubs. Check out the innovation labs in Boola Katitjin.'
  },
  {
    title: 'Innovation Hub Makerspace Opens',
    summary: 'A state-of-the-art collaborative space for engineering and design.',
    body: 'Prototyping equipment, 3D printers, and XR headsets are now available for all registered Murdoch students.'
  }
];

const SPOTLIGHT = {
  name: 'Elena Rostova',
  major: 'Computer Science & AI',
  classYear: '3rd Year',
  achievements: 'Winner of WA Autonomous Drone Challenge, Student Mentor',
  quote: 'Pushing the boundaries of intelligent systems right here in Western Australia.',
  imageUrl: '/assets/star.png'
};

const insertDemoContent = async (client) => {
  for (const event of EVENTS) {
    await client.query(
      `INSERT INTO events (type, title, date, venue, description, image_url)
       VALUES ($1, $2, CURRENT_DATE + $3::INT, $4, $5, $6)`,
      [event.type, event.title, event.daysAhead, event.venue, event.description, event.imageUrl]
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
    await client.query(
      `WITH new_poll AS (
         INSERT INTO polls (title, description, expires_at)
         VALUES ($1, $2, NOW() + MAKE_INTERVAL(days => $3::INT))
         RETURNING id
       )
       INSERT INTO poll_options (poll_id, label)
       SELECT new_poll.id, UNNEST($4::TEXT[]) FROM new_poll`,
      [poll.title, poll.description, poll.daysOpen, poll.options]
    );
  }

  for (const item of NEWS) {
    await client.query(
      'INSERT INTO campus_news (title, summary, body, link, image_url) VALUES ($1, $2, $3, $4, $5)',
      [item.title, item.summary, item.body, 'https://murdoch.edu.au', '/assets/dashboardhat.png']
    );
  }

  await client.query(
    `INSERT INTO student_spotlights (student_name, major, class_year, achievements, quote, image_url)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [SPOTLIGHT.name, SPOTLIGHT.major, SPOTLIGHT.classYear, SPOTLIGHT.achievements, SPOTLIGHT.quote, SPOTLIGHT.imageUrl]
  );
};

module.exports = { insertDemoContent };
