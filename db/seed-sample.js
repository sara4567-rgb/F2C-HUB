// Seed script adding realistic sample freelancers, clients, services, and messages for testing
const path = require('node:path');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const db = require('./database');
const { SAMPLE_SERVICE_TRANSLATIONS } = require('../src/constants/sample-translations');

const BCRYPT_ROUNDS = 10;

async function seedSampleData() {
  const demoPassword = 'DemoUser123!';
  const passwordHash = await bcrypt.hash(demoPassword, BCRYPT_ROUNDS);

  const sampleUsers = [
    {
      name: 'Nadia Mansouri',
      email: 'nadia@freelance.test',
      role: 'freelancer',
      bio: 'Senior UI/UX & brand designer crafting clean responsive interfaces and design systems.'
    },
    {
      name: 'Karim Benali',
      email: 'karim@freelance.test',
      role: 'freelancer',
      bio: 'Full-stack Node.js & SQLite developer building fast, secure web applications.'
    },
    {
      name: 'Yasmine Haddad',
      email: 'yasmine@freelance.test',
      role: 'freelancer',
      bio: 'Motion designer & frontend specialist focused on accessible, responsive landing pages.'
    },
    {
      name: 'Omar Ziani',
      email: 'omar@client.test',
      role: 'client',
      bio: 'Startup founder looking for vetted product design and web engineering.'
    },
    {
      name: 'Salma Khelifi',
      email: 'salma@client.test',
      role: 'client',
      bio: 'E-commerce owner scaling digital storefronts and content campaigns.'
    }
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, bio)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, bio = excluded.bio
  `);

  for (const user of sampleUsers) {
    insertUser.run(user.name, user.email, passwordHash, user.role, user.bio);
  }

  const getUserId = db.prepare('SELECT id FROM users WHERE email = ?');
  const nadiaId = getUserId.get('nadia@freelance.test').id;
  const karimId = getUserId.get('karim@freelance.test').id;
  const yasmineId = getUserId.get('yasmine@freelance.test').id;
  const omarId = getUserId.get('omar@client.test').id;
  const salmaId = getUserId.get('salma@client.test').id;

  // Only insert sample services if table is empty so user edits are preserved on re-seed
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM services').get();
  if (count === 0) {
    const sampleServices = [
      {
        freelancerId: karimId,
        title: 'Responsive HTML, CSS & Express Web App',
        description:
          'I will build a clean, fast, and security-hardened web application with responsive layouts, REST API routes, and SQLite database storage tailored to your business workflow.',
        category: 'web_dev',
        skills: 'html, css, javascript, nodejs, express, sqlite',
        price: 25000,
        deliveryDays: 5
      },
      {
        freelancerId: nadiaId,
        title: 'Modern Brand Identity & Logo Design System',
        description:
          'Complete brand package including an original vector logo, cohesive color palette, typography pairing, and social/web usage guidelines delivered cleanly.',
        category: 'branding',
        skills: 'logo_design, branding, typography, figma, color_systems',
        price: 18000,
        deliveryDays: 4
      },
      {
        freelancerId: yasmineId,
        title: 'High-Converting SaaS Landing Page UI & Code',
        description:
          'Accessible, mobile-first landing page built in semantic HTML and modern CSS with keyboard-friendly navigation, crisp animations, and reduced-motion fallbacks.',
        category: 'web_dev',
        skills: 'html, css, accessibility, ui_design, vanilla_js',
        price: 16000,
        deliveryDays: 3
      },
      {
        freelancerId: nadiaId,
        title: 'Mobile & Web Dashboard UI/UX Prototype',
        description:
          'User-centered wireframe and polished interactive prototype for your SaaS product or marketplace dashboard with clear hierarchy and responsive breakpoints.',
        category: 'ui_ux',
        skills: 'figma, wireframing, ui_design, prototyping, design_systems',
        price: 30000,
        deliveryDays: 6
      },
      {
        freelancerId: karimId,
        title: 'Node.js API Security Audit & Hardening',
        description:
          'Full review and fix of authentication, bcrypt hashing, CSRF tokens, XSS prevention, Helmet headers, rate limiting, and SQLite parameterized queries.',
        category: 'web_dev',
        skills: 'nodejs, express, security, sqlite, authentication',
        price: 20000,
        deliveryDays: 2
      },
      {
        freelancerId: yasmineId,
        title: 'Animated Product Hero GIF & Micro-Interactions',
        description:
          'Bespoke lightweight animated hero visual with a matching high-res still fallback for reduced-motion accessibility compliance.',
        category: 'video_motion',
        skills: 'motion_graphics, gif_animation, css_motion, illustration',
        price: 12000,
        deliveryDays: 3
      },
      {
        freelancerId: nadiaId,
        title: 'Technical Product Copywriting & UX Microcopy',
        description:
          'Clear, persuasive landing page headlines, onboarding flows, and helpful error messages written for clarity and user trust.',
        category: 'writing_content',
        skills: 'ux_writing, copywriting, landing_pages, product_messaging',
        price: 9500,
        deliveryDays: 2
      },
      {
        freelancerId: karimId,
        title: 'SEO & Core Web Vitals Performance Optimization',
        description:
          'Audit and optimize images, CSS delivery, semantic tags, and server caching so your site scores 95+ on Lighthouse performance and accessibility.',
        category: 'marketing_seo',
        skills: 'seo, performance, accessibility, html, analytics',
        price: 14500,
        deliveryDays: 4
      }
    ];

    const insertService = db.prepare(`
      INSERT INTO services (freelancer_id, title, description, category, skills, price, delivery_days)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of sampleServices) {
      insertService.run(s.freelancerId, s.title, s.description, s.category, s.skills, s.price, s.deliveryDays);
    }

    const firstKarimService = db.prepare('SELECT id FROM services WHERE freelancer_id = ? LIMIT 1').get(karimId);
    const firstNadiaService = db.prepare('SELECT id FROM services WHERE freelancer_id = ? LIMIT 1').get(nadiaId);

    const insertMessage = db.prepare(`
      INSERT INTO messages (service_id, freelancer_id, sender_user_id, sender_name, sender_email, body)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    if (firstKarimService) {
      insertMessage.run(
        firstKarimService.id,
        karimId,
        omarId,
        'Omar Ziani',
        'omar@client.test',
        'Hi Karim, we need an Express + SQLite portal for our local team with clean role permissions. Are you available this week?'
      );
    }
    if (firstNadiaService) {
      insertMessage.run(
        firstNadiaService.id,
        nadiaId,
        salmaId,
        'Salma Khelifi',
        'salma@client.test',
        'Hello Nadia! Loved your typography style. Can you refresh our boutique store logo and color system?'
      );
    }
    console.log('Sample services and messages inserted.');
  } else {
    console.log('Sample services already present; skipped duplicate insertion.');
  }

  const updTrans = db.prepare(`
    UPDATE services
    SET title_ar = CASE WHEN title_ar = '' THEN ? ELSE title_ar END,
        description_ar = CASE WHEN description_ar = '' THEN ? ELSE description_ar END,
        title_fr = CASE WHEN title_fr = '' THEN ? ELSE title_fr END,
        description_fr = CASE WHEN description_fr = '' THEN ? ELSE description_fr END
    WHERE title = ?
  `);
  for (const t of SAMPLE_SERVICE_TRANSLATIONS) {
    updTrans.run(t.title_ar, t.description_ar, t.title_fr, t.description_fr, t.matchTitle);
  }
  db.prepare("UPDATE users SET freelancer_level = 3, xp_points = 240, tests_passed = 2 WHERE email = 'karim@freelance.test' AND xp_points = 0").run();
  db.prepare("UPDATE users SET freelancer_level = 2, xp_points = 120, tests_passed = 1 WHERE email = 'nadia@freelance.test' AND xp_points = 0").run();

  console.log('Sample accounts ready (password for all demo accounts: DemoUser123!):');
  console.log('  Freelancers: nadia@freelance.test, karim@freelance.test, yasmine@freelance.test');
  console.log('  Clients:     omar@client.test, salma@client.test');
}

seedSampleData().catch((err) => {
  console.error('Failed to seed sample data:', err);
  process.exit(1);
});
