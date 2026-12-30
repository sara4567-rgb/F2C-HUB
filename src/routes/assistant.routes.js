// Multilingual AI Assistant endpoint (AR / EN / FR) with live SQLite catalog recommendations
// Uses Gemini API automatically if GEMINI_API_KEY is configured, otherwise runs smart local guidance
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../../db/database');
const { cleanText } = require('../middleware/validate');

const router = express.Router();

const assistantLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many assistant messages. Please wait a moment.',
    code: 'errors.rate_limit_assistant'
  }
});

function formatDzd(amount, lang) {
  const num = Math.round(Number(amount) || 0).toLocaleString('en-US');
  if (lang === 'ar') return `${num} د.ج`;
  if (lang === 'fr') return `${num} DA`;
  return `${num} DZD`;
}

function detectCategoryFromQuery(text) {
  const lower = text.toLowerCase();
  if (/(موقع|تطوير|برمجة|ويب|صفحة|تطبيق|سيرفر|web|site|node|express|html|css|js|développement|application|api|sql)/i.test(lower)) {
    return 'web_dev';
  }
  if (/(واجهة|تجربة|مستخدم|نموذج|ui|ux|figma|prototype|dashboard|maquette|لوحة)/i.test(lower)) {
    return 'ui_ux';
  }
  if (/(شعار|لوغو|هوية|براند|ألوان|logo|brand|branding|identité|تصميم)/i.test(lower)) {
    return 'branding';
  }
  if (/(فيديو|موشن|أنيميشن|حركة|gif|video|motion|animation|vidéo)/i.test(lower)) {
    return 'video_motion';
  }
  if (/(كتابة|محتوى|نصوص|مقال|ترجمة|copy|writing|rédaction|content|microcopy)/i.test(lower)) {
    return 'writing_content';
  }
  if (/(تسويق|سيو|بحث|إشهار|seo|marketing|performance|lighthouse|analytics|أداء)/i.test(lower)) {
    return 'marketing_seo';
  }
  return null;
}

function getTopServices(category, limit = 3) {
  if (category) {
    return db
      .prepare(
        `SELECT s.id, s.title, s.title_ar, s.title_fr, s.price, s.delivery_days, s.category, u.name AS freelancer_name
         FROM services s
         JOIN users u ON u.id = s.freelancer_id
         WHERE u.is_blocked = 0 AND s.category = ?
         ORDER BY u.freelancer_level DESC, s.price ASC
         LIMIT ?`
      )
      .all(category, limit);
  }
  return db
    .prepare(
      `SELECT s.id, s.title, s.title_ar, s.title_fr, s.price, s.delivery_days, s.category, u.name AS freelancer_name
       FROM services s
       JOIN users u ON u.id = s.freelancer_id
       WHERE u.is_blocked = 0
       ORDER BY u.freelancer_level DESC, s.created_at DESC, s.id DESC
       LIMIT ?`
    )
    .all(limit);
}

function toSuggestionLinks(services, lang) {
  return services.map((s) => ({
    title: lang === 'ar' && s.title_ar ? s.title_ar : lang === 'fr' && s.title_fr ? s.title_fr : s.title,
    url: `/service.html?id=${encodeURIComponent(s.id)}`,
    meta:
      lang === 'ar'
        ? `${formatDzd(s.price, lang)} · ${s.freelancer_name} · ${s.delivery_days} أيام`
        : lang === 'fr'
        ? `${formatDzd(s.price, lang)} · ${s.freelancer_name} · ${s.delivery_days} j`
        : `${formatDzd(s.price, lang)} · ${s.freelancer_name} · ${s.delivery_days} days`
  }));
}

