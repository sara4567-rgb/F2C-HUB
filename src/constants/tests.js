// Curated skill tests for all 6 service categories in AR / EN / FR (answers stay server-side only)
const SKILL_TESTS = {
  web_dev: {
    category: 'web_dev',
    passScore: 70,
    questions: [
      {
        id: 'w1',
        q: {
          ar: 'ما هي أفضل طريقة لمنع ثغرات حقن قواعد البيانات (SQL Injection) في Node.js؟',
          en: 'What is the best way to prevent SQL Injection in Node.js?',
          fr: 'Quelle est la meilleure façon de prévenir les injections SQL en Node.js ?'
        },
        options: {
          ar: ['استخدام الاستعلامات المُعامَلة (Parameterized Queries)', 'دمج النصوص مباشرة في SQL', 'تخفيض طول النص فقط', 'إخفاء أخطاء المتصفح'],
          en: ['Use parameterized queries', 'Concatenate strings directly into SQL', 'Only limit string length', 'Hide browser errors'],
          fr: ['Utiliser des requêtes paramétrées', 'Concaténer directement dans SQL', 'Limiter seulement la longueur', 'Masquer les erreurs navigateur']
        },
        correct: 0
      },
      {
        id: 'w2',
        q: {
          ar: 'أي رمز حالة HTTP يعني أن المورد غير موجود؟',
          en: 'Which HTTP status code indicates a resource was not found?',
          fr: 'Quel code HTTP indique une ressource introuvable ?'
        },
        options: {
          ar: ['200', '301', '404', '500'],
          en: ['200', '301', '404', '500'],
          fr: ['200', '301', '404', '500']
        },
        correct: 2
      },
      {
        id: 'w3',
        q: {
          ar: 'أي خاصية CSS تساعد في دعم الاتجاهين RTL و LTR تلقائياً؟',
          en: 'Which CSS property supports RTL and LTR layouts automatically?',
          fr: 'Quelle propriété CSS gère automatiquement les mises en page RTL et LTR ?'
        },
        options: {
          ar: ['margin-inline', 'margin-left', 'float-right', 'position-fixed'],
          en: ['margin-inline', 'margin-left', 'float-right', 'position-fixed'],
          fr: ['margin-inline', 'margin-left', 'float-right', 'position-fixed']
        },
        correct: 0
      },
      {
        id: 'w4',
        q: {
          ar: 'لماذا نستخدم textContent بدلاً من innerHTML عند عرض بيانات المستخدم؟',
          en: 'Why prefer textContent over innerHTML when displaying user input?',
          fr: 'Pourquoi préférer textContent à innerHTML pour afficher les saisies utilisateur ?'
        },
        options: {
          ar: ['لتسريع تحميل الصور', 'لمنع ثغرات XSS', 'لتصغير حجم CSS', 'لإضافة ألوان تلقائية'],
          en: ['Faster image loading', 'To prevent XSS vulnerabilities', 'Smaller CSS files', 'Automatic colors'],
          fr: ['Chargement d\'images plus rapide', 'Pour prévenir les failles XSS', 'CSS plus léger', 'Couleurs automatiques']
        },
        correct: 1
      }
    ]
  },
  ui_ux: {
    category: 'ui_ux',
    passScore: 70,
    questions: [
      {
        id: 'u1',
        q: {
          ar: 'ما الهدف الرئيسي من التخطيط المبدئي (Wireframe) قبل التصميم النهائي؟',
          en: 'What is the primary goal of a wireframe before final UI design?',
          fr: 'Quel est l\'objectif principal d\'un wireframe avant le design final ?'
        },
        options: {
          ar: ['تحديد بنية الصفحة وتجربة المستخدم بسرعة', 'اختيار خطوط الطباعة فقط', 'كتابة كود الخادم', 'رفع الموقع للاستضافة'],
          en: ['Define layout structure and user flow quickly', 'Choose print fonts only', 'Write backend code', 'Deploy to hosting'],
          fr: ['Définir la structure et le parcours utilisateur', 'Choisir des polices print', 'Écrire le backend', 'Déployer le site']
        },
        correct: 0
      },
      {
        id: 'u2',
        q: {
          ar: 'ما الحد الأدنى الموصى به لتباين النص العادي حسب معايير WCAG AA؟',
          en: 'What is the recommended minimum contrast ratio for normal text (WCAG AA)?',
          fr: 'Quel est le ratio de contraste minimal recommandé pour du texte normal (WCAG AA) ?'
        },
        options: {
          ar: ['1.5:1', '2.5:1', '4.5:1', '12:1'],
          en: ['1.5:1', '2.5:1', '4.5:1', '12:1'],
          fr: ['1.5:1', '2.5:1', '4.5:1', '12:1']
        },
        correct: 2
      },
      {
        id: 'u3',
        q: {
          ar: 'ماذا يعني التصميم بمنهج Mobile-First؟',
          en: 'What does Mobile-First design mean?',
          fr: 'Que signifie une approche Mobile-First ?'
        },
        options: {
          ar: ['التصميم للشاشات الصغيرة أولاً ثم التوسع للكبير', 'إخفاء الموقع عن الحاسوب', 'استخدام صور فقط', 'تجاهل لوحة المفاتيح'],
          en: ['Designing for small screens first, then scaling up', 'Blocking desktop users', 'Using images only', 'Ignoring keyboards'],
          fr: ['Concevoir pour mobile d\'abord puis élargir', 'Bloquer le desktop', 'Images uniquement', 'Ignorer le clavier']
        },
        correct: 0
      }
    ]
  },
  branding: {
    category: 'branding',
    passScore: 70,
    questions: [
      {
        id: 'b1',
        q: {
          ar: 'أي صيغة هي الأفضل لتسليم الشعار القابل للتكبير دون فقدان الجودة؟',
          en: 'Which format is best for delivering a scalable logo without quality loss?',
          fr: 'Quel format est idéal pour un logo redimensionnable sans perte de qualité ?'
        },
        options: {
          ar: ['SVG', 'JPG', 'BMP', 'GIF'],
          en: ['SVG', 'JPG', 'BMP', 'GIF'],
          fr: ['SVG', 'JPG', 'BMP', 'GIF']
        },
        correct: 0
      },
      {
        id: 'b2',
        q: {
          ar: 'ما أهمية دليل الهوية البصرية (Brand Guidelines) للعميل؟',
          en: 'Why are brand guidelines important for a client?',
          fr: 'Pourquoi une charte graphique est-elle essentielle pour un client ?'
        },
        options: {
          ar: ['الحفاظ على تناسق الألوان والخطوط والشعار في كل المنصات', 'زيادة حجم الملفات', 'منع العميل من الطباعة', 'إخفاء اسم العلامة'],
          en: ['Keep colors, fonts, and logo consistent everywhere', 'Increase file sizes', 'Prevent printing', 'Hide brand name'],
          fr: ['Assurer la cohérence visuelle sur tous les supports', 'Alourdir les fichiers', 'Empêcher l\'impression', 'Masquer la marque']
        },
        correct: 0
      },
      {
        id: 'b3',
        q: {
          ar: 'كم عدد الخطوط الموصى به عادةً داخل هوية بصرية نظيفة؟',
          en: 'How many font families are typically recommended in a clean brand identity?',
          fr: 'Combien de polices sont généralement recommandées dans une identité claire ?'
        },
        options: {
          ar: ['خط واحد إلى خطّين متناسقين', '6 خطوط مختلفة', '10 خطوط مزخرفة', 'تغيير الخط في كل سطر'],
          en: ['1 to 2 harmonious fonts', '6 different fonts', '10 decorative fonts', 'Different font per line'],
          fr: ['1 à 2 polices harmonieuses', '6 polices différentes', '10 polices décoratives', 'Une police par ligne']
        },
        correct: 0
      }
    ]
  },
  video_motion: {
    category: 'video_motion',
    passScore: 70,
    questions: [
      {
        id: 'v1',
        q: {
          ar: 'لماذا نوفر صورة ثابتة بديلة مع الرسوم المتحركة في الويب؟',
          en: 'Why provide a static fallback alongside web animations?',
          fr: 'Pourquoi fournir une image fixe en complément d\'une animation web ?'
        },
        options: {
          ar: ['لدعم تفضيل تقليل الحركة وسرعة التحميل', 'لإيقاف الفيديو للأبد', 'لتغيير اللغة', 'لا فائدة منها'],
          en: ['To respect reduced-motion preferences and faster loading', 'To permanently disable video', 'To change language', 'No benefit'],
          fr: ['Pour respecter reduced-motion et accélérer le chargement', 'Pour bloquer la vidéo', 'Pour changer de langue', 'Aucun intérêt']
        },
        correct: 0
      },
      {
        id: 'v2',
        q: {
          ar: 'ما المبدأ الذي يجعل الحركات القصيرة (Micro-interactions) مريحة للمستخدم؟',
          en: 'What makes micro-interactions feel comfortable and responsive?',
          fr: 'Qu\'est-ce qui rend les micro-interactions fluides et agréables ?'
        },
        options: {
          ar: ['مدة قصيرة (150-300ms) ومنحنى حركة طبيعي', 'مدة 5 ثوانٍ لكل زر', 'وميض سريع متكرر', 'إيقاف الصفحة أثناء الحركة'],
          en: ['Short duration (150-300ms) with natural easing', '5 seconds per button', 'Rapid flashing', 'Blocking the page'],
          fr: ['Durée courte (150-300ms) et courbe naturelle', '5 secondes par bouton', 'Clignotement rapide', 'Bloquer la page']
        },
        correct: 0
      },
      {
        id: 'v3',
        q: {
          ar: 'ما هي ميزة تحريك خصائص transform و opacity في CSS؟',
          en: 'What is the main advantage of animating transform and opacity in CSS?',
          fr: 'Quel est l\'avantage d\'animer transform et opacity en CSS ?'
        },
        options: {
          ar: ['أداء أفضل وتسريع عبر GPU دون إعادة حساب التخطيط', 'تغيير الخط تلقائياً', 'زيادة استهلاك البطارية', 'منع النقر على الأزرار'],
          en: ['Smoother GPU-accelerated performance without reflow', 'Changes font automatically', 'Higher battery usage', 'Blocks clicks'],
          fr: ['Fluidité accélérée GPU sans reflow', 'Change la police', 'Plus de batterie', 'Bloque les clics']
        },
        correct: 0
      }
    ]
  },
  writing_content: {
    category: 'writing_content',
    passScore: 70,
    questions: [
      {
        id: 'c1',
        q: {
          ar: 'ما السمة الأهم في كتابة نصوص تجربة المستخدم (UX Microcopy)؟',
          en: 'What is the most important trait of great UX microcopy?',
          fr: 'Quelle est la qualité essentielle d\'un bon microcopy UX ?'
        },
        options: {
          ar: ['الوضوح والإيجاز ومساعدة المستخدم على اتخاذ الخطوة التالية', 'استخدام جمل طويلة ومعقدة', 'تكرار نفس الكلمات', 'إخفاء أخطاء النموذج'],
          en: ['Clarity, brevity, and guiding the next action', 'Long complex sentences', 'Repetitive filler words', 'Hiding form errors'],
          fr: ['Clarté, concision et accompagnement vers l\'action', 'Phrases longues complexes', 'Mots répétés', 'Cacher les erreurs']
        },
        correct: 0
      },
      {
        id: 'c2',
        q: {
          ar: 'ما الذي يجب أن تتضمنه رسالة الخطأ الجيدة؟',
          en: 'What should a helpful error message include?',
          fr: 'Que doit inclure un bon message d\'erreur ?'
        },
        options: {
          ar: ['سبب المشكلة وكيفية إصلاحها بلطف', 'رمز تقني غامض فقط', 'توجيه اللوم للمستخدم', 'لا شيء'],
          en: ['What went wrong and how to fix it politely', 'Cryptic error code only', 'Blaming the user', 'Nothing'],
          fr: ['La cause et comment corriger simplement', 'Un code technique seul', 'Blâmer l\'utilisateur', 'Rien']
        },
        correct: 0
      },
      {
        id: 'c3',
        q: {
          ar: 'ما هو العنصر الأول الذي يجذب الزائر في صفحة الهبوط؟',
          en: 'Which element captures visitors first on a landing page?',
          fr: 'Quel élément capte en premier l\'attention sur une landing page ?'
        },
        options: {
          ar: ['العنوان الرئيسي الواضح الذي يشرح القيمة مباشرة', 'تذييل الصفحة', 'سياسة الخصوصية', 'حقل البحث المخفي'],
          en: ['Clear headline communicating direct value', 'Page footer', 'Privacy policy', 'Hidden search field'],
          fr: ['Un titre clair exprimant la valeur directe', 'Le pied de page', 'Politique de confidentialité', 'Champ caché']
        },
        correct: 0
      }
    ]
  },
  marketing_seo: {
    category: 'marketing_seo',
    passScore: 70,
    questions: [
      {
        id: 'm1',
        q: {
          ar: 'أي وسم HTML يُعد الأهم لعنوان الصفحة في نتائج بحث Google؟',
          en: 'Which HTML element is most important for a page title in search results?',
          fr: 'Quelle balise HTML est la plus importante pour le titre dans les résultats Google ?'
        },
        options: {
          ar: ['<title>', '<br>', '<span>', '<footer>'],
          en: ['<title>', '<br>', '<span>', '<footer>'],
          fr: ['<title>', '<br>', '<span>', '<footer>']
        },
        correct: 0
      },
      {
        id: 'm2',
        q: {
          ar: 'ماذا يقيس مؤشر LCP ضمن Core Web Vitals؟',
          en: 'What does LCP measure in Core Web Vitals?',
          fr: 'Que mesure l\'indicateur LCP dans les Core Web Vitals ?'
        },
        options: {
          ar: ['سرعة ظهور أكبر عنصر مرئي في الصفحة', 'عدد الصور في الخادم', 'حجم قاعدة البيانات', 'عدد الألوان في CSS'],
          en: ['Loading speed of the largest visible content element', 'Number of images on server', 'Database size', 'CSS color count'],
          fr: ['Temps d\'affichage du plus grand élément visible', 'Nombre d\'images serveur', 'Taille de la base', 'Nombre de couleurs']
        },
        correct: 0
      },
      {
        id: 'm3',
        q: {
          ar: 'لماذا نكتب نص alt وصفي للصور في الموقع؟',
          en: 'Why add descriptive alt text to images?',
          fr: 'Pourquoi ajouter un attribut alt descriptif aux images ?'
        },
        options: {
          ar: ['لتحسين سهولة الوصول و SEO', 'لتصغير حجم الصورة', 'لتشغيل الموسيقى', 'لتغيير الخلفية'],
          en: ['Improve accessibility and SEO', 'Compress image size', 'Play audio', 'Change background'],
          fr: ['Améliorer l\'accessibilité et le SEO', 'Compresser l\'image', 'Lire de l\'audio', 'Changer le fond']
        },
        correct: 0
      }
    ]
  }
};

function getPublicTest(category, lang = 'ar') {
  const test = SKILL_TESTS[category];
  if (!test) return null;
  const safeLang = ['ar', 'en', 'fr'].includes(lang) ? lang : 'ar';
  return {
    category: test.category,
    passScore: test.passScore,
    questions: test.questions.map((item) => ({
      id: item.id,
      question: item.q[safeLang] || item.q.en,
      options: item.options[safeLang] || item.options.en
    }))
  };
}

function gradeTest(category, answersMap) {
  const test = SKILL_TESTS[category];
  if (!test) return null;
  const total = test.questions.length;
  let correctCount = 0;

  for (const q of test.questions) {
    const selected = Number(answersMap?.[q.id]);
    if (Number.isInteger(selected) && selected === q.correct) {
      correctCount += 1;
    }
  }

  const scorePercent = Math.round((correctCount / total) * 100);
  const passed = scorePercent >= test.passScore;
  return { total, correctCount, scorePercent, passed, passScore: test.passScore };
}

module.exports = {
  SKILL_TESTS,
  getPublicTest,
  gradeTest
};
