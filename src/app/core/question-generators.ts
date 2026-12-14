import type { Question, Texte } from '../shared/models/quiz.model';

export type GeneratorKind = 'mathematiques' | 'logique' | 'informatique' | 'sciences';
const text = (fr: string, en: string, ar: string): Texte => ({fr, en, ar});

/** Deterministic exercises: inputs are explicit to allow independent verification. */
export function generateQuestion(kind: GeneratorKind, a: number, b: number): Question {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 2 || a > 9 || b < 2 || b > 9) throw new RangeError('Parameters must be integers from 2 to 9');
  let answer: number;
  let enonce: Texte;
  let explication: Texte;
  switch (kind) {
    case 'mathematiques':
      answer = a * b;
      enonce = text(`Combien font ${a} × ${b} ?`, `What is ${a} × ${b}?`, `ما حاصل ضرب ${a} × ${b}؟`);
      explication = text(`${a} × ${b} = ${answer}.`, `${a} × ${b} = ${answer}.`, `${a} × ${b} = ${answer}.`);
      break;
    case 'logique':
      answer = a + 3 * b;
      enonce = text(`Quel nombre poursuit la suite ${a}, ${a + b}, ${a + 2 * b}, … si l'écart reste constant ?`, `What comes next in ${a}, ${a + b}, ${a + 2 * b}, … if the difference stays constant?`, `ما العدد التالي في المتتالية ${a}، ${a + b}، ${a + 2 * b}، … إذا بقي الفرق ثابتًا؟`);
      explication = text(`On ajoute ${b} à chaque étape : ${a + 2 * b} + ${b} = ${answer}.`, `Add ${b} at each step: ${a + 2 * b} + ${b} = ${answer}.`, `نضيف ${b} في كل خطوة: ${a + 2 * b} + ${b} = ${answer}.`);
      break;
    case 'informatique': {
      answer = a * 16 + b;
      const hex = `${a.toString(16).toUpperCase()}${b.toString(16).toUpperCase()}`;
      enonce = text(`Quelle est la valeur décimale de ${hex} en base 16 ?`, `What is the decimal value of hexadecimal ${hex}?`, `ما القيمة العشرية للعدد ${hex} بالنظام الست عشري؟`);
      explication = text(`${hex} en base 16 vaut ${a} × 16 + ${b} = ${answer}.`, `Hexadecimal ${hex} is ${a} × 16 + ${b} = ${answer}.`, `قيمة ${hex} بالنظام الست عشري هي ${a} × 16 + ${b} = ${answer}.`);
      break;
    }
    case 'sciences':
      answer = a * b;
      enonce = text(`Un mobile roule à ${a} m/s pendant ${b} secondes à vitesse constante. Quelle distance parcourt-il en mètres ?`, `An object moves at ${a} m/s for ${b} seconds at constant speed. What distance does it cover in metres?`, `يتحرك جسم بسرعة ثابتة قدرها ${a} م/ث لمدة ${b} ثوانٍ. كم مترًا يقطع؟`);
      explication = text(`Distance = vitesse × durée = ${a} × ${b} = ${answer} m.`, `Distance = speed × time = ${a} × ${b} = ${answer} m.`, `المسافة = السرعة × الزمن = ${a} × ${b} = ${answer} مترًا.`);
      break;
  }
  return {id: `generated-${kind}-${a}-${b}`, enonce, choix: [String(answer), String(answer + 1), String(answer + 2), String(answer + 3)], bonneReponse: 0, explication};
}

export type GeneratedLevel = 'facile' | 'moyen' | 'difficile';
type Translation = {fr: string; en: string; ar: string};
interface Exercise { prompt: Translation; answer: number; explanation: Translation; }
const tr = (fr: string, en: string, ar: string): Translation => ({fr, en, ar});

