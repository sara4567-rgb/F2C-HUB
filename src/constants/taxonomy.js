// Canonical category and skill keys stored in SQLite (translated in the UI via locale JSON files)
const ALLOWED_CATEGORIES = [
  'web_dev',
  'ui_ux',
  'branding',
  'video_motion',
  'writing_content',
  'marketing_seo'
];

const ALLOWED_SKILLS = [
  'html',
  'css',
  'javascript',
  'vanilla_js',
  'nodejs',
  'express',
  'sqlite',
  'react',
  'typescript',
  'rest_api',
  'security',
  'authentication',
  'ui_design',
  'figma',
  'wireframing',
  'prototyping',
  'design_systems',
  'logo_design',
  'branding',
  'typography',
  'color_systems',
  'accessibility',
  'motion_graphics',
  'gif_animation',
  'css_motion',
  'illustration',
  'ux_writing',
  'copywriting',
  'landing_pages',
  'product_messaging',
  'seo',
  'performance',
  'analytics'
];

// Maps legacy human-readable labels (from earlier seed/data) to canonical keys
const LEGACY_CATEGORY_MAP = {
  'Web Development': 'web_dev',
  'UI/UX Design': 'ui_ux',
  'Design & Branding': 'branding',
  'Video & Motion': 'video_motion',
  'Writing & Content': 'writing_content',
  'Marketing & SEO': 'marketing_seo'
};

const LEGACY_SKILL_MAP = {
  html: 'html',
  css: 'css',
  javascript: 'javascript',
  'vanilla js': 'vanilla_js',
  'node.js': 'nodejs',
  nodejs: 'nodejs',
  express: 'express',
  sqlite: 'sqlite',
  react: 'react',
  typescript: 'typescript',
  'rest api': 'rest_api',
  security: 'security',
  authentication: 'authentication',
  'ui design': 'ui_design',
  figma: 'figma',
  wireframing: 'wireframing',
  prototyping: 'prototyping',
  'design systems': 'design_systems',
  'logo design': 'logo_design',
  branding: 'branding',
  typography: 'typography',
  'color systems': 'color_systems',
  accessibility: 'accessibility',
  'motion graphics': 'motion_graphics',
  'gif animation': 'gif_animation',
  'css motion': 'css_motion',
  illustration: 'illustration',
  'ux writing': 'ux_writing',
  copywriting: 'copywriting',
  'landing pages': 'landing_pages',
  'product messaging': 'product_messaging',
  seo: 'seo',
  performance: 'performance',
  analytics: 'analytics'
};

function normalizeSkillToken(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) return null;
  if (ALLOWED_SKILLS.includes(cleaned)) return cleaned;
  return LEGACY_SKILL_MAP[cleaned] || null;
}

function normalizeCategoryKey(raw) {
  const cleaned = String(raw || '').trim();
  if (ALLOWED_CATEGORIES.includes(cleaned)) return cleaned;
  return LEGACY_CATEGORY_MAP[cleaned] || null;
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_SKILLS,
  LEGACY_CATEGORY_MAP,
  LEGACY_SKILL_MAP,
  normalizeSkillToken,
  normalizeCategoryKey
};
