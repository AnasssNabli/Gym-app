import { format } from "date-fns";

export function buildWelcomeMessage(
  firstName: string,
  startDate: string,
  endDate: string
): string {
  const fmtDate = (d: string) => {
    try { return format(new Date(d), "dd/MM/yyyy"); } catch { return d; }
  };
  const start = fmtDate(startDate);
  const end = fmtDate(endDate);

  return `Bonjour ${firstName} 👋

Bienvenue au Fitness Center !

Nous sommes ravis de vous accueillir ! Pour que chacun puisse s'entraîner dans la joie et la bonne humeur, nous vous communiquons les détails de votre abonnement ainsi que les quelques règles de vie de notre club.

📋 Votre Abonnement
Date d'inscription : ${start}
Date d'expiration : ${end}

⚖️ Règlement Intérieur du Club
Hygiène : Pas de chaussures venant de l'extérieur ! Merci de prévoir des chaussures de sport propres uniquement pour la salle.
Tenue : Le port d'une tenue de sport complète est obligatoire.
Savoir-vivre : Par respect pour tous, il est interdit de se déshabiller dans la salle de sport (merci d'utiliser les vestiaires).
Ambiance : Restons zen ! Les cris et le langage déplacé (gros mots) ne sont pas autorisés.
Espace : Merci de ne pas encombrer l'entrée de la salle.
Matériel : On compte sur vous pour ranger votre matériel après chaque exercice.
Sécurité : L'administration n'est pas responsable des objets de valeur.
Abonnement : Les frais ne sont ni remboursables, ni suspendus, ni échangeables.

⚠️ Note Importante : Le non-respect de ces consignes pourra malheureusement entraîner la suspension de l'accès au club. Ces règles sont essentielles pour nous permettre d'évoluer ensemble dans les meilleures conditions possibles.

Nous vous souhaitons la bienvenue au sein de la famille Fitness Center ! Nous sommes fiers de vous accompagner dans votre parcours sportif et nous ferons tout notre possible pour que chaque séance soit pour vous une source de motivation, de progrès et de bien-être au quotidien.

---

🇲🇦 مرحباً بك ${firstName} في عائلتنا الرياضية!

يسعدنا جداً انضمامك إلينا. لكي تمر حصصكم التدريبية في أفضل الظروف وفي جو يسوده الاحترام المتبادل، نود تذكيركم بالمعلومات التالية:

📋 معلومات الاشتراك
تاريخ التسجيل : ${start}
تاريخ انتهاء الاشتراك : ${end}

⚖️ القانون الداخلي للنادي
النظافة : يمنع دخول القاعة بالحذاء الخارجي. المرجو ارتداء حذاء رياضي نظيف خاص بالقاعة فقط.
الهندام : الالتزام دائماً بـ لباس رياضي مناسب.
الاحترام : حفاظاً على خصوصية الجميع، يمنع منعاً كلياً خلع الملابس داخل القاعة الرياضية.
السلوك : نركز على الهدوء؛ لذا يمنع الصراخ أو التفوه بألفاظ خبيثة أو نابية.
النظام : المرجو عدم التجمع أمام باب القاعة لسهولة المرور.
التجهيزات : يرجى إرجاع المعدات إلى أماكنها بعد الاستعمال.
المسؤولية : الإدارة غير مسؤولة عن الأشياء الثمينة.
الاشتراك : ممنوع استرجاع، توقيف، أو تعويض مبلغ الاشتراك.

⚠️ ملاحظة هامة : إن عدم احترام هذه القوانين قد يؤدي للأسف إلى توقيف الممارس عن الحضور. هدفنا من هذه القواعد هو ضمان سير النادي في أحسن الظروف وراحتكم جميعاً.

مرحباً بك مجدداً في عائلة "فيتنيس سنتر" نحن فخورون باختيارك لنا لمرافقتك في رحلتك الرياضية، ونتعهد ببذل قصارى جهدنا لنجعل من كل حصة تقضيها معنا تجربة ممتعة تمنحك الطاقة، النشاط، والدافع القوي لتحقيق كل أهدافك الصحية والبدنية.`;
}

export function buildBirthdayMessage(firstName: string): string {
  return `🎂 Bonjour ${firstName},

Toute l'équipe Fitness Center te souhaite un joyeux anniversaire 🥳 !
On est ravis de t'avoir dans notre communauté 💛
Continue de dépasser tes limites, on est fiers de toi 💪🚀

🎉 Bonne fête à toi ! 🎉`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const clean = phone.replace(/\D/g, "");
  const e164 = clean.startsWith("0") ? "212" + clean.slice(1) : clean;
  return `https://wa.me/${e164}?text=${encodeURIComponent(message)}`;
}
