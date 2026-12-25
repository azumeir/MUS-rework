-- ==============================================================================
-- MUSEngage — Initial Seed Dataset
-- ==============================================================================

-- 1. SEED DEFAULT USERS (Password: Murdoch2025! for all seed accounts)
INSERT INTO users (role, first_name, last_name, email, personal_email, student_id, phone, password_hash)
VALUES
  ('Admin', 'System', 'Admin', 'admin@murdoch.edu.au', 'admin@murdoch.edu.au', '50000001', '+65 8123 0000', '$2a$10$8cIAo1kkPDuWlNOCMj/E6eXCSt5fDRZo778ihc0CX7pgMArZ2xmAS'),
  ('Staff', 'Grace', 'Vance', 'staff@murdoch.edu.au', 'staff@murdoch.edu.au', '44821093', '+65 8123 0002', '$2a$10$8cIAo1kkPDuWlNOCMj/E6eXCSt5fDRZo778ihc0CX7pgMArZ2xmAS'),
  ('Student', 'Alex', 'Mercer', 'student@murdoch.edu.au', 'student.demo@gmail.com', '35465762', '+65 1234 5678', '$2a$10$8cIAo1kkPDuWlNOCMj/E6eXCSt5fDRZo778ihc0CX7pgMArZ2xmAS'),
  ('Guest', 'David', 'Lee', 'guest@murdoch.edu.au', 'guest@murdoch.edu.au', '20000001', '+65 8123 9999', '$2a$10$8cIAo1kkPDuWlNOCMj/E6eXCSt5fDRZo778ihc0CX7pgMArZ2xmAS')
ON CONFLICT (email) DO NOTHING;

-- 2. SEED CAMPUS NEWS
INSERT INTO campus_news (title, summary, body, link, image_url)
SELECT seed.* FROM (VALUES
  ('Welcome to the New Academic Semester', 'Key highlights and campus initiatives launching this month.', 'Classes are back in session with fresh initiatives from student guild and clubs. Check out the innovation labs in Boola Katitjin.', 'https://murdoch.edu.au', '/assets/logo.png'),
  ('Innovation Hub Makerspace Opens', 'A state-of-the-art collaborative space for engineering and design.', 'Prototyping equipment, 3D printers, and XR headsets are now available for all registered Murdoch students.', 'https://murdoch.edu.au', '/assets/dashboardhat.png')
) AS seed (title, summary, body, link, image_url)
WHERE NOT EXISTS (SELECT 1 FROM campus_news existing WHERE existing.title = seed.title);

-- 3. SEED EVENTS
INSERT INTO events (type, title, date, venue, description, image_url)
SELECT seed.* FROM (VALUES
  ('Campus Event', 'Murdoch AI & Innovation Expo', CURRENT_DATE + 12, 'Nexus Theatre & ECL Atrium', 'Experience student robotics showcases, autonomous agent demonstrations, and industry keynote speakers.', '/assets/logo.png'),
  ('Social Event', 'Student Guild Spring Carnival', CURRENT_DATE + 20, 'Bush Court Lawn', 'Live music performances, club food stalls, carnival games, and free university merchandise giveaways.', '/assets/crest.png'),
  ('Competition', 'Cyber Security Hackathon Finals', CURRENT_DATE + 30, 'Library Tech Lab B', 'Top student teams compete to resolve red-team vulnerability simulations for $3,000 in grand prizes.', '/assets/trophy.png')
) AS seed (type, title, date, venue, description, image_url)
WHERE NOT EXISTS (SELECT 1 FROM events existing WHERE existing.title = seed.title);