function buildLocalReply(message, lang) {
  const lower = message.toLowerCase();

  // Payment / Edahabia / DZD intent
  if (/(ذهب|ذهبية|دينار|دفع|بريدي|سعر|بطاقة|edahabia|baridi|dzd|da|pay|paiement|prix|price|card|carte|satim|chargily)/i.test(lower)) {
    const reply =
      lang === 'ar'
        ? 'جميع الأسعار في F2C HUB معروضة بالدينار الجزائري (د.ج).\nلطلب أي خدمة:\n1. افتح صفحة الخدمة واختر البطاقة الذهبية أو بريدي موب.\n2. يبقى المبلغ محفوظاً ومحمياً في ضمان المنصة (Escrow) حتى يؤكد الطرفان:\n   • المستقل يضغط «تم تسليم الطلبية»\n   • الزبون يضغط «تم استلام الطلبية»\n3. عندها يُحوَّل 97% إلى محفظة المستقل وتُقتطع عمولة شفافة 3% لحساب صاحب المنصة.'
        : lang === 'fr'
        ? 'Tous les prix sur F2C HUB sont en Dinar algérien (DA).\n1. Choisissez la carte Edahabia ou BaridiMob.\n2. L\'argent reste protégé en séquestre (Escrow) jusqu\'à la double confirmation (livraison par le freelance + réception par le client).\n3. 97% vont au freelance et 3% de commission transparente vont à la plateforme.'
        : 'All prices on F2C HUB are in Algerian Dinar (DZD).\n1. Choose Edahabia card or BaridiMob.\n2. Funds stay protected in platform escrow until BOTH parties confirm (freelancer delivers + client receives).\n3. 97% goes to the freelancer wallet and a transparent 3% fee goes to the platform owner.';
    return {
      reply,
      suggestions: [{ title: lang === 'ar' ? 'تصفح الخدمات والأسعار بالدينار' : lang === 'fr' ? 'Parcourir les services en DA' : 'Browse services in DZD', url: '/search.html' }]
    };
  }

  // Become freelancer / signup intent
  if (/(مستقل|سجل|تسجيل|حساب|نشر|أعمل|عمل|freelanc|signup|register|inscri|compte|publish|vendre|sell)/i.test(lower)) {
    const reply =
      lang === 'ar'
        ? 'للانضمام كمستقل في F2C HUB:\n1. اضغط على "حساب جديد" واختر نوع الحساب "مستقل".\n2. من لوحة التحكم، أضف عنوان الخدمة، التصنيف، المهارات، والسعر بالدينار الجزائري.\n3. ستصلك رسائل العملاء وطلبات البطاقة الذهبية مباشرة في لوحة التحكم!'
        : lang === 'fr'
        ? 'Pour devenir freelance sur F2C HUB :\n1. Créez un compte en choisissant le rôle « Freelance ».\n2. Dans votre tableau de bord, publiez votre service avec le prix en DA.\n3. Recevez les messages clients et les commandes Edahabia directement.'
        : 'To join as a freelancer on F2C HUB:\n1. Click Sign up and choose "Freelancer".\n2. Publish your service from the Dashboard with pricing in DZD.\n3. Receive client inquiries and Edahabia orders directly in your workspace!';
    return {
      reply,
      suggestions: [{ title: lang === 'ar' ? 'إنشاء حساب مستقل الآن' : lang === 'fr' ? 'Créer un compte freelance' : 'Create a freelancer account', url: '/signup.html' }]
    };
  }

  // Security intent
  if (/(حماية|أمان|آمن|تشفير|خصوصية|ثغرة|security|secure|sécurité|csrf|csp|bcrypt|xss|sql|cvv)/i.test(lower)) {
    const reply =
      lang === 'ar'
        ? 'منصة F2C HUB محمية بعدة طبقات أمنية:\n• ترويسات أمان Helmet مع سياسة CSP صارمة لمنع XSS.\n• حماية CSRF برموز مزامنة مشفرة لكل طلب.\n• تشفير كلمات المرور بخوارزمية bcrypt (12 جولة).\n• استعلامات SQLite محمية ضد SQL Injection.\n• تحديد معدل الطلبات (Rate Limiting) للحسابات والرسائل والطلبات.\n• عدم حفظ أي أرقام بطاقات بنكية أو رموز CVV إطلاقاً.'
        : lang === 'fr'
        ? 'F2C HUB intègre plusieurs protections de sécurité :\n• En-têtes Helmet + CSP stricte anti-XSS.\n• Protection CSRF sur toutes les requêtes modifiantes.\n• Mots de passe hachés avec bcrypt (12 tours).\n• Requêtes SQLite paramétrées anti-injection SQL.\n• Limitation de débit (Rate Limiting) et aucun stockage de carte/CVV.'
        : 'F2C HUB uses defense-in-depth security:\n• Helmet headers + strict CSP against XSS.\n• Synchronizer-token CSRF protection on state-changing API calls.\n• bcrypt password hashing (12 rounds).\n• Parameterized SQLite queries against SQL injection.\n• Rate limiting across auth, messages, orders, and assistant.\n• Zero storage of card numbers, expiry dates, or CVV codes.';
    return { reply, suggestions: [] };
  }

  // Service search / category intent
  const detectedCat = detectCategoryFromQuery(message);
  if (detectedCat || /(خدم|أبحث|بحث|مشروع|service|search|find|cherche|trouver|projet|project)/i.test(lower)) {
    const matched = getTopServices(detectedCat, 3);
    const reply =
      lang === 'ar'
        ? detectedCat
          ? 'إليك أبرز الخدمات المتوفرة حالياً في هذا التصنيف بالدينار الجزائري:'
          : 'هذه أحدث الخدمات المنشورة على F2C HUB. يمكنك فتح أي خدمة مباشرة أو الانتقال لصفحة البحث للتصفية:'
        : lang === 'fr'
        ? detectedCat
          ? 'Voici les meilleurs services disponibles dans cette catégorie (en DA) :'
          : 'Voici les derniers services disponibles sur F2C HUB :'
        : detectedCat
        ? 'Here are matching services available right now (in DZD):'
        : 'Here are the latest services on F2C HUB. Open one directly or filter on Search:';

    const suggestions = toSuggestionLinks(matched, lang);
    suggestions.push({
      title: lang === 'ar' ? 'فتح صفحة البحث الكامل' : lang === 'fr' ? 'Ouvrir la recherche complète' : 'Open full search',
      url: detectedCat ? `/search.html?category=${encodeURIComponent(detectedCat)}` : '/search.html'
    });
    return { reply, suggestions };
  }

  // Greeting / default fallback
  const top = getTopServices(null, 2);
  const reply =
    lang === 'ar'
      ? 'أهلاً بك في F2C HUB! يمكنك أن تسألني عن:\n• البحث عن خدمة (مثل: تطوير موقع، شعار، تصميم UI/UX، SEO)\n• الدفع بالدينار الجزائري وبالبطاقة الذهبية وبريدي موب\n• كيفية التسجيل كمستقل ونشر خدماتك\n• معايير الحماية والأمان في الموقع'
      : lang === 'fr'
      ? 'Bonjour et bienvenue sur F2C HUB ! Vous pouvez me demander :\n• Trouver un service (site web, logo, UI/UX, SEO)\n• Payer en DA avec la carte Edahabia ou BaridiMob\n• Devenir freelance et publier vos services\n• Les mesures de sécurité du site'
      : 'Welcome to F2C HUB! You can ask me about:\n• Finding a service (web dev, logo, UI/UX, motion, SEO)\n• Paying in DZD with Edahabia or BaridiMob\n• Becoming a freelancer\n• Platform security protections';
  return { reply, suggestions: toSuggestionLinks(top, lang) };
}

