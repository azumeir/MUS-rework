const timetableClasses = require('./timetableClasses.json');

const DEMO_STUDENT_UNITS = ['ICT283', 'ICT284', 'ICT285', 'ICT365'];

const seedTimetable = async (client) => {
  const { rows } = await client.query('SELECT 1 FROM timetable_classes LIMIT 1');
  if (rows.length > 0) return;

  await client.query(
    `INSERT INTO timetable_classes (
       unit_code, title, type, day_of_week, start_time, end_time, time_display, room, building, attendance_points
     )
     SELECT unit_code, title, type, day_of_week, start_time, end_time, time_display, room, building, attendance_points
       FROM jsonb_populate_recordset(NULL::timetable_classes, $1::jsonb)`,
    [JSON.stringify(timetableClasses)]
  );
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
        firstName: 'Nadia',
        lastName: 'Rahman',
        studentId: '50000001',
        phone: '+65 8123 0000',
        passwordHash: adminHash
      },
      {
        email: 'staff@murdoch.edu.au',
        personalEmail: 'staff@murdoch.edu.au',
        role: 'Staff',
        firstName: 'Grace',
        lastName: 'Tan',
        studentId: '44821093',
        phone: '+65 8123 0002',
        passwordHash: standardHash
      },
      {
        email: 'student@murdoch.edu.au',
        personalEmail: 'student.demo@gmail.com',
        role: 'Student',
        firstName: 'Alex',
        lastName: 'Lim',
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
             ($1, 'personal', 101, 'Guild general meeting', CURRENT_DATE + 5, '12:00', 'social'),
             ($1, 'assignment', 102, 'ICT285 assignment 2 due', CURRENT_DATE + 9, '23:59', 'academic'),
             ($1, 'competition', 103, 'Capture the flag briefing', CURRENT_DATE + 15, '15:30', 'competition')`,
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
           VALUES ($1, $2, $3, $4, 'Boola Katitjin, Level 1 desk', 'ready_for_pickup', true, false, $5, 0, $5, 'Size L')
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
        title: 'Anyone need a teammate for the capture the flag?',
        description: 'Second-year CS, first time doing one of these. I can do a bit of web stuff and Python. Looking for two or three people, we can meet before class to practise.',
        category: 'Academic',
        tags: ['ctf', 'teammates'],
        upvotes: 18,
        interval: '4 hours',
        meta: { author_name: 'Wei Jie Ong', author_role: 'Student' }
      },
      {
        title: 'Tuesday study group for ICT283',
        description: 'A few of us book a pod on Tuesdays after the lab and work through the tutorial questions. We are on trees and graphs now. Come even if you are behind, most of us are.',
        category: 'Academic',
        tags: ['ICT283', 'study group'],
        upvotes: 24,
        interval: '3 days',
        meta: { author_name: 'Priya Menon', author_role: 'Student' }
      },
      {
        title: 'Photo walk this Friday, 4 pm',
        description: 'Meet outside the library. We walk the bush track and back, about an hour. Phones are fine, you do not need a proper camera.',
        category: 'General',
        tags: ['photography'],
        upvotes: 12,
        interval: '1 day',
        meta: { author_name: 'Hannah Koh', author_role: 'Student' }
      },
      {
        title: 'Quiet spots with power points',
        description: 'Level 4 of Boola Katitjin, the far end past the lifts. There is a row of desks along the window and nobody seems to know about it. Please do not make me regret posting this.',
        category: 'General',
        tags: ['study spots'],
        upvotes: 41,
        interval: '5 days',
        meta: { author_name: 'Josh Pereira', author_role: 'Student' }
      },
      {
        title: 'Guild meeting next week, pizza after',
        description: 'We vote on next year\'s budget and take questions on the shuttle bus. You can turn up just for the questions. Pizza from 1 pm.',
        category: 'Clubs & Guild',
        tags: ['guild', 'free food'],
        upvotes: 33,
        interval: '12 hours',
        meta: { author_name: 'Student Guild', author_role: 'Student' }
      },
      {
        title: 'Arduino session on Thursday',
        description: 'We wire up a light sensor and get it talking to a laptop. Kits are there to borrow, so just bring a laptop with the Arduino software installed.',
        category: 'Tech & Coding',
        tags: ['arduino', 'robotics'],
        upvotes: 15,
        interval: '18 hours',
        meta: { author_name: 'Robotics Club', author_role: 'Student' }
      },
      {
        title: 'Web dev night, bring whatever you are stuck on',
        description: 'No talks this time. Bring your assignment or side project and someone will sit with you. We were there until 9 last week.',
        category: 'Tech & Coding',
        tags: ['web dev'],
        upvotes: 21,
        interval: '6 days',
        meta: { author_name: 'Computing Club', author_role: 'Student' }
      },
      {
        title: 'Student magazine wants your photos and short stories',
        description: 'Up to 1,000 words, or five pictures. We print 200 copies and leave them around campus. Email is on the poster outside the Guild office.',
        category: 'Creative & Arts',
        tags: ['magazine', 'writing'],
        upvotes: 9,
        interval: '2 days',
        meta: { author_name: 'Mei Fong', author_role: 'Student' }
      },
      {
        title: 'Open mic at Bush Court, every second Thursday',
        description: 'Lunchtime, on the grass. We bring a small amp and one guitar people can borrow. Last time someone read out their lab report and it went down well.',
        category: 'Creative & Arts',
        tags: ['music'],
        upvotes: 19,
        interval: '10 days',
        meta: { author_name: 'Music Club', author_role: 'Student' }
      },
      {
        title: 'Trivia night teams',
        description: 'Tables of five. If you do not have a team, come anyway and we will put you with people. Entry is free, first prize is a bookshop voucher.',
        category: 'Events & Social',
        tags: ['trivia'],
        upvotes: 14,
        interval: '8 days',
        meta: { author_name: 'Daniel Yeo', author_role: 'Student' }
      },
      {
        title: 'Found: grey water bottle in Computing Lab 1.004',
        description: 'Has a sticker of a frog on it. Handed in at the Level 1 desk in Boola Katitjin.',
        category: 'Lost & Found',
        tags: ['found'],
        upvotes: 6,
        interval: '7 hours',
        meta: { author_name: 'Aisyah Hassan', author_role: 'Student' }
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
           VALUES ($1, $2, $3, $4, $5, 'publish', 0, $6, NOW() - $7::INTERVAL, NOW() - $7::INTERVAL)`,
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
  seedMerchandiseData,
  seedUsersData
};