/** Stable pseudo-random stream: the same seed always creates the same questions. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

function exercise(kind: GeneratorKind, level: GeneratedLevel, variant: number, a: number, b: number): Exercise {
  let answer = 0; let prompt: Translation; let explanation: Translation;
  const result = (expression: string, value: number): Translation => tr(`Calcul : ${expression} = ${value}.`, `Calculation: ${expression} = ${value}.`, `الحساب: ${expression} = ${value}.`);
  if (variant >= 4) {
    const extra = variant === 4;
    if (kind === 'mathematiques' && level === 'facile') {
      answer = a;
      prompt = extra ? tr(`Combien vaut la moitié de ${2*a} ?`, `What is half of ${2*a}?`, `كم نصف ${2*a}؟`) : tr(`Combien font ${a} % de 100 ?`, `What is ${a}% of 100?`, `كم يساوي ${a}٪ من 100؟`);
      explanation = extra ? result(`${2*a} ÷ 2`, answer) : result(`100 × ${a} ÷ 100`, answer);
    } else if (kind === 'mathematiques' && level === 'moyen') {
      answer = a*b;
      prompt = extra ? tr(`${a} objets coûtent chacun ${b} unités. Quel est le coût total ?`, `${a} objects each cost ${b} units. What is the total cost?`, `ثمن كل واحد من ${a} أشياء هو ${b} وحدات. ما الثمن الكلي؟`) : tr(`Une proportion vérifie y = ${a}x. Quelle valeur pour x = ${b} ?`, `A proportion satisfies y = ${a}x. What is y when x = ${b}?`, `تناسب يحقق y = ${a}x. كم y عندما x = ${b}؟`);
      explanation = result(`${a} × ${b}`, answer);
    } else if (kind === 'mathematiques' && level === 'difficile') {
      answer = extra ? a+b : a;
      prompt = extra ? tr(`Quelle est la plus grande racine de (x − ${a})(x − ${a+b}) = 0 ?`, `What is the larger root of (x − ${a})(x − ${a+b}) = 0?`, `ما الجذر الأكبر لـ (x − ${a})(x − ${a+b}) = 0؟`) : tr(`Une urne contient ${a} boules rouges et ${b} bleues. La probabilité de tirer une rouge est écrite sous la forme n/${a+b}. Quel est n ?`, `A bag has ${a} red and ${b} blue balls. The probability of drawing red is written n/${a+b}. What is n?`, `في كيس ${a} كرات حمراء و${b} زرقاء. احتمال سحب حمراء يكتب n/${a+b}. كم n؟`);
      explanation = extra ? tr(`Les racines sont ${a} et ${a+b} ; la plus grande est ${answer}.`, `The roots are ${a} and ${a+b}; the larger is ${answer}.`, `الجذران هما ${a} و${a+b} والأكبر ${answer}.`) : tr(`Il y a ${a} issues favorables sur ${a+b} boules : n = ${a}.`, `There are ${a} favorable balls out of ${a+b}: n = ${a}.`, `عدد الحالات الملائمة ${a} من أصل ${a+b}، لذا n = ${a}.`);
    } else if (kind === 'informatique' && level === 'facile') {
      answer = extra ? a*1024 : a+b;
      prompt = extra ? tr(`Combien de Kio dans ${a} Mio, si 1 Mio = 1024 Kio ?`, `How many KiB in ${a} MiB if 1 MiB = 1024 KiB?`, `كم KiB في ${a} MiB إذا كان 1 MiB = 1024 KiB؟`) : tr(`Les nombres binaires ${a.toString(2)} et ${b.toString(2)} sont additionnés. Quel est leur total en décimal ?`, `Binary ${a.toString(2)} and ${b.toString(2)} are added. What is their decimal total?`, `نجمع العددين الثنائيين ${a.toString(2)} و${b.toString(2)}. ما المجموع بالعشري؟`);
      explanation = result(extra ? `${a} × 1024` : `${a} + ${b}`, answer);
    } else if (kind === 'informatique' && level === 'moyen') {
      answer = extra ? b : a*2;
      prompt = extra ? tr(`En JavaScript, combien vaut [${a}, ${b}][1] ?`, `In JavaScript, what is [${a}, ${b}][1]?`, `في JavaScript كم تساوي [${a}, ${b}][1]؟`) : tr(`En JavaScript, combien vaut [${a}, ${b}].map(x => x * 2)[0] ?`, `In JavaScript, what is [${a}, ${b}].map(x => x * 2)[0]?`, `في JavaScript كم تساوي [${a}, ${b}].map(x => x * 2)[0]؟`);
      explanation = extra ? tr(`L'indice 1 désigne le deuxième élément : ${b}.`, `Index 1 denotes the second element: ${b}.`, `الفهرس 1 يشير إلى العنصر الثاني: ${b}.`) : result(`${a} × 2`, answer);
    } else if (kind === 'informatique') {
      answer = extra ? a*(a-1)/2 : a+1;
      prompt = extra ? tr(`Un tri à bulles effectue toutes les comparaisons de ses boucles complètes sur ${a} éléments. Combien de comparaisons ?`, `A bubble sort performs all comparisons in its complete loops on ${a} elements. How many comparisons?`, `ينفذ ترتيب فقاعي كل المقارنات في حلقاته الكاملة على ${a} عناصر. كم مقارنة؟`) : tr(`Une recherche binaire standard sur un tableau trié de ${2**a} éléments distincts utilise au plus combien de comparaisons à la cible ?`, `A standard binary search on a sorted array of ${2**a} distinct elements uses at most how many target comparisons?`, `كم أقصى عدد مقارنات في بحث ثنائي قياسي على ${2**a} عناصر مختلفة مرتبة؟`);
      explanation = extra ? result(`${a} × (${a} − 1) ÷ 2`, answer) : tr(`En divisant l'intervalle par deux, le pire cas exige ${a+1} comparaisons.`, `Halving the interval takes at most ${a+1} comparisons in the worst case.`, `بتنصيف المجال يحتاج أسوأ احتمال ${a+1} مقارنات.`);
    } else if (kind === 'sciences' && level === 'facile') {
      answer = extra ? a*1000 : a*60;
      prompt = extra ? tr(`Combien de millilitres dans ${a} litres ?`, `How many milliliters are in ${a} liters?`, `كم ميليلترًا في ${a} لترات؟`) : tr(`Combien de minutes dans ${a} heures ?`, `How many minutes are in ${a} hours?`, `كم دقيقة في ${a} ساعات؟`);
      explanation = result(`${a} × ${extra ? 1000 : 60}`, answer);
    } else if (kind === 'sciences' && level === 'moyen') {
      answer = a*b;
      prompt = extra ? tr(`À ${a} m/s pendant ${b} s à vitesse constante, quelle distance en mètres ?`, `At ${a} m/s for ${b} s at constant speed, what distance in meters?`, `بسرعة ثابتة ${a} m/s لمدة ${b} s، كم المسافة بالأمتار؟`) : tr(`Quelle tension en volts pour un courant de ${a} A dans une résistance de ${b} Ω ?`, `What voltage in volts gives ${a} A through a ${b} Ω resistor?`, `ما الجهد بالفولت عند مرور ${a} A في مقاومة ${b} Ω؟`);
      explanation = result(`${a} × ${b}`, answer);
    } else if (kind === 'sciences') {
      answer = extra ? a : a*b;
      prompt = extra ? tr(`Une solution contient ${a*b} mol dans ${b} L. Quelle concentration en mol/L ?`, `A solution contains ${a*b} mol in ${b} L. What concentration in mol/L?`, `يحتوي محلول ${a*b} mol في ${b} L. ما التركيز بـ mol/L؟`) : tr(`Quelle force en newtons donne à ${a} kg une accélération de ${b} m/s² ?`, `What force in newtons gives ${a} kg an acceleration of ${b} m/s²?`, `ما القوة بالنيوتن اللازمة لتسريع ${a} kg بمقدار ${b} m/s²؟`);
      explanation = result(extra ? `${a*b} ÷ ${b}` : `${a} × ${b}`, answer);
    } else if (kind === 'logique' && level === 'facile') {
      answer = extra ? a+3*b : a*8;
      prompt = extra ? tr(`On ajoute ${b} à chaque terme : ${a}, ${a+b}, ${a+2*b}, … Quel est le suivant ?`, `Add ${b} each time: ${a}, ${a+b}, ${a+2*b}, … What is next?`, `نضيف ${b} في كل مرة: ${a}، ${a+b}، ${a+2*b}، … ما التالي؟`) : tr(`On double chaque terme : ${a}, ${a*2}, ${a*4}, … Quel est le suivant ?`, `Double each term: ${a}, ${a*2}, ${a*4}, … What is next?`, `نضاعف كل حد: ${a}، ${a*2}، ${a*4}، … ما التالي؟`);
      explanation = result(extra ? `${a+2*b} + ${b}` : `${a*4} × 2`, answer);
    } else if (kind === 'logique' && level === 'moyen') {
      answer = a+b;
      prompt = extra ? tr(`Un code ajoute ${b} au nombre d'origine. Quel code pour ${a} ?`, `A code adds ${b} to the original number. What is the code for ${a}?`, `يضيف ترميز ${b} إلى العدد الأصلي. ما رمز ${a}؟`) : tr(`Si P est vrai, la sortie vaut ${a} + ${b} ; sinon elle vaut 0. P est vrai. Quelle sortie ?`, `If P is true, output is ${a} + ${b}; otherwise it is 0. P is true. What is the output?`, `إذا صحت P فالنتيجة ${a} + ${b} وإلا فهي 0. P صحيحة. ما النتيجة؟`);
      explanation = result(`${a} + ${b}`, answer);
    } else {
      answer = extra ? 1 : 2;
      prompt = extra ? tr(`P est vrai et Q est faux. Avec 1 pour vrai et 0 pour faux, combien vaut P XOR Q ?`, `P is true and Q is false. Using 1 for true and 0 for false, what is P XOR Q?`, `P صحيحة وQ خاطئة. باستعمال 1 للصحيح و0 للخطأ، كم P XOR Q؟`) : tr('Trois personnes A, B et C occupent trois places numérotées de 1 à 3 de gauche à droite. A est à gauche de B et B à gauche de C. Quel numéro occupe B ?', 'Three people A, B and C occupy positions 1 to 3 from left to right. A is left of B and B is left of C. What position does B occupy?', 'يشغل A وB وC ثلاثة مقاعد مرقمة من 1 إلى 3 من اليسار. A يسار B وB يسار C. ما رقم مقعد B؟');
      explanation = extra ? tr('XOR vaut 1 quand exactement une proposition est vraie.', 'XOR is 1 when exactly one proposition is true.', 'تساوي XOR العدد 1 إذا صحت قضية واحدة فقط.') : tr('Les contraintes imposent A, B, C ; B occupe donc la place 2.', 'The constraints force A, B, C; B is therefore in position 2.', 'يفرض الشرطان الترتيب A ثم B ثم C، فيشغل B المكان 2.');
    }
  } else if (kind === 'mathematiques' && level === 'facile') {
    if (variant === 0) { answer = a + b; prompt = tr(`Calculez ${a} + ${b}.`, `Calculate ${a} + ${b}.`, `احسب ${a} + ${b}.`); explanation = result(`${a} + ${b}`, answer); }
    else if (variant === 1) { answer = a; prompt = tr(`Calculez ${a+b} − ${b}.`, `Calculate ${a+b} − ${b}.`, `احسب ${a+b} − ${b}.`); explanation = result(`${a+b} − ${b}`, answer); }
    else if (variant === 2) { answer = a*b; prompt = tr(`Calculez ${a} × ${b}.`, `Calculate ${a} × ${b}.`, `احسب ${a} × ${b}.`); explanation = result(`${a} × ${b}`, answer); }
    else { answer = a; prompt = tr(`Calculez ${a*b} ÷ ${b}.`, `Calculate ${a*b} ÷ ${b}.`, `احسب ${a*b} ÷ ${b}.`); explanation = result(`${a*b} ÷ ${b}`, answer); }
  } else if (kind === 'mathematiques' && level === 'moyen') {
    if (variant === 0) { answer = a; prompt = tr(`Résolvez ${b}x + ${a} = ${b*a+a}. Quelle est la valeur de x ?`, `Solve ${b}x + ${a} = ${b*a+a}. What is x?`, `حل ${b}x + ${a} = ${b*a+a}. ما قيمة x؟`); explanation = result(`(${b*a+a} − ${a}) ÷ ${b}`, answer); }
    else if (variant === 1) { answer = a*a; prompt = tr(`Combien vaut ${a}² ?`, `What is ${a}²?`, `كم يساوي ${a}²؟`); explanation = result(`${a} × ${a}`, answer); }
    else if (variant === 2) { answer = a; prompt = tr(`Quelle est la racine carrée positive de ${a*a} ?`, `What is the positive square root of ${a*a}?`, `ما الجذر التربيعي الموجب للعدد ${a*a}؟`); explanation = result(`√${a*a}`, answer); }
    else { answer = a*b; prompt = tr(`Un rectangle mesure ${a} cm sur ${b} cm. Quelle est son aire en cm² ?`, `A rectangle is ${a} cm by ${b} cm. What is its area in cm²?`, `مستطيل طوله ${a} سم وعرضه ${b} سم. ما مساحته بالسم²؟`); explanation = result(`${a} × ${b}`, answer); }
  } else if (kind === 'mathematiques') {
    if (variant === 0) { answer = a; prompt = tr(`Quelle est la racine positive de x² = ${a*a} ?`, `What is the positive root of x² = ${a*a}?`, `ما الجذر الموجب للمعادلة x² = ${a*a}؟`); explanation = result(`√${a*a}`, answer); }
    else if (variant === 1) { answer = a; prompt = tr(`Si x + y = ${a+b} et x − y = ${a-b}, combien vaut x ?`, `If x + y = ${a+b} and x − y = ${a-b}, what is x?`, `إذا كان x + y = ${a+b} وx − y = ${a-b}، فكم x؟`); explanation = result(`(${a+b} + (${a-b})) ÷ 2`, answer); }
    else if (variant === 2) { answer = 2*a*b; prompt = tr(`Pour f(x) = ${a}x², combien vaut f′(${b}) ?`, `For f(x) = ${a}x², what is f′(${b})?`, `إذا كانت f(x) = ${a}x²، فما f′(${b})؟`); explanation = result(`2 × ${a} × ${b}`, answer); }
    else { answer = a+4*b; prompt = tr(`Une suite vérifie u₁ = ${a} et uₙ₊₁ = uₙ + ${b}. Combien vaut u₅ ?`, `A sequence has u₁ = ${a} and uₙ₊₁ = uₙ + ${b}. What is u₅?`, `متتالية فيها u₁ = ${a} وuₙ₊₁ = uₙ + ${b}. كم u₅؟`); explanation = result(`${a} + 4 × ${b}`, answer); }
  } else if (kind === 'informatique' && level === 'facile') {
    if (variant === 0) { answer = a*1024; prompt = tr(`Combien d'octets dans ${a} Kio, avec 1 Kio = 1024 octets ?`, `How many bytes are in ${a} KiB, with 1 KiB = 1024 bytes?`, `كم بايت في ${a} KiB إذا كان 1 KiB = 1024 بايت؟`); explanation = result(`${a} × 1024`, answer); }
    else if (variant === 1) { answer = a*8; prompt = tr(`Combien de bits dans ${a} octets ?`, `How many bits are in ${a} bytes?`, `كم بت في ${a} بايت؟`); explanation = result(`${a} × 8`, answer); }
    else if (variant === 2) { answer = a; prompt = tr(`Quelle est la valeur décimale du binaire ${a.toString(2)} ?`, `What is the decimal value of binary ${a.toString(2)}?`, `ما القيمة العشرية للعدد الثنائي ${a.toString(2)}؟`); explanation = tr(`La conversion de ${a.toString(2)} en base 2 donne ${a}.`, `Binary ${a.toString(2)} converts to ${a}.`, `تحويل ${a.toString(2)} من الثنائي يعطي ${a}.`); }
    else { answer = a+b; prompt = tr(`Quelle est la somme décimale des binaires ${a.toString(2)} et ${b.toString(2)} ?`, `What is the decimal sum of binary ${a.toString(2)} and ${b.toString(2)}?`, `ما المجموع العشري للعددين الثنائيين ${a.toString(2)} و${b.toString(2)}؟`); explanation = result(`${a} + ${b}`, answer); }
  } else if (kind === 'informatique' && level === 'moyen') {
    if (variant === 0) { answer = a*b; prompt = tr(`En JavaScript : let s = 0; for (let i = 0; i < ${a}; i++) s += ${b}; Quelle est la valeur de s ?`, `In JavaScript: let s = 0; for (let i = 0; i < ${a}; i++) s += ${b}; What is s?`, `في JavaScript: let s = 0; for (let i = 0; i < ${a}; i++) s += ${b}; ما قيمة s؟`); explanation = result(`${a} × ${b}`, answer); }
    else if (variant === 1) { answer = a+b; prompt = tr(`En JavaScript, combien vaut [${a}, ${b}].reduce((x, y) => x + y, 0) ?`, `In JavaScript, what is [${a}, ${b}].reduce((x, y) => x + y, 0)?`, `في JavaScript، كم تساوي [${a}, ${b}].reduce((x, y) => x + y, 0)؟`); explanation = result(`${a} + ${b}`, answer); }
    else if (variant === 2) { answer = Math.max(a,b); prompt = tr(`En JavaScript, combien vaut ${a} > ${b} ? ${a} : ${b} ?`, `In JavaScript, what is ${a} > ${b} ? ${a} : ${b}?`, `في JavaScript ما قيمة ${a} > ${b} ? ${a} : ${b}؟`); explanation = tr(`La condition choisit la plus grande valeur : ${answer}.`, `The condition chooses the larger value: ${answer}.`, `يختار الشرط القيمة الأكبر وهي ${answer}.`); }
    else { answer = a*2+b; prompt = tr(`En TypeScript, que vaut x après let x: number = ${a}; x = x * 2 + ${b}; ?`, `In TypeScript, what is x after let x: number = ${a}; x = x * 2 + ${b}; ?`, `في TypeScript ما قيمة x بعد let x: number = ${a}; x = x * 2 + ${b}; ؟`); explanation = result(`${a} × 2 + ${b}`, answer); }
  } else if (kind === 'informatique') {
    if (variant === 0) { answer = a*(a+1)/2; prompt = tr(`Une fonction récursive vérifie f(0)=0 et f(n)=n+f(n−1). Combien vaut f(${a}) ?`, `A recursive function satisfies f(0)=0 and f(n)=n+f(n−1). What is f(${a})?`, `دالة عودية تحقق f(0)=0 وf(n)=n+f(n−1). كم f(${a})؟`); explanation = result(`${a} × (${a}+1) ÷ 2`, answer); }
    else if (variant === 1) { answer = a & b; prompt = tr(`Quel est le résultat décimal de ${a} AND ${b} bit à bit ?`, `What is the decimal result of bitwise ${a} AND ${b}?`, `ما النتيجة العشرية للعملية ${a} AND ${b} على مستوى البتات؟`); explanation = tr(`${a} = ${a.toString(2)}₂ et ${b} = ${b.toString(2)}₂ ; leur ET bit à bit vaut ${answer}.`, `${a} = ${a.toString(2)}₂ and ${b} = ${b.toString(2)}₂; their bitwise AND is ${answer}.`, `${a} = ${a.toString(2)}₂ و${b} = ${b.toString(2)}₂؛ نتيجة AND هي ${answer}.`); }
    else if (variant === 2) { answer = a; prompt = tr(`Une recherche linéaire examine ${a} éléments avant de trouver la cible au dernier élément. Combien de comparaisons ?`, `A linear search examines ${a} elements and finds the target last. How many comparisons?`, `يفحص بحث خطي ${a} عناصر ويجد الهدف في الأخير. كم مقارنة؟`); explanation = tr(`Chaque élément est comparé une fois : ${a} comparaisons.`, `Every element is compared once: ${a} comparisons.`, `يقارن كل عنصر مرة واحدة: ${a} مقارنات.`); }
    else { answer = 4; prompt = tr(`Pour n strictement positif, si un algorithme effectue exactement n² opérations, par combien ce nombre est-il multiplié quand n double ?`, `For positive n, if an algorithm uses exactly n² operations, by what factor do operations increase when n doubles?`, `لـ n موجب، إذا كان عدد عمليات خوارزمية يساوي n² تمامًا، فبكم يتضاعف عندما تتضاعف n؟`); explanation = tr('Le rapport (2n)²/n² vaut 4 pour n non nul.', 'The ratio (2n)²/n² is 4 for nonzero n.', 'النسبة (2n)²/n² تساوي 4 عندما n غير صفري.'); }
  } else if (kind === 'sciences' && level === 'facile') {
    if (variant === 0) { answer = a*1000; prompt = tr(`Combien de grammes dans ${a} kg ?`, `How many grams are in ${a} kg?`, `كم غرامًا في ${a} kg؟`); explanation = result(`${a} × 1000`, answer); }
    else if (variant === 1) { answer = a*100; prompt = tr(`Combien de centimètres dans ${a} m ?`, `How many centimeters are in ${a} m?`, `كم سنتيمترًا في ${a} m؟`); explanation = result(`${a} × 100`, answer); }
    else if (variant === 2) { answer = a*60; prompt = tr(`Combien de secondes dans ${a} minutes ?`, `How many seconds are in ${a} minutes?`, `كم ثانية في ${a} دقائق؟`); explanation = result(`${a} × 60`, answer); }
    else { answer = a*b; prompt = tr(`À ${a} m/s pendant ${b} s, quelle distance en mètres à vitesse constante ?`, `At ${a} m/s for ${b} s, what distance in meters at constant speed?`, `بسرعة ثابتة ${a} m/s لمدة ${b} s، كم مترًا تقطع؟`); explanation = result(`${a} × ${b}`, answer); }
  } else if (kind === 'sciences' && level === 'moyen') {
    if (variant === 0) { answer = a; prompt = tr(`Un mobile parcourt ${a*b} m en ${b} s. Quelle est sa vitesse moyenne en m/s ?`, `An object travels ${a*b} m in ${b} s. What is its average speed in m/s?`, `يقطع جسم ${a*b} m في ${b} s. ما سرعته المتوسطة بـ m/s؟`); explanation = result(`${a*b} ÷ ${b}`, answer); }
    else if (variant === 1) { answer = a; prompt = tr(`Un objet de ${a*b} g occupe ${b} cm³. Quelle est sa masse volumique en g/cm³ ?`, `An object of ${a*b} g occupies ${b} cm³. What is its density in g/cm³?`, `كتلة جسم ${a*b} g وحجمه ${b} cm³. ما كثافته بـ g/cm³؟`); explanation = result(`${a*b} ÷ ${b}`, answer); }
    else if (variant === 2) { answer = a; prompt = tr(`Une résistance de ${b} Ω reçoit ${a*b} V. Quel courant en ampères la traverse ?`, `A ${b} Ω resistor has ${a*b} V across it. What current in amperes flows?`, `مقاومة ${b} Ω عليها جهد ${a*b} V. كم شدة التيار بالأمبير؟`); explanation = result(`${a*b} ÷ ${b}`, answer); }
    else { answer = a*b; prompt = tr(`Une force constante de ${a} N déplace un objet de ${b} m dans sa direction. Quel travail en joules ?`, `A constant ${a} N force moves an object ${b} m in its direction. What work in joules?`, `قوة ثابتة ${a} N تحرك جسمًا ${b} m في اتجاهها. كم الشغل بالجول؟`); explanation = result(`${a} × ${b}`, answer); }
  } else if (kind === 'sciences') {
    if (variant === 0) { answer = a; prompt = tr(`Une force résultante de ${a*b} N agit sur ${b} kg. Quelle accélération en m/s² ?`, `A net force of ${a*b} N acts on ${b} kg. What is acceleration in m/s²?`, `تؤثر محصلة ${a*b} N في كتلة ${b} kg. ما التسارع بـ m/s²؟`); explanation = result(`${a*b} ÷ ${b}`, answer); }
    else if (variant === 1) { answer = a*b*b; prompt = tr(`Quelle énergie cinétique en joules pour une masse de ${2*a} kg à ${b} m/s ?`, `What is the kinetic energy in joules of a ${2*a} kg mass moving at ${b} m/s?`, `ما الطاقة الحركية بالجول لكتلة ${2*a} kg بسرعة ${b} m/s؟`); explanation = result(`½ × ${2*a} × ${b}²`, answer); }
    else if (variant === 2) { answer = a*b*b; prompt = tr(`Quelle puissance en watts dissipe une résistance de ${a} Ω parcourue par ${b} A ?`, `What power in watts is dissipated by a ${a} Ω resistor carrying ${b} A?`, `كم القدرة بالواط في مقاومة ${a} Ω يمر بها ${b} A؟`); explanation = result(`${a} × ${b}²`, answer); }
    else { answer = a; prompt = tr(`Une onde va à ${a*b} m/s avec une fréquence de ${b} Hz. Quelle longueur d'onde en mètres ?`, `A wave travels at ${a*b} m/s with frequency ${b} Hz. What wavelength in meters?`, `تنتشر موجة بسرعة ${a*b} m/s وتردد ${b} Hz. ما طولها الموجي بالمتر؟`); explanation = result(`${a*b} ÷ ${b}`, answer); }
  } else if (kind === 'logique' && level === 'facile') {
    if (variant < 2) { answer = a+3*b; prompt = tr(`On ajoute ${b} à chaque terme : ${a}, ${a+b}, ${a+2*b}, … Quel est le suivant ?`, `Add ${b} each time: ${a}, ${a+b}, ${a+2*b}, … What comes next?`, `نضيف ${b} في كل خطوة: ${a}، ${a+b}، ${a+2*b}، … ما التالي؟`); explanation = result(`${a+2*b} + ${b}`, answer); }
    else { answer = a*8; prompt = tr(`On double chaque terme : ${a}, ${a*2}, ${a*4}, … Quel est le suivant ?`, `Double each term: ${a}, ${a*2}, ${a*4}, … What comes next?`, `نضاعف كل حد: ${a}، ${a*2}، ${a*4}، … ما التالي؟`); explanation = result(`${a*4} × 2`, answer); }
  } else if (kind === 'logique' && level === 'moyen') {
    if (variant < 2) { answer = a+2*b; prompt = tr(`Une suite alterne les deux opérations +${b} et −${b}, en commençant par +${b} sur ${a}. Quelle valeur après trois opérations ?`, `A sequence alternates +${b} and −${b}, beginning with +${b} on ${a}. What is the value after three operations?`, `تتناوب عمليتا +${b} و−${b} بدءًا بـ +${b} على ${a}. ما القيمة بعد ثلاث عمليات؟`); answer = a+b; explanation = result(`${a} + ${b} − ${b} + ${b}`, answer); }
    else if (variant === 2) { answer = a+b; prompt = tr(`Une règle associe au nombre n le nombre n + ${b}. Quelle sortie pour n = ${a} ?`, `A rule maps n to n + ${b}. What is the output for n = ${a}?`, `تعين قاعدة للعدد n العدد n + ${b}. ما الناتج عندما n = ${a}؟`); explanation = result(`${a} + ${b}`, answer); }
    else { answer = a; prompt = tr(`Un code ajoute ${b} au nombre initial. Si le code est ${a+b}, quel était le nombre initial ?`, `A code adds ${b} to the original number. If the code is ${a+b}, what was the original number?`, `يضيف رمز ${b} إلى العدد الأصلي. إذا كان الناتج ${a+b} فما العدد الأصلي؟`); explanation = result(`${a+b} − ${b}`, answer); }
  } else {
    if (variant === 0) { answer = 2; prompt = tr(`Combien de lignes rendent P XOR Q vrai dans une table de vérité à deux variables ?`, `How many rows make P XOR Q true in a two-variable truth table?`, `كم صفًا يجعل P XOR Q صحيحة في جدول صدق بمتغيرين؟`); explanation = tr('Seules les paires vrai/faux et faux/vrai conviennent : 2.', 'Only true/false and false/true work: 2.', 'تتحقق في حالتي صحيح/خطأ وخطأ/صحيح فقط: 2.'); }
    else if (variant === 1) { answer = a*(a-1)/2; prompt = tr(`Combien de paires non ordonnées de personnes parmi ${a} personnes distinctes ?`, `How many unordered pairs can be chosen from ${a} distinct people?`, `كم زوجًا غير مرتب يمكن اختياره من ${a} أشخاص مختلفين؟`); explanation = result(`${a} × (${a} − 1) ÷ 2`, answer); }
    else if (variant === 2) { answer = 1; prompt = tr('P est faux et Q est vrai. Avec 1 pour vrai et 0 pour faux, combien vaut NOT P AND (P OR Q) ?', 'P is false and Q is true. Using 1 for true and 0 for false, what is NOT P AND (P OR Q)?', 'P خاطئة وQ صحيحة. باستعمال 1 للصحيح و0 للخطأ، كم NOT P AND (P OR Q)؟'); explanation = tr('NOT P et P OR Q sont vrais ; leur ET vaut donc 1.', 'NOT P and P OR Q are true, so their AND is 1.', 'كل من NOT P وP OR Q صحيحة؛ لذا AND تساوي 1.'); }
    else { answer = a; prompt = tr(`Deux entiers vérifient x + y = ${a+b} et x − y = ${a-b}. Quelle est l'unique valeur de x ?`, `Two integers satisfy x + y = ${a+b} and x − y = ${a-b}. What is the unique value of x?`, `يحقق عددان صحيحان x + y = ${a+b} وx − y = ${a-b}. ما القيمة الوحيدة لـ x؟`); explanation = result(`(${a+b} + (${a-b})) ÷ 2`, answer); }
  }
  return {prompt, answer, explanation};
}

/** Validated deterministic exercises; duplicate content is skipped, including recent history. */
export function generateSessionQuestions(kind: GeneratorKind, level: GeneratedLevel, seed: number, excluded: readonly string[] = [], count = 4): Question[] {
  const random = seededRandom(seed); const result: Question[] = []; const seen = new Set(excluded);
  for (let attempt = 0; attempt < 160 && result.length < count; attempt++) {
    const a = 2 + Math.floor(random()*8), b = 2 + Math.floor(random()*8), variant = (attempt + (seed >>> 0)) % 6;
    const data = exercise(kind, level, variant, a, b);
    const key = data.prompt.fr.trim().normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('fr');
    if (seen.has(key) || !Number.isFinite(data.answer)) continue;
    seen.add(key);
    const choices = [data.answer, data.answer + 1, data.answer + 2, data.answer + 3].map(String) as [string,string,string,string];
    if (new Set(choices).size !== 4) continue;
    result.push({id:`generated-${kind}-${level}-${variant}-${a}-${b}`, enonce:data.prompt, choix:choices, bonneReponse:0, explication:data.explanation});
  }
  return result;
}