-- 4. SEED POLLS & OPTIONS
WITH new_polls AS (
  INSERT INTO polls (title, description, expires_at)
  SELECT seed.title, seed.description, NOW() + seed.open_for
  FROM (VALUES
    ('What should be the theme for the next Murdoch Week?', 'Cast your vote to help the Student Guild finalize the campus festival theme.', INTERVAL '14 days'),
    ('Preferred quiet study hours extension during exam periods', 'Library facility management proposal for 24/7 quiet zone operations.', INTERVAL '7 days')
  ) AS seed (title, description, open_for)
  WHERE NOT EXISTS (SELECT 1 FROM polls existing WHERE existing.title = seed.title)
  RETURNING id, title
)
INSERT INTO poll_options (poll_id, label)
SELECT new_polls.id, seed.label
FROM new_polls
JOIN (VALUES
  ('What should be the theme for the next Murdoch Week?', 'Retro 90s Cyber Arcade'),
  ('What should be the theme for the next Murdoch Week?', 'Eco Sustainability & Green Tech'),
  ('What should be the theme for the next Murdoch Week?', 'Interstellar Space Odyssey'),
  ('Preferred quiet study hours extension during exam periods', '24/7 Level 3 Access'),
  ('Preferred quiet study hours extension during exam periods', 'Extend to 2:00 AM Only')
) AS seed (title, label) ON seed.title = new_polls.title;

SELECT SETVAL(PG_GET_SERIAL_SEQUENCE('polls', 'id'), (SELECT MAX(id) FROM polls));

-- 5. SEED MERCHANDISE
INSERT INTO merch_products (name, sku, description, category, price, stock_qty, is_active, is_featured, image_url, sizes)
VALUES
  ('Murdoch Zip Hoodie Black - Mens', 'MU-ZIP-HOODIE-BLACK-23', 'Official Murdoch University heavyweight black full-zip hoodie with white crest lettering.', 'Apparel', 89.95, 45, TRUE, TRUE, '/assets/merch/mens-zip-hoodie-black.webp', ARRAY['XS', 'S', 'M', 'L', 'XL', '2XL']),
  ('Murdoch Ladies Health & Physical Education Polo - Black/Red', 'MU-LADIES-HEALTH-P-60', 'Official Murdoch University performance athletic polo with red contrast side panels.', 'Uniforms & Lab', 39.95, 80, TRUE, TRUE, '/assets/merch/health-physical-education-ladies-polo-black-red.webp', ARRAY['XS', 'S', 'M', 'L', 'XL', '2XL']),
  ('Murdoch 500ml Vacuum Bottle', 'MU-500ML-VACUUM-BOT-1', 'Official Murdoch University double-walled stainless steel vacuum insulated drink bottle (500ml). Keeps cold for 24h, hot for 12h.', 'Accessories', 24.95, 60, TRUE, FALSE, '/assets/merch/varsity-vacuum-bottle-500ml.webp', ARRAY['500ml']),
  ('Murdoch A5 Notebook Red 140pg', 'MU-A5-NOTEBOOK-RED-4', 'Official Murdoch University 140-page ruled hardcover student journal with signature red finish.', 'Stationery', 6.49, 120, TRUE, FALSE, '/assets/merch/a5-notebook-140-pages-red.webp', ARRAY['A5'])
ON CONFLICT (sku) DO NOTHING;

-- 6. SEED STUDENT SPOTLIGHT
INSERT INTO student_spotlights (student_name, major, class_year, achievements, quote, image_url)
SELECT seed.* FROM (VALUES
  ('Elena Rostova', 'Computer Science & AI', '3rd Year', 'Winner of WA Autonomous Drone Challenge, Student Mentor', 'Pushing the boundaries of intelligent systems right here in Western Australia.', '/assets/star.png')
) AS seed (student_name, major, class_year, achievements, quote, image_url)
WHERE NOT EXISTS (SELECT 1 FROM student_spotlights existing WHERE existing.student_name = seed.student_name);

-- 7. SEED REWARD POINTS FOR DEMO STUDENTS
INSERT INTO reward_points (user_id, points)
SELECT id, 450 FROM users WHERE email IN ('student@murdoch.edu.au', 'demo@murdoch.edu.au')
ON CONFLICT (user_id) DO NOTHING;
