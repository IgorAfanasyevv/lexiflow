import type { WordItem, WordTag } from '../types';

interface SeedWord {
  english: string;
  translations: string[];
  association: string;
  example: string;
  related: string;
  tag: WordTag;
}

/** Стартовый академический словарь (B1–C2 / AMIRNET). */
const SEED_WORDS: readonly SeedWord[] = [
  {
    english: 'nonetheless',
    translations: ['тем не менее', 'всё же'],
    association: '«НАН-ЗЕ-ЛЕС»: «Ну нет, лес!» — а мы тем не менее идём в лес.',
    example: 'The weather was terrible; nonetheless, we went hiking.',
    related: 'nevertheless (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'whereas',
    translations: ['тогда как', 'в то время как'],
    association: '«ВЭА-РАЗ»: где раз, а где два — сравниваем две разные вещи.',
    example: 'Some students prefer writing, whereas others learn better by listening.',
    related: 'while (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'moreover',
    translations: ['более того', 'кроме того'],
    association: 'MORE + OVER: «больше и сверх того» — добавляем ещё один довод.',
    example: 'The plan is cheap; moreover, it is easy to implement.',
    related: 'furthermore (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'overcome',
    translations: ['преодолеть', 'побороть'],
    association: 'OVER (над) + COME (прийти): перешагнуть поверх препятствия.',
    example: 'She managed to overcome her fear of public speaking.',
    related: 'give up (антоним)',
    tag: 'B1-B2',
  },
  {
    english: 'meager',
    translations: ['скудный', 'мизерный'],
    association: '«МИГ-ер»: еды хватило на один миг — скудная порция.',
    example: 'They lived on a meager salary for years.',
    related: 'abundant (антоним)',
    tag: 'C1-C2',
  },
  {
    english: 'reluctant',
    translations: ['неохотный', 'нежелающий'],
    association: '«РЕЛАКС-тант»: хочется релаксировать, поэтому всё делаю неохотно.',
    example: 'He was reluctant to admit his mistake.',
    related: 'willing (антоним)',
    tag: 'B1-B2',
  },
  {
    english: 'facilitate',
    translations: ['облегчать', 'способствовать'],
    association: 'FACIL ≈ франц. facile «лёгкий»: делать задачу лёгкой.',
    example: 'Good lighting can facilitate learning in the classroom.',
    related: 'hinder (антоним)',
    tag: 'C1-C2',
  },
  {
    english: 'thriving',
    translations: ['процветающий', 'преуспевающий'],
    association: '«С-ДРАЙВ-ing»: бизнес с драйвом — процветающий.',
    example: 'The town has a thriving tourist industry.',
    related: 'flourishing (синоним)',
    tag: 'C1-C2',
  },
  {
    english: 'drawback',
    translations: ['недостаток', 'минус'],
    association: 'DRAW (тянуть) + BACK (назад): то, что тянет назад.',
    example: 'The main drawback of the plan is its high cost.',
    related: 'advantage (антоним)',
    tag: 'B1-B2',
  },
  {
    english: 'however',
    translations: ['однако', 'тем не менее'],
    association: 'HOW + EVER: «как бы то ни было» — однако.',
    example: 'The test was hard. However, most students passed.',
    related: 'but (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'albeit',
    translations: ['хотя', 'пусть и'],
    association: 'ALL BE IT: «пусть всё будет так» — хоть и с оговоркой.',
    example: 'He accepted the job, albeit reluctantly.',
    related: 'although (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'accelerate',
    translations: ['ускорять', 'ускоряться'],
    association: 'Акселератор — педаль газа: ускоряет машину.',
    example: 'The government wants to accelerate economic growth.',
    related: 'slow down (антоним)',
    tag: 'B1-B2',
  },
  {
    english: 'endurance',
    translations: ['выносливость', 'стойкость'],
    association: 'EN-DURA-nce: дюраль — прочный металл, долго выдерживает нагрузку.',
    example: 'Marathon running requires great endurance.',
    related: 'stamina (синоним)',
    tag: 'C1-C2',
  },
  {
    english: 'swiftly',
    translations: ['быстро', 'стремительно'],
    association: 'Swift — стриж: летит стремительно.',
    example: 'The firefighters acted swiftly to save the building.',
    related: 'slowly (антоним)',
    tag: 'B1-B2',
  },
  {
    english: 'crucial',
    translations: ['решающий', 'ключевой', 'крайне важный'],
    association: '«КРУ-шиал»: круче всего — ключевой момент, перекрёсток (cross) решений.',
    example: 'Sleep plays a crucial role in memory.',
    related: 'vital (синоним)',
    tag: 'B1-B2',
  },
  {
    english: 'furthermore',
    translations: ['кроме того', 'к тому же'],
    association: 'FURTHER + MORE: «дальше и больше» — ещё один аргумент.',
    example: 'The flat is spacious; furthermore, it is close to the station.',
    related: 'moreover (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'consequently',
    translations: ['следовательно', 'в результате'],
    association: 'CONSEQUENCE — последствие: «как следствие».',
    example: 'He missed the bus and consequently arrived late.',
    related: 'therefore (синоним)',
    tag: 'Linking Words',
  },
  {
    english: 'abundant',
    translations: ['обильный', 'изобильный'],
    association: '«А-БАНДА»: целая банда фруктов на столе — изобилие.',
    example: 'The region has abundant natural resources.',
    related: 'meager (антоним)',
    tag: 'C1-C2',
  },
  {
    english: 'inevitable',
    translations: ['неизбежный'],
    association: 'IN (не) + EVITA (лат. evitare «избегать»): не избежать.',
    example: 'Change is inevitable in any organization.',
    related: 'avoidable (антоним)',
    tag: 'C1-C2',
  },
  {
    english: 'diminish',
    translations: ['уменьшаться', 'ослабевать'],
    association: '«ДЫМ-иниш»: дым рассеивается — постепенно уменьшается.',
    example: 'The pain gradually diminished after the treatment.',
    related: 'increase (антоним)',
    tag: 'C1-C2',
  },
];

export function createInitialWords(now: number = Date.now()): WordItem[] {
  return SEED_WORDS.map((seed, index) => ({
    id: `seed-${index + 1}`,
    english: seed.english,
    transcription: '',
    translations: [...seed.translations],
    association: seed.association,
    example: seed.example,
    related: seed.related,
    tag: seed.tag,
    level: 0,
    nextReview: now,
    lastReviewed: null,
    correctCount: 0,
    wrongCount: 0,
    createdAt: now - index,
    lessonIds: [],
  }));
}
