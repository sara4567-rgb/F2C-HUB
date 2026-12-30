// Services API: server-side key-based search/filter/sort/pagination + freelancer-owned CRUD
const express = require('express');
const db = require('../../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  ALLOWED_CATEGORIES,
  ALLOWED_SKILLS,
  normalizeCategoryKey,
  normalizeSkillToken
} = require('../constants/taxonomy');
const { cleanText, parsePositiveInt, validateService } = require('../middleware/validate');

const router = express.Router();

function escapeLike(str) {
  return str.replace(/[\\%_]/g, '\\$&');
}

// Map common Arabic/French search keywords to canonical taxonomy terms so multilingual searches match results
const MULTILINGUAL_SEARCH_ALIASES = [
  { re: /(موقع|مواقع|ويب|تطوير|برمجة|تطبيق|مشروع إلكتروني|متجر إلكتروني|site web|développement|application)/i, token: 'web_dev' },
  { re: /(واجهة|واجهات|تجربة مستخدم|نموذج|تخطيط|maquette|prototypage)/i, token: 'ui_ux' },
  { re: /(شعار|شعارات|لوغو|هوية|تصميم|براند|identité|marque)/i, token: 'branding' },
  { re: /(فيديو|موشن|تحريك|أنيميشن|vidéo|animation)/i, token: 'video_motion' },
  { re: /(كتابة|محتوى|نصوص|مقال|تدوين|rédaction|contenu)/i, token: 'writing_content' },
  { re: /(تسويق|سيو|تحسين محركات البحث|أداء|سرعة)/i, token: 'marketing_seo' },
  { re: /(حماية|أمان|أمن|sécurité)/i, token: 'security' }
];

function resolveSearchAlias(query) {
  for (const entry of MULTILINGUAL_SEARCH_ALIASES) {
    if (entry.re.test(query)) return entry.token;
  }
  return null;
}

