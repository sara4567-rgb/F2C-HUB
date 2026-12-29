// Server-side input validation and normalization helpers with i18n error codes
const {
  ALLOWED_CATEGORIES,
  ALLOWED_SKILLS,
  normalizeCategoryKey,
  normalizeSkillToken
} = require('../constants/taxonomy');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function validateSignup(body) {
  const name = cleanText(body?.name, 80);
  const email = cleanText(body?.email, 120).toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  const role = cleanText(body?.role, 20).toLowerCase();
  const bio = cleanText(body?.bio || '', 300);

  if (name.length < 2) return { error: 'Name must be at least 2 characters.', code: 'errors.name_min' };
  if (!EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.', code: 'errors.email_invalid' };
  if (password.length < 8 || password.length > 72) {
    return { error: 'Password must be between 8 and 72 characters.', code: 'errors.password_length' };
  }
  // Security: strictly allow only 'client' or 'freelancer' on public signup (never 'admin')
  if (role !== 'client' && role !== 'freelancer') {
    return { error: 'Account type must be either client or freelancer.', code: 'errors.role_invalid' };
  }

  return { data: { name, email, password, role, bio } };
}

function validateLogin(body) {
  const email = cleanText(body?.email, 120).toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.', code: 'errors.email_invalid' };
  if (!password) return { error: 'Password is required.', code: 'errors.password_required' };

  return { data: { email, password } };
}

function validateService(body) {
  const title = cleanText(body?.title, 100);
  const description = cleanText(body?.description, 2000);
  const category = normalizeCategoryKey(cleanText(body?.category, 60));
  const price = parsePositiveInt(body?.price);
  const deliveryDays = parsePositiveInt(body?.delivery_days);

  if (title.length < 5) return { error: 'Service title must be at least 5 characters.', code: 'errors.title_min' };
  if (description.length < 20) return { error: 'Description must be at least 20 characters.', code: 'errors.description_min' };
  if (!category) {
    return { error: 'Please select a valid category.', code: 'errors.category_invalid' };
  }

  // Accept either an array of skill keys or a comma-separated string
  const rawList = Array.isArray(body?.skills)
    ? body.skills
    : cleanText(body?.skills, 300).split(',');

  const skillKeys = [];
  for (const item of rawList) {
    const key = normalizeSkillToken(item);
    if (key && !skillKeys.includes(key)) {
      skillKeys.push(key);
    }
    if (skillKeys.length >= 8) break;
  }

  if (skillKeys.length === 0) {
    return { error: 'Please select at least one valid skill.', code: 'errors.skills_required' };
  }
  const skills = skillKeys.join(', ');

  if (!price || price < 500 || price > 5000000) {
    return { error: 'Price must be a whole number between 500 and 5,000,000 DZD.', code: 'errors.price_range' };
  }
  if (!deliveryDays || deliveryDays < 1 || deliveryDays > 365) {
    return { error: 'Delivery time must be between 1 and 365 days.', code: 'errors.delivery_range' };
  }

  return { data: { title, description, category, skills, price, deliveryDays } };
}

function validateMessage(body) {
  const serviceId = parsePositiveInt(body?.service_id);
  const senderName = cleanText(body?.sender_name, 80);
  const senderEmail = cleanText(body?.sender_email, 120).toLowerCase();
  const messageBody = cleanText(body?.body, 1500);

  if (!serviceId) return { error: 'Invalid service ID.', code: 'errors.service_id_invalid' };
  if (senderName.length < 2) return { error: 'Your name must be at least 2 characters.', code: 'errors.sender_name_min' };
  if (!EMAIL_RE.test(senderEmail)) return { error: 'Please provide a valid contact email.', code: 'errors.contact_email_invalid' };
  if (messageBody.length < 10) return { error: 'Message must be at least 10 characters.', code: 'errors.message_min' };

  return { data: { serviceId, senderName, senderEmail, body: messageBody } };
}

function validateOrder(body) {
  // Security guardrail: reject any raw payment card data immediately
  const forbiddenFields = ['card_number', 'cardNumber', 'pan', 'cvv', 'cvc', 'pin', 'expiry', 'exp_date'];
  for (const field of forbiddenFields) {
    if (body && Object.prototype.hasOwnProperty.call(body, field) && body[field]) {
      return {
        error: 'For your security, never submit card numbers, expiry dates, or CVV codes.',
        code: 'errors.card_data_forbidden'
      };
    }
  }

  const serviceId = parsePositiveInt(body?.service_id);
  const paymentMethod = cleanText(body?.payment_method || 'edahabia', 20).toLowerCase();
  const buyerName = cleanText(body?.buyer_name, 80);
  const buyerEmail = cleanText(body?.buyer_email, 120).toLowerCase();
  const receiptRef = cleanText(body?.receipt_ref || '', 64);
  const projectNotes = cleanText(body?.project_notes || '', 1000);

  if (!serviceId) return { error: 'Invalid service ID.', code: 'errors.service_id_invalid' };
  if (paymentMethod !== 'edahabia' && paymentMethod !== 'baridimob') {
    return { error: 'Please choose Edahabia or BaridiMob.', code: 'errors.payment_method_invalid' };
  }
  if (buyerName.length < 2) return { error: 'Your name must be at least 2 characters.', code: 'errors.sender_name_min' };
  if (!EMAIL_RE.test(buyerEmail)) return { error: 'Please provide a valid contact email.', code: 'errors.contact_email_invalid' };

  return {
    data: {
      serviceId,
      paymentMethod,
      buyerName,
      buyerEmail,
      receiptRef,
      projectNotes
    }
  };
}

module.exports = {
  ALLOWED_CATEGORIES,
  ALLOWED_SKILLS,
  cleanText,
  parsePositiveInt,
  validateSignup,
  validateLogin,
  validateService,
  validateMessage,
  validateOrder
};