async function tryGeminiReply(message, lang) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const catalog = getTopServices(null, 8)
    .map((s) => `- [id:${s.id}] ${s.title} (${s.category}) — ${s.price} DZD, ${s.delivery_days} days, by ${s.freelancer_name}`)
    .join('\n');

  const sysPrompt = `You are the helpful AI guide for F2C HUB, an Algerian freelance marketplace priced in DZD (Algerian Dinar) supporting Edahabia and BaridiMob order requests (never collects card numbers/CVV).
Reply concisely in language code "${lang}" (ar = Arabic, fr = French, en = English).
Available services:\n${catalog}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            { role: 'user', parts: [{ text: `${sysPrompt}\n\nUser: ${message}` }] }
          ],
          generationConfig: { maxOutputTokens: 320, temperature: 0.4 }
        })
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof replyText === 'string' && replyText.trim() ? replyText.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

router.post('/assistant', assistantLimiter, async (req, res) => {
  const message = cleanText(req.body?.message || '', 400);
  const rawLang = cleanText(req.body?.lang || 'ar', 5).toLowerCase();
  const lang = ['ar', 'en', 'fr'].includes(rawLang) ? rawLang : 'ar';

  if (!message) {
    return res.status(400).json({
      error: 'Please enter a message for the assistant.',
      code: 'errors.assistant_empty'
    });
  }

  const local = buildLocalReply(message, lang);
  const aiText = await tryGeminiReply(message, lang);

  return res.json({
    reply: aiText || local.reply,
    suggestions: local.suggestions,
    mode: aiText ? 'gemini' : 'builtin'
  });
});

module.exports = router;
