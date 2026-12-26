/**
 * MUSEngage — Database Seed Runners
 * Seeds initial campus news, events, starter polls, student spotlights, and merchandise.
 */

const timetableClasses = require('./timetableClasses.json');

const DEMO_STUDENT_UNITS = ['ICT302', 'ICT285', 'ICT305', 'ICT333'];

const seedTimetable = async (client) => {
  const { rows } = await client.query('SELECT 1 FROM timetable_classes LIMIT 1');
  if (rows.length > 0) return;

  await client.query(
    `INSERT INTO timetable_classes (
       unit_code, title, type, day_of_week, start_time, end_time, time_display, room, building, instructor, attendance_points
     )
     SELECT unit_code, title, type, day_of_week, start_time, end_time, time_display, room, building, instructor, attendance_points
       FROM jsonb_populate_recordset(NULL::timetable_classes, $1::jsonb)`,
    [JSON.stringify(timetableClasses)]
  );
};

const seedDashboardData = async (client) => {
  const toInt = (value) => Number(value) || 0;

  const [{ count: newsCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM campus_news')
  ).rows;
  if (toInt(newsCount) === 0) {
    await client.query(
      `INSERT INTO campus_news (title, summary, body, link, image_url, published_at)
       VALUES
         (
           'Welcome to the New Semester',
           'Key highlights and reminders for the start of term.',
           'Classes are back in session with fresh initiatives from student services and clubs. Explore new workshops and mentorship opportunities launching this month.',
           'https://murdoch.edu.au/news/new-semester',
           'https://murdoch.edu.au/assets/images/news-semester.jpg',
           NOW() - INTERVAL '1 day'
         ),
         (
           'Innovation Hub Opens',
           'A new collaborative makerspace for students.',
           'The Innovation Hub officially opens this week with prototyping labs, XR pods, and mentoring from industry partners. Drop in for daily tours and demos.',
           'https://murdoch.edu.au/news/innovation-hub',
           'https://murdoch.edu.au/assets/images/innovation-hub.jpg',
           NOW() - INTERVAL '3 days'
         )`
    );
  }

  const [{ count: eventsCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM campus_events')
  ).rows;
  if (toInt(eventsCount) === 0) {
    await client.query(
      `INSERT INTO campus_events (title, description, location, start_time, end_time, image_url)
       VALUES
         (
           'Clubs & Societies Expo',
           'Meet student clubs, explore volunteering opportunities, and sign up for upcoming activities.',
           'Student Centre Atrium',
           NOW() + INTERVAL '2 days',
           NOW() + INTERVAL '2 days' + INTERVAL '3 hours',
           'https://murdoch.edu.au/assets/images/clubs-expo.jpg'
         ),
         (
           'Career Networking Night',
           'Connect with alumni mentors and industry partners over light refreshments.',
           'Boola Katitjin Level 2',
           NOW() + INTERVAL '1 week',
           NOW() + INTERVAL '1 week' + INTERVAL '2 hours',
           'https://murdoch.edu.au/assets/images/career-night.jpg'
         )`
    );
  }

  const [{ count: pollsCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM polls')
  ).rows;
  if (toInt(pollsCount) === 0) {
    const pollResult = await client.query(
      `INSERT INTO polls (title, description, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '5 days')
       RETURNING id`,
      [
        'Which upcoming initiative excites you most?',
        'Cast your vote to help us prioritise student-led projects for this semester.'
      ]
    );
    const pollId = pollResult.rows[0]?.id;

    if (pollId) {
      const optionsResult = await client.query(
        {
          text: `INSERT INTO poll_options (poll_id, label)
                 VALUES
                   ($1, $2),
                   ($1, $3),
                   ($1, $4)
                 RETURNING id`,
          values: [
            pollId,
            'Campus sustainability challenge',
            'Mentor matchmaking program',
            'Weekend adventure excursions'
          ]
        }
      );

      const optionIds = optionsResult.rows.map((row) => row.id).filter(Boolean);
      if (optionIds.length > 0) {
        const voteValues = [];
        optionIds.forEach((optionId, index) => {
          const votesForOption = index === 0 ? 5 : index === 1 ? 3 : 2;
          for (let i = 0; i < votesForOption; i += 1) {
            voteValues.push(optionId);
          }
        });

        if (voteValues.length > 0) {
          const valuesPlaceholders = voteValues
            .map((_value, index) => `($1, $${index + 2})`)
            .join(', ');
          await client.query(
            {
              text: `INSERT INTO poll_votes (poll_id, option_id) VALUES ${valuesPlaceholders}`,
              values: [pollId, ...voteValues]
            }
          );
        }
      }
    }
  }

  const [{ count: spotlightsCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM student_spotlights')
  ).rows;
  if (toInt(spotlightsCount) === 0) {
    await client.query(
      `INSERT INTO student_spotlights (
         student_name,
         major,
         class_year,
         achievements,
         quote,
         image_url,
         featured_at
       )
       VALUES
         (
           'Aisha Rahman',
           'Computer Science',
           'Class of 2025',
           'Led the design of an accessible campus navigation app adopted by three faculties.',
           '"Creating inclusive technology starts with listening to lived experiences."',
           'https://murdoch.edu.au/assets/images/spotlight-aisha.jpg',
           NOW() - INTERVAL '5 days'
         ),
         (
           'Lucas Nguyen',
           'Environmental Science',
           'Class of 2024',
           'Coordinated a student sustainability audit that reduced lab waste by 30%.',
           '"Small actions compound into lasting change when we rally together."',
           'https://murdoch.edu.au/assets/images/spotlight-lucas.jpg',
           NOW() - INTERVAL '10 days'
         )`
    );
  }

  const [{ count: calendarCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM calendar_items')
  ).rows;
  if (toInt(calendarCount) === 0) {
    await client.query(
      `INSERT INTO calendar_items (
         title,
         description,
         start_time,
         end_time,
         location,
         category,
         link
       )
       VALUES
         (
           'Leadership Workshop',
           'Interactive session on facilitation and conflict resolution.',
           DATE_TRUNC('day', NOW()) + INTERVAL '4 days 14 hours',
           DATE_TRUNC('day', NOW()) + INTERVAL '4 days 14 hours' + INTERVAL '2 hours',
           'Hill Lecture Theatre',
           'Workshop',
           'https://murdoch.edu.au/events/leadership-workshop'
         ),
         (
           'Semester census date',
           'Last day to make enrolment changes without academic penalty.',
           DATE_TRUNC('day', NOW()) + INTERVAL '12 days 9 hours',
           DATE_TRUNC('day', NOW()) + INTERVAL '12 days 9 hours' + INTERVAL '1 hour',
           NULL,
           'Important date',
           'https://murdoch.edu.au/calendars/sem1-census'
         )`
    );
  }

  const [{ count: userCalendarCount }] = (
    await client.query('SELECT COUNT(*)::INT FROM user_calendar_items')
  ).rows;

  if (toInt(userCalendarCount) === 0) {
    await client.query(
      `INSERT INTO user_calendar_items (
         user_id,
         source_type,
         source_id,
         title,
         date,
         time,
         category
       )
       SELECT
         users.id,
         'orientation',
         1,
         'Orientation Week Prep',
         (NOW() + INTERVAL '7 days')::DATE,
         TO_CHAR(NOW() + INTERVAL '7 days', 'HH24:MI:SS'),
         'reminder'
       FROM users
       WHERE users.id IS NOT NULL
       ORDER BY users.id
       LIMIT 1`
    );
  }
};

const seedMerchandiseData = async (client, { overwrite = false } = {}) => {
    const murdochCatalog = require('./murdochMerchandiseCatalog.json');

    for (const product of murdochCatalog) {
      await client.query(
        `INSERT INTO merch_products (
           name, sku, description, category, price, stock_qty, image_url,
           is_featured, is_active, sizes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
         ON CONFLICT (sku) ${
           overwrite
             ? `DO UPDATE SET
                  name = EXCLUDED.name,
                  description = EXCLUDED.description,
                  category = EXCLUDED.category,
                  price = EXCLUDED.price,
                  stock_qty = EXCLUDED.stock_qty,
                  image_url = EXCLUDED.image_url,
                  sizes = EXCLUDED.sizes,
                  is_featured = EXCLUDED.is_featured,
                  is_active = EXCLUDED.is_active,
                  updated_at = NOW()`
             : 'DO NOTHING'
         }`,
        [
          product.name,
          product.sku,
          product.description,
          product.category,
          product.price,
          product.stock_qty || 50,
          product.image_url,
          Boolean(product.is_featured),
          product.sizes || ['One Size']
        ]
      );
    }
};

const seedUsersData = async (client, { overwrite = false } = {}) => {
    const { hashPassword } = require('../services/hash');
    const adminHash = await hashPassword('Murdoch2025!');
    const standardHash = await hashPassword('Murdoch2025!');

    const baselineUsers = [
      {
        email: 'admin@murdoch.edu.au',
        personalEmail: 'admin@murdoch.edu.au',
        role: 'Admin',
        firstName: 'System',
        lastName: 'Admin',
        studentId: '50000001',
        phone: '+65 8123 0000',
        passwordHash: adminHash
      },
      {
        email: 'staff@murdoch.edu.au',
        personalEmail: 'staff@murdoch.edu.au',
        role: 'Staff',
        firstName: 'Grace',
        lastName: 'Vance',
        studentId: '44821093',
        phone: '+65 8123 0002',
        passwordHash: standardHash
      },
      {
        email: 'student@murdoch.edu.au',
        personalEmail: 'student.demo@gmail.com',
        role: 'Student',
        firstName: 'Alex',
        lastName: 'Mercer',
        studentId: '35465762',
        phone: '+65 1234 5678',
        passwordHash: standardHash
      },
      {
        email: 'guest@murdoch.edu.au',
        personalEmail: 'guest@murdoch.edu.au',
        role: 'Guest',
        firstName: 'David',
        lastName: 'Lee',
        studentId: '20000001',
        phone: '+65 8123 9999',
        passwordHash: standardHash
      }
    ];

    for (const u of baselineUsers) {
      await client.query(
        `INSERT INTO users (
           email, personal_email, role, first_name, last_name,
           student_id, phone, password_hash, created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
         ON CONFLICT (email) ${
           overwrite
             ? `DO UPDATE SET
                  personal_email = EXCLUDED.personal_email,
                  role = EXCLUDED.role,
                  first_name = EXCLUDED.first_name,
                  last_name = EXCLUDED.last_name,
                  student_id = EXCLUDED.student_id,
                  phone = EXCLUDED.phone,
                  password_hash = EXCLUDED.password_hash,
                  interests_text = '',
                  interest_embedding = NULL,
                  updated_at = NOW()`
             : 'DO NOTHING'
         }`,
        [
          u.email,
          u.personalEmail,
          u.role,
          u.firstName,
          u.lastName,
          u.studentId,
          u.phone,
          u.passwordHash
        ]
      );
    }

    // Seed functional data for demo student accounts
    const studentRes = await client.query(
      `SELECT id, email, first_name, last_name, phone FROM users WHERE email IN ('student@murdoch.edu.au')`
    );
    const students = studentRes.rows;

    for (const student of students) {
      const sId = student.id;

      const newPoints = await client.query(
        `INSERT INTO reward_points (user_id, points, updated_at)
         VALUES ($1, 0, NOW())
         ON CONFLICT (user_id) DO NOTHING`,
        [sId]
      );
      if (newPoints.rowCount === 0 && !overwrite) continue;

      await client.query(
        `INSERT INTO unit_enrolments (user_id, unit_code)
         SELECT $1, UNNEST($2::TEXT[])
         ON CONFLICT DO NOTHING`,
        [sId, DEMO_STUDENT_UNITS]
      );

      // 2. Register for starter competition
      const compRes = await client.query(`SELECT id FROM competition ORDER BY id ASC LIMIT 1`);
      if (compRes.rows.length > 0) {
        const compId = compRes.rows[0].id;
        const regCheck = await client.query(
          `SELECT id FROM competition_registrations WHERE competition_id = $1 AND user_id = $2`,
          [compId, sId]
        );
        if (regCheck.rows.length === 0) {
          await client.query(
            `INSERT INTO competition_registrations (competition_id, user_id, created_at)
             VALUES ($1, $2, NOW())`,
            [compId, sId]
          );
        }
      }

      // 3. Realistic student calendar schedule items
      const calCheck = await client.query(
        `SELECT COUNT(*)::INT FROM user_calendar_items WHERE user_id = $1`,
        [sId]
      );
      if (calCheck.rows[0].count === 0) {
        await client.query(
          `INSERT INTO user_calendar_items (user_id, source_type, source_id, title, date, time, category)
           VALUES
             ($1, 'personal', 101, 'Guild General Meeting & Pizza Lunch', CURRENT_DATE + 5, '12:00', 'social'),
             ($1, 'assignment', 102, 'ICT302 Cloud Architecture Assignment 2 Due', CURRENT_DATE + 9, '23:59', 'academic'),
             ($1, 'competition', 103, 'Cyber Security CTF Briefing & Team Strategy', CURRENT_DATE + 15, '15:30', 'competition')`,
          [sId]
        );
      }

      // 4. Sample completed merchandise order
      const orderCheck = await client.query(
        `SELECT COUNT(*)::INT FROM merch_orders WHERE purchaser_user_id = $1`,
        [sId]
      );
      if (orderCheck.rows[0].count === 0) {
        const prodRes = await client.query(`SELECT id, price FROM merch_products WHERE sku = 'MU-ZIP-HOODIE-BLACK-23' LIMIT 1`);
        const prod = prodRes.rows[0];
        if (!prod) continue;
        const newOrder = await client.query(
          `INSERT INTO merch_orders (
             purchaser_user_id, purchaser_name, purchaser_email, purchaser_phone,
             pickup_option, status, is_paid, is_fulfilled, subtotal, tax_total, total, notes
           )
           VALUES ($1, $2, $3, $4, 'Boola Katitjin Level 1 Desk', 'ready_for_pickup', true, false, $5, 0, $5, 'Size L')
           RETURNING id`,
          [sId, `${student.first_name} ${student.last_name}`, student.email, student.phone, prod.price]
        );
        await client.query(
          `INSERT INTO merch_order_items (order_id, product_id, quantity, unit_price, selected_size)
           VALUES ($1, $2, 1, $3, 'L')`,
          [newOrder.rows[0].id, prod.id, prod.price]
        );
      }
    }

    // 5. Seed published starter community posts if needed
    const starterPosts = [
      {
        title: 'Looking for teammates for the upcoming CTF Hackathon!',
        description: 'Hi all! I am a 2nd year Murdoch CS student looking for 2 teammates with React / Python experience for the Cyber Hackathon.',
        category: 'Academic',
        tags: ['Hackathon', 'Coding', 'StudyGroup'],
        upvotes: 38,
        interval: '4 hours',
        meta: { author_name: 'Alex Chen', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Advanced Algorithms & Data Structures Study Circle',
        description: 'Forming an informal weekly revision pod at the library Level 3 study pods every Tuesday evening. We focus on dynamic programming and graph theory problem walkthroughs.',
        category: 'Academic',
        tags: ['Academic', 'ComputerScience', 'StudyGroup'],
        upvotes: 24,
        interval: '3 days',
        meta: { author_name: 'Marcus Vance', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Campus Photography Club Meetup this Friday 4PM',
        description: 'Bring your cameras or phones! We will be walking around the native bushland tracks to capture golden hour light.',
        category: 'General',
        tags: ['Photography', 'Clubs', 'CampusLife'],
        upvotes: 28,
        interval: '1 day',
        meta: { author_name: 'Sarah Jenkins', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Quiet Study Corners at Boola Katitjin (Level 4 Hidden Gems)',
        description: 'For anyone struggling to find silent study spaces with power outlets during mid-sem revision, the northern wing of Level 4 has natural timber desks with unobstructed tree canopy views.',
        category: 'General',
        tags: ['CampusLife', 'StudySpots', 'BoolaKatitjin'],
        upvotes: 41,
        interval: '5 days',
        meta: { author_name: 'Elena Rostova', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Annual Guild AGM & Free Woodfired Pizza Social',
        description: 'Join your elected student representatives at Bush Court! Free artisan pizza, live acoustic performances, club stall signups, and Q&A on upcoming campus amenities and shuttle routes.',
        category: 'Clubs & Guild',
        tags: ['Guild', 'StudentLife', 'FreeFood', 'BushCourt'],
        upvotes: 52,
        interval: '12 hours',
        meta: { author_name: 'Guild Council', author_role: 'Guild Representative', author_email: 'admin@murdoch.edu.au' }
      },
      {
        title: 'Murdoch Board Games & Tabletop Society - Casual Game Night',
        description: 'Whether you play Catan, Terraforming Mars, or are brand new to modern tabletop games, drop by Student Hub Commons. Snacks and board game masters provided!',
        category: 'Clubs & Guild',
        tags: ['Clubs', 'BoardGames', 'Social'],
        upvotes: 19,
        interval: '4 days',
        meta: { author_name: 'Chloe Tan', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Open Source Robotics & IoT Hardware Workshop',
        description: 'Hands-on ESP32 microcontroller and sensor interfacing session this Thursday at the Engineering Makerspace. Starter kits provided for registered Murdoch students.',
        category: 'Tech & Coding',
        tags: ['Robotics', 'IoT', 'Engineering', 'Coding'],
        upvotes: 35,
        interval: '18 hours',
        meta: { author_name: 'Liam Zhang', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Full-Stack Web Dev Hack Night: Next.js & AI Agent APIs',
        description: 'Collaborative project build night! Bring your laptop, collaborate on open source GitHub repos, and learn how to integrate streaming LLM endpoints into modern web applications.',
        category: 'Tech & Coding',
        tags: ['WebDev', 'React', 'NextJS', 'OpenSource'],
        upvotes: 47,
        interval: '6 days',
        meta: { author_name: 'DevClub Murdoch', author_role: 'Club Lead', author_email: 'demo@murdoch.edu.au' }
      },
      {
        title: 'Murdoch Student Zine & Digital Art Showcase Submissions Open',
        description: 'Submissions are officially open for Issue #4 of Visions, our student-curated literary and creative art journal. Send in your short prose, photography, digital illustration, or poetry.',
        category: 'Creative & Arts',
        tags: ['CreativeArts', 'Zine', 'VisualArt', 'Literature'],
        upvotes: 29,
        interval: '2 days',
        meta: { author_name: 'Aria Montgomery', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Acoustic Jam Sessions & Open Mic on Bush Court Lawn',
        description: 'Grab your acoustic guitar, cajon, ukulele or just your voice. We set up rugs on the lawn outside the guild building every alternate Thursday lunchtime. All musical styles welcome!',
        category: 'Creative & Arts',
        tags: ['Music', 'OpenMic', 'BushCourt', 'CreativeArts'],
        upvotes: 33,
        interval: '10 days',
        meta: { author_name: 'Campus Music Collective', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      },
      {
        title: 'Spring Sunset Cinema: Outdoor Movie Night on Library Lawn',
        description: 'Bring beanbags and blankets! We are screening Interstellar under the stars with complimentary popcorn, warm apple cider, and fairy lights across the library courtyard.',
        category: 'Events & Social',
        tags: ['Events', 'MovieNight', 'CampusSocial', 'Spring2026'],
        upvotes: 64,
        interval: '6 hours',
        meta: { author_name: 'Campus Activities Board', author_role: 'Event Coordinator', author_email: 'staff@murdoch.edu.au' }
      },
      {
        title: 'Inter-Faculty Trivia Night & Board Walkout',
        description: 'Assemble a team of up to 5 students or join a scratch team on the night. Prizes include campus bookstore gift cards, tech accessories, and guild vouchers. Non-alcoholic and craft refreshments provided.',
        category: 'Events & Social',
        tags: ['Trivia', 'SocialEvent', 'Prizes'],
        upvotes: 22,
        interval: '8 days',
        meta: { author_name: 'Social Committee', author_role: 'Student', author_email: 'student@murdoch.edu.au' }
      }
    ];

    const existingPosts = await client.query('SELECT 1 FROM community_posts LIMIT 1');
    const postsToSeed = overwrite || existingPosts.rows.length === 0 ? starterPosts : [];

    for (const post of postsToSeed) {
      const existing = await client.query(
        'SELECT id FROM community_posts WHERE title = $1',
        [post.title]
      );
      if (existing.rows.length === 0) {
        await client.query(
          `INSERT INTO community_posts (
             title, description, category, tags, upvotes, moderation_status, moderation_score, moderation_meta, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, 'publish', 0.03, $6, NOW() - $7::INTERVAL, NOW() - $7::INTERVAL)`,
          [
            post.title,
            post.description,
            post.category,
            post.tags,
            post.upvotes,
            JSON.stringify(post.meta),
            post.interval
          ]
        );
      }
    }
};

module.exports = {
  seedTimetable,
  seedDashboardData,
  seedMerchandiseData,
  seedUsersData
};