// Public search endpoint with server-side filtering, sorting, and pagination
router.get('/services', (req, res) => {
  const q = cleanText(req.query.q || '', 100);
  const rawCategory = cleanText(req.query.category || '', 60);
  const category = rawCategory ? normalizeCategoryKey(rawCategory) : null;
  const rawSkill = cleanText(req.query.skill || '', 60);
  const minPrice = req.query.minPrice ? parsePositiveInt(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? parsePositiveInt(req.query.maxPrice) : null;
  const maxDelivery = req.query.maxDelivery ? parsePositiveInt(req.query.maxDelivery) : null;
  const sort = cleanText(req.query.sort || 'newest', 20);

  const page = parsePositiveInt(req.query.page) || 1;
  const rawLimit = parsePositiveInt(req.query.limit) || 6;
  const limit = Math.min(Math.max(rawLimit, 1), 24);

  const whereClauses = ['u.is_blocked = 0'];
  const params = [];

  if (q) {
    const pattern = `%${escapeLike(q.toLowerCase())}%`;
    const aliasToken = resolveSearchAlias(q);
    if (aliasToken) {
      const aliasPattern = `%${escapeLike(aliasToken)}%`;
      whereClauses.push(
        "(LOWER(s.title) LIKE ? ESCAPE '\\' OR LOWER(s.title_ar) LIKE ? ESCAPE '\\' OR LOWER(s.title_fr) LIKE ? ESCAPE '\\' OR LOWER(s.description) LIKE ? ESCAPE '\\' OR LOWER(s.description_ar) LIKE ? ESCAPE '\\' OR LOWER(s.description_fr) LIKE ? ESCAPE '\\' OR LOWER(s.skills) LIKE ? ESCAPE '\\' OR LOWER(s.category) LIKE ? ESCAPE '\\' OR LOWER(u.name) LIKE ? ESCAPE '\\' OR LOWER(s.category) LIKE ? ESCAPE '\\' OR LOWER(s.skills) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, aliasPattern, aliasPattern);
    } else {
      whereClauses.push(
        "(LOWER(s.title) LIKE ? ESCAPE '\\' OR LOWER(s.title_ar) LIKE ? ESCAPE '\\' OR LOWER(s.title_fr) LIKE ? ESCAPE '\\' OR LOWER(s.description) LIKE ? ESCAPE '\\' OR LOWER(s.description_ar) LIKE ? ESCAPE '\\' OR LOWER(s.description_fr) LIKE ? ESCAPE '\\' OR LOWER(s.skills) LIKE ? ESCAPE '\\' OR LOWER(s.category) LIKE ? ESCAPE '\\' OR LOWER(u.name) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
  }

  if (rawCategory) {
    if (category) {
      whereClauses.push('s.category = ?');
      params.push(category);
    } else {
      // Unknown category key intentionally yields 0 results
      whereClauses.push('1 = 0');
    }
  }

  if (rawSkill) {
    const skillKey = normalizeSkillToken(rawSkill);
    if (skillKey) {
      whereClauses.push("(', ' || LOWER(s.skills) || ', ') LIKE ? ESCAPE '\\'");
      params.push(`%, ${escapeLike(skillKey)}, %`);
    } else {
      whereClauses.push("LOWER(s.skills) LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(rawSkill.toLowerCase())}%`);
    }
  }

  if (minPrice !== null) {
    whereClauses.push('s.price >= ?');
    params.push(minPrice);
  }

  if (maxPrice !== null) {
    whereClauses.push('s.price <= ?');
    params.push(maxPrice);
  }

  if (maxDelivery !== null) {
    whereClauses.push('s.delivery_days <= ?');
    params.push(maxDelivery);
  }

  const whereSql = whereClauses.join(' AND ');

  // Default ranking boosts freelancers who pass skill tests & reach higher levels!
  let orderSql = 'u.freelancer_level DESC, u.xp_points DESC, s.created_at DESC, s.id DESC';
  if (sort === 'price_asc') orderSql = 's.price ASC, u.freelancer_level DESC';
  else if (sort === 'price_desc') orderSql = 's.price DESC, u.freelancer_level DESC';
  else if (sort === 'fastest') orderSql = 's.delivery_days ASC, u.freelancer_level DESC, s.price ASC';

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       WHERE ${whereSql}`
    )
    .get(...params);

  const total = countRow.total;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const safeOffset = (safePage - 1) * limit;

  const services = db
    .prepare(
      `SELECT s.id, s.freelancer_id, s.title, s.description,
              s.title_ar, s.title_fr, s.description_ar, s.description_fr,
              s.category, s.skills, s.price, s.delivery_days, s.created_at, s.updated_at,
              u.name AS freelancer_name, u.bio AS freelancer_bio,
              u.freelancer_level, u.xp_points, u.tests_passed
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, safeOffset);

  res.json({
    services,
    categories: ALLOWED_CATEGORIES,
    skills: ALLOWED_SKILLS,
    meta: {
      total,
      page: safePage,
      limit,
      totalPages
    }
  });
});

// Freelancer's own services list
router.get('/services/mine', requireAuth, requireRole('freelancer'), (req, res) => {
  const services = db
    .prepare(
      `SELECT id, freelancer_id, title, description, category, skills, price, delivery_days, created_at, updated_at
       FROM services
       WHERE freelancer_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(req.user.id);

  res.json({ services, categories: ALLOWED_CATEGORIES, skills: ALLOWED_SKILLS });
});

// Single service details
router.get('/services/:id', (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid service ID.', code: 'errors.service_id_invalid' });
  }

  const service = db
    .prepare(
      `SELECT s.id, s.freelancer_id, s.title, s.description,
              s.title_ar, s.title_fr, s.description_ar, s.description_fr,
              s.category, s.skills, s.price, s.delivery_days, s.created_at, s.updated_at,
              u.name AS freelancer_name, u.bio AS freelancer_bio,
              u.freelancer_level, u.xp_points, u.tests_passed,
              u.created_at AS freelancer_since, u.is_blocked
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       WHERE s.id = ?`
    )
    .get(id);

  if (!service || (service.is_blocked === 1 && req.user?.role !== 'admin')) {
    return res.status(404).json({ error: 'Service not found.', code: 'errors.service_not_found' });
  }

  const { is_blocked: _ignored, ...safeService } = service;
  return res.json({ service: safeService });
});

// Create a new service (freelancers only)
router.post('/services', requireAuth, requireRole('freelancer'), (req, res) => {
  const { error, code, data } = validateService(req.body);
  if (error) {
    return res.status(400).json({ error, code });
  }

  const result = db
    .prepare(
      `INSERT INTO services (freelancer_id, title, description, category, skills, price, delivery_days)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      data.title,
      data.description,
      data.category,
      data.skills,
      data.price,
      data.deliveryDays
    );

  const created = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(result.lastInsertRowid));
  return res.status(201).json({ service: created, code: 'messages.service_created' });
});

// Update an existing service (owner freelancer only)
router.put('/services/:id', requireAuth, requireRole('freelancer'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid service ID.', code: 'errors.service_id_invalid' });
  }

  const existing = db.prepare('SELECT id, freelancer_id FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.', code: 'errors.service_not_found' });
  }
  if (existing.freelancer_id !== req.user.id) {
    return res.status(403).json({
      error: 'You can only edit your own services.',
      code: 'errors.service_edit_forbidden'
    });
  }

  const { error, code, data } = validateService(req.body);
  if (error) {
    return res.status(400).json({ error, code });
  }

  db.prepare(
    `UPDATE services
     SET title = ?, description = ?, category = ?, skills = ?, price = ?, delivery_days = ?, updated_at = datetime('now')
     WHERE id = ? AND freelancer_id = ?`
  ).run(
    data.title,
    data.description,
    data.category,
    data.skills,
    data.price,
    data.deliveryDays,
    id,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  return res.json({ service: updated, code: 'messages.service_updated' });
});

// Delete a service (owner freelancer only)
router.delete('/services/:id', requireAuth, requireRole('freelancer'), (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid service ID.', code: 'errors.service_id_invalid' });
  }

  const existing = db.prepare('SELECT id, freelancer_id FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Service not found.', code: 'errors.service_not_found' });
  }
  if (existing.freelancer_id !== req.user.id) {
    return res.status(403).json({
      error: 'You can only delete your own services.',
      code: 'errors.service_delete_forbidden'
    });
  }

  db.prepare('DELETE FROM services WHERE id = ? AND freelancer_id = ?').run(id, req.user.id);
  return res.json({ message: 'Service deleted successfully.', code: 'messages.service_deleted' });
});

module.exports = router;
