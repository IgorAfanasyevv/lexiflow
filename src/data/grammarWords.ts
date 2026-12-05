/* =========================================================================
 * Грамматические и служебные слова для вкладки «Грамматика».
 * distractors — похожие слова-ловушки для квиза: в примере exampleEn они НЕ подходят.
 * ========================================================================= */

export const GRAMMAR_CATEGORIES = [
  { id: 'linking', label: 'Связующие слова', en: 'Linking Words' },
  { id: 'degree', label: 'Степень и усиление', en: 'Degree & Intensifiers' },
  { id: 'stance', label: 'Вводные и оценка', en: 'Stance & Attitude' },
  { id: 'time', label: 'Время и порядок', en: 'Time & Sequence' },
  { id: 'prepositions', label: 'Предлоги и связки', en: 'Prepositions' },
  { id: 'quantifiers', label: 'Количество', en: 'Quantifiers' },
  { id: 'focus', label: 'Фокус и ограничение', en: 'Focus Words' },
] as const;

export type GrammarCategory = (typeof GRAMMAR_CATEGORIES)[number]['id'];
export type GrammarLevel = 'A2' | 'B1' | 'B2' | 'C1';

export interface GrammarWord {
  id: string;
  word: string;
  transcription: string;
  category: GrammarCategory;
  /** Смысловая функция, например «Уступка». */
  subCategory: string;
  level: GrammarLevel;
  translation: string;
  grammarNote: string;
  exampleEn: string;
  exampleRu: string;
  distractors: string[];
}

type Row = Omit<GrammarWord, 'id'>;

const ROWS: Row[] = [
  // ---- Связующие слова ----
  {
    word: 'however', transcription: '/haʊˈevə/', category: 'linking', subCategory: 'Противопоставление', level: 'B1',
    translation: 'однако',
    grammarNote: 'Начинает новое предложение (или стоит после точки с запятой) и выделяется запятой.',
    exampleEn: 'The plan looked perfect on paper. However, it failed in practice.',
    exampleRu: 'На бумаге план выглядел идеально. Однако на практике он провалился.',
    distractors: ['although', 'despite', 'whereas'],
  },
  {
    word: 'although', transcription: '/ɔːlˈðəʊ/', category: 'linking', subCategory: 'Уступка', level: 'B1',
    translation: 'хотя',
    grammarNote: 'Союз: после него идёт целое предложение с подлежащим и сказуемым.',
    exampleEn: 'Although it was raining, we went for a walk.',
    exampleRu: 'Хотя шёл дождь, мы пошли гулять.',
    distractors: ['despite', 'however', 'in spite of'],
  },
  {
    word: 'despite', transcription: '/dɪˈspaɪt/', category: 'linking', subCategory: 'Уступка', level: 'B1',
    translation: 'несмотря на',
    grammarNote: 'Предлог: после него существительное или глагол с -ing, и никакого of.',
    exampleEn: 'We went for a walk despite the rain.',
    exampleRu: 'Мы пошли гулять, несмотря на дождь.',
    distractors: ['although', 'however', 'even though'],
  },
  {
    word: 'in spite of', transcription: '/ɪn ˈspaɪt əv/', category: 'linking', subCategory: 'Уступка', level: 'B2',
    translation: 'несмотря на',
    grammarNote: 'Как despite, но обязательно с of; после — существительное или глагол с -ing.',
    exampleEn: 'In spite of feeling tired, she finished the report.',
    exampleRu: 'Несмотря на усталость, она закончила отчёт.',
    distractors: ['although', 'despite of', 'even though'],
  },
  {
    word: 'therefore', transcription: '/ˈðeəfɔː/', category: 'linking', subCategory: 'Следствие', level: 'B1',
    translation: 'поэтому, следовательно',
    grammarNote: 'Наречие-связка, формальнее so: обычно после точки или точки с запятой, дальше запятая.',
    exampleEn: 'The tickets sold out quickly; therefore, many fans stayed at home.',
    exampleRu: 'Билеты быстро раскупили, поэтому многие фанаты остались дома.',
    distractors: ['because', 'although', 'despite'],
  },
  {
    word: 'because of', transcription: '/bɪˈkɒz əv/', category: 'linking', subCategory: 'Причина', level: 'A2',
    translation: 'из-за',
    grammarNote: 'После него существительное или местоимение; если дальше целое предложение — нужно because.',
    exampleEn: 'The flight was cancelled because of the storm.',
    exampleRu: 'Рейс отменили из-за шторма.',
    distractors: ['because', 'so', 'although'],
  },
  {
    word: 'whereas', transcription: '/weərˈæz/', category: 'linking', subCategory: 'Контраст', level: 'B2',
    translation: 'тогда как, в то время как',
    grammarNote: 'Сравнивает два факта внутри одного предложения; перед ним обычно запятая.',
    exampleEn: 'My brother loves football, whereas I prefer tennis.',
    exampleRu: 'Мой брат обожает футбол, тогда как я предпочитаю теннис.',
    distractors: ['despite', 'therefore', 'because of'],
  },
  {
    word: 'moreover', transcription: '/mɔːrˈəʊvə/', category: 'linking', subCategory: 'Добавление', level: 'B2',
    translation: 'более того, кроме того',
    grammarNote: 'Формальная связка: начинает предложение, выделяется запятой и добавляет ещё более сильный довод.',
    exampleEn: 'The hotel was very expensive. Moreover, the rooms were small and dirty.',
    exampleRu: 'Отель был очень дорогим. Более того, номера были маленькими и грязными.',
    distractors: ['however', 'therefore', 'although'],
  },
  {
    word: 'in conclusion', transcription: '/ɪn kənˈkluːʒn/', category: 'linking', subCategory: 'Вывод', level: 'B1',
    translation: 'в заключение',
    grammarNote: 'Открывает итоговый вывод в эссе или выступлении; после него запятая.',
    exampleEn: 'In conclusion, regular exercise improves both health and mood.',
    exampleRu: 'В заключение: регулярные тренировки улучшают и здоровье, и настроение.',
    distractors: ['in addition', 'for instance', 'on the contrary'],
  },
  {
    word: 'unless', transcription: '/ənˈles/', category: 'linking', subCategory: 'Условие', level: 'B1',
    translation: 'если не',
    grammarNote: '= if … not: отрицание уже внутри, поэтому глагол после unless утвердительный.',
    exampleEn: "You won't pass the exam unless you study harder.",
    exampleRu: 'Ты не сдашь экзамен, если не будешь заниматься усерднее.',
    distractors: ['if', 'although', 'because'],
  },

  // ---- Степень и усиление ----
  {
    word: 'slightly', transcription: '/ˈslaɪtli/', category: 'degree', subCategory: 'Небольшая степень', level: 'B1',
    translation: 'слегка, немного',
    grammarNote: 'Ставится перед прилагательным и, в отличие от very, сочетается со сравнительной степенью: slightly bigger.',
    exampleEn: 'This jacket is slightly bigger than the other one.',
    exampleRu: 'Эта куртка немного больше, чем та.',
    distractors: ['very', 'utterly', 'absolutely'],
  },
  {
    word: 'fairly', transcription: '/ˈfeəli/', category: 'degree', subCategory: 'Умеренная степень', level: 'B1',
    translation: 'довольно, достаточно',
    grammarNote: 'Перед прилагательным или наречием; звучит нейтрально-позитивно и слабее, чем rather.',
    exampleEn: 'The test was fairly easy, so most students passed.',
    exampleRu: 'Тест был довольно лёгким, поэтому большинство сдали.',
    distractors: ['hardly', 'utterly', 'barely'],
  },
  {
    word: 'rather', transcription: '/ˈrɑːðə/', category: 'degree', subCategory: 'Заметная степень', level: 'B2',
    translation: 'довольно, скорее',
    grammarNote: 'Перед прилагательным, часто с оттенком неожиданности; в отличие от fairly и quite, сочетается с more / сравнительной степенью.',
    exampleEn: 'The film was rather more interesting than I expected.',
    exampleRu: 'Фильм оказался куда интереснее, чем я ожидал.',
    distractors: ['fairly', 'very', 'quite'],
  },
  {
    word: 'utterly', transcription: '/ˈʌtəli/', category: 'degree', subCategory: 'Полная степень', level: 'C1',
    translation: 'совершенно, абсолютно',
    grammarNote: 'С «крайними» прилагательными (exhausted, ridiculous, impossible), чаще с негативным оттенком.',
    exampleEn: 'After the twelve-hour shift, she felt utterly exhausted.',
    exampleRu: 'После двенадцатичасовой смены она была совершенно вымотана.',
    distractors: ['slightly', 'fairly', 'hardly'],
  },
  {
    word: 'extremely', transcription: '/ɪkˈstriːmli/', category: 'degree', subCategory: 'Сильная степень', level: 'B1',
    translation: 'чрезвычайно, крайне',
    grammarNote: 'С обычными прилагательными: extremely cold — но не extremely freezing (там absolutely).',
    exampleEn: 'It was extremely cold, so we stayed inside all day.',
    exampleRu: 'Было ужасно холодно, поэтому мы весь день сидели дома.',
    distractors: ['absolutely', 'utterly', 'slightly'],
  },
  {
    word: 'absolutely', transcription: '/ˈæbsəluːtli/', category: 'degree', subCategory: 'Полная степень', level: 'B1',
    translation: 'абсолютно, совершенно',
    grammarNote: 'С «крайними» прилагательными: absolutely freezing / delicious / amazing; very с ними не используют.',
    exampleEn: 'The food was absolutely delicious — we ordered seconds.',
    exampleRu: 'Еда была просто восхитительной — мы заказали добавку.',
    distractors: ['very', 'slightly', 'hardly'],
  },
  {
    word: 'hardly', transcription: '/ˈhɑːdli/', category: 'degree', subCategory: 'Почти отрицание', level: 'B2',
    translation: 'едва, почти не',
    grammarNote: 'Уже несёт отрицание — not рядом не ставят; стоит перед смысловым глаголом. Не путать с hard («усердно»).',
    exampleEn: 'I could hardly hear her because the music was so loud.',
    exampleRu: 'Я едва её слышал, потому что музыка была очень громкой.',
    distractors: ['hard', 'utterly', 'fairly'],
  },

  // ---- Вводные и оценка ----
  {
    word: 'apparently', transcription: '/əˈpærəntli/', category: 'stance', subCategory: 'С чужих слов', level: 'B1',
    translation: 'по-видимому, судя по всему',
    grammarNote: 'Сообщает информацию с чужих слов; в начале предложения с запятой или перед глаголом.',
    exampleEn: 'Apparently, the shop is closing next month — I read it online.',
    exampleRu: 'Судя по всему, магазин закрывается в следующем месяце — я прочитал в интернете.',
    distractors: ['undoubtedly', 'frankly', 'ironically'],
  },
  {
    word: 'undoubtedly', transcription: '/ʌnˈdaʊtɪdli/', category: 'stance', subCategory: 'Уверенность', level: 'B2',
    translation: 'несомненно',
    grammarNote: 'Подчёркивает полную уверенность; формальнее, чем definitely; в начале или перед глаголом.',
    exampleEn: 'She is undoubtedly the best player on the team — everyone agrees.',
    exampleRu: 'Она, несомненно, лучший игрок в команде — все согласны.',
    distractors: ['apparently', 'hopefully', 'hardly'],
  },
  {
    word: 'ironically', transcription: '/aɪˈrɒnɪkli/', category: 'stance', subCategory: 'Ирония', level: 'B2',
    translation: 'по иронии судьбы',
    grammarNote: 'Вводит факт, противоположный ожиданиям; в начале предложения с запятой.',
    exampleEn: 'Ironically, the fire station burned down last night.',
    exampleRu: 'По иронии судьбы, прошлой ночью сгорела пожарная часть.',
    distractors: ['hopefully', 'fortunately', 'obviously'],
  },
  {
    word: 'hopefully', transcription: '/ˈhəʊpfəli/', category: 'stance', subCategory: 'Надежда', level: 'B1',
    translation: 'надеюсь, будем надеяться',
    grammarNote: 'В начале предложения выражает надежду говорящего; дальше обычно будущее время.',
    exampleEn: 'Hopefully, the weather will be better tomorrow.',
    exampleRu: 'Надеюсь, завтра погода будет лучше.',
    distractors: ['ironically', 'frankly', 'admittedly'],
  },
  {
    word: 'frankly', transcription: '/ˈfræŋkli/', category: 'stance', subCategory: 'Откровенность', level: 'B2',
    translation: 'честно говоря',
    grammarNote: 'Предупреждает о прямом, иногда неприятном мнении; в начале предложения с запятой.',
    exampleEn: "Frankly, I don't care what they think of me.",
    exampleRu: 'Честно говоря, мне всё равно, что они обо мне думают.',
    distractors: ['hopefully', 'ironically', 'apparently'],
  },
  {
    word: 'actually', transcription: '/ˈæktʃuəli/', category: 'stance', subCategory: 'Уточнение', level: 'A2',
    translation: 'на самом деле',
    grammarNote: 'Исправляет ожидание или уточняет. Ложный друг: «актуальный» — это current / relevant.',
    exampleEn: "He looks strict, but he's actually very kind.",
    exampleRu: 'Он выглядит строгим, но на самом деле очень добрый.',
    distractors: ['currently', 'hopefully', 'frankly'],
  },
  {
    word: 'admittedly', transcription: '/ədˈmɪtɪdli/', category: 'stance', subCategory: 'Признание', level: 'C1',
    translation: 'надо признать',
    grammarNote: 'Признаёт слабое место своей позиции; дальше обычно идёт but с главным доводом.',
    exampleEn: "Admittedly, the plan is risky, but it's our only option.",
    exampleRu: 'Надо признать, план рискованный, но это наш единственный вариант.',
    distractors: ['hopefully', 'ironically', 'therefore'],
  },

  // ---- Время и порядок ----
  {
    word: 'meanwhile', transcription: '/ˈmiːnwaɪl/', category: 'time', subCategory: 'Одновременность', level: 'B1',
    translation: 'тем временем',
    grammarNote: 'Связывает два действия, идущих одновременно; в начале предложения с запятой.',
    exampleEn: 'Dad was cooking dinner. Meanwhile, the kids were setting the table.',
    exampleRu: 'Папа готовил ужин. Тем временем дети накрывали на стол.',
    distractors: ['eventually', 'previously', 'finally'],
  },
  {
    word: 'eventually', transcription: '/ɪˈventʃuəli/', category: 'time', subCategory: 'Итог', level: 'B1',
    translation: 'в конце концов',
    grammarNote: 'Результат после долгого времени или усилий. Ложный друг: «эвентуально» (возможно) — это possibly.',
    exampleEn: 'After three hours of searching, we eventually found the hotel.',
    exampleRu: 'После трёх часов поисков мы в конце концов нашли отель.',
    distractors: ['possibly', 'meanwhile', 'previously'],
  },
  {
    word: 'previously', transcription: '/ˈpriːviəsli/', category: 'time', subCategory: 'Предшествование', level: 'B2',
    translation: 'ранее, прежде',
    grammarNote: 'О времени до описываемого момента; формальнее, чем before; обычно с Past Simple или Past Perfect.',
    exampleEn: 'She works in Berlin now; previously, she lived in Rome.',
    exampleRu: 'Сейчас она работает в Берлине, а раньше жила в Риме.',
    distractors: ['eventually', 'meanwhile', 'afterwards'],
  },
  {
    word: 'until', transcription: '/ənˈtɪl/', category: 'time', subCategory: 'Предел во времени', level: 'A2',
    translation: 'до, пока (не)',
    grammarNote: 'Действие длится до какого-то момента; после until — настоящее время, даже если речь о будущем.',
    exampleEn: 'Please wait here until I come back.',
    exampleRu: 'Пожалуйста, подожди здесь, пока я не вернусь.',
    distractors: ['by', 'unless', 'during'],
  },
  {
    word: 'by the time', transcription: '/baɪ ðə ˈtaɪm/', category: 'time', subCategory: 'Срок', level: 'B2',
    translation: 'к тому времени, как',
    grammarNote: 'В главной части обычно Past Perfect или Future Perfect: by the time we arrived, the film had started.',
    exampleEn: 'By the time we arrived, the film had already started.',
    exampleRu: 'К тому времени, как мы пришли, фильм уже начался.',
    distractors: ['until', 'while', 'during'],
  },
  {
    word: 'afterwards', transcription: '/ˈɑːftəwədz/', category: 'time', subCategory: 'Последовательность', level: 'B1',
    translation: 'потом, после этого',
    grammarNote: 'Наречие — стоит само по себе, без дополнения: нельзя «afterwards dinner», нужно after dinner.',
    exampleEn: "Let's have dinner first and talk about it afterwards.",
    exampleRu: 'Давай сначала поужинаем, а поговорим об этом потом.',
    distractors: ['meanwhile', 'previously', 'until'],
  },
  {
    word: 'so far', transcription: '/səʊ ˈfɑː/', category: 'time', subCategory: 'До настоящего момента', level: 'B1',
    translation: 'пока что, до сих пор',
    grammarNote: 'Сигнал Present Perfect: So far, I have read two chapters.',
    exampleEn: 'So far, I have read two chapters of the book.',
    exampleRu: 'Пока что я прочитал две главы книги.',
    distractors: ['yet', 'eventually', 'previously'],
  },

  // ---- Предлоги и связки ----
  {
    word: 'according to', transcription: '/əˈkɔːdɪŋ tə/', category: 'prepositions', subCategory: 'Источник', level: 'B1',
    translation: 'согласно, по словам',
    grammarNote: 'После него — источник информации (the news, experts). «According to me» не говорят — нужно in my opinion.',
    exampleEn: 'According to the forecast, it will snow tomorrow.',
    exampleRu: 'Согласно прогнозу, завтра пойдёт снег.',
    distractors: ['due to', 'in terms of', 'instead of'],
  },
  {
    word: 'due to', transcription: '/ˈdjuː tə/', category: 'prepositions', subCategory: 'Причина', level: 'B2',
    translation: 'из-за, вследствие',
    grammarNote: 'Формальный синоним because of; после — существительное: due to the strike.',
    exampleEn: 'The train was delayed due to heavy snow.',
    exampleRu: 'Поезд задержался из-за сильного снегопада.',
    distractors: ['because', 'according to', 'in spite of'],
  },
  {
    word: 'instead of', transcription: '/ɪnˈsted əv/', category: 'prepositions', subCategory: 'Замена', level: 'B1',
    translation: 'вместо',
    grammarNote: 'После — существительное или глагол с -ing: instead of going. Без of instead стоит в конце предложения.',
    exampleEn: "Let's walk instead of taking the bus.",
    exampleRu: 'Давай пойдём пешком вместо того, чтобы ехать на автобусе.',
    distractors: ['instead', 'despite', 'according to'],
  },
  {
    word: 'in terms of', transcription: '/ɪn ˈtɜːmz əv/', category: 'prepositions', subCategory: 'Аспект', level: 'C1',
    translation: 'с точки зрения, в плане',
    grammarNote: 'Уточняет, по какому параметру сравниваем: in terms of price / quality / time.',
    exampleEn: 'In terms of price, the second phone is a better deal.',
    exampleRu: 'В плане цены второй телефон выгоднее.',
    distractors: ['according to', 'due to', 'instead of'],
  },
  {
    word: 'regardless of', transcription: '/rɪˈɡɑːdləs əv/', category: 'prepositions', subCategory: 'Независимость', level: 'C1',
    translation: 'независимо от',
    grammarNote: 'После — существительное или вопросное слово: regardless of the cost / of what they say.',
    exampleEn: "We'll go hiking regardless of the weather.",
    exampleRu: 'Мы пойдём в поход независимо от погоды.',
    distractors: ['according to', 'in terms of', 'instead of'],
  },
  {
    word: 'apart from', transcription: '/əˈpɑːt frəm/', category: 'prepositions', subCategory: 'Исключение', level: 'B1',
    translation: 'кроме, помимо',
    grammarNote: 'Может значить и «за исключением», и «вдобавок к» — смысл понятен из контекста.',
    exampleEn: 'Apart from Tom, everyone came to the party.',
    exampleRu: 'Кроме Тома, на вечеринку пришли все.',
    distractors: ['instead of', 'according to', 'due to'],
  },
  {
    word: 'on behalf of', transcription: '/ɒn bɪˈhɑːf əv/', category: 'prepositions', subCategory: 'Представительство', level: 'B2',
    translation: 'от имени',
    grammarNote: 'Действие совершается за кого-то или как его представитель; типично для писем и речей.',
    exampleEn: "I'm writing on behalf of my colleague, who is ill.",
    exampleRu: 'Я пишу от имени моего коллеги, который болен.',
    distractors: ['in terms of', 'due to', 'according to'],
  },

  // ---- Количество ----
  {
    word: 'neither', transcription: '/ˈnaɪðə/', category: 'quantifiers', subCategory: 'Ни один из двух', level: 'B1',
    translation: 'ни тот, ни другой',
    grammarNote: 'Только о двух предметах; глагол после neither утвердительный: neither answer is correct.',
    exampleEn: 'I tried on both dresses, but neither of them fitted me.',
    exampleRu: 'Я примерила оба платья, но ни одно мне не подошло.',
    distractors: ['none', 'either', 'both'],
  },
  {
    word: 'several', transcription: '/ˈsevrəl/', category: 'quantifiers', subCategory: 'Несколько', level: 'A2',
    translation: 'несколько',
    grammarNote: 'С исчисляемыми во множественном числе; больше, чем a couple, но не «много».',
    exampleEn: "I've been to London several times.",
    exampleRu: 'Я был в Лондоне несколько раз.',
    distractors: ['much', 'a little', 'every'],
  },
  {
    word: 'a few', transcription: '/ə ˈfjuː/', category: 'quantifiers', subCategory: 'Немного (исчисляемые)', level: 'A2',
    translation: 'несколько, немного',
    grammarNote: 'Только с исчисляемыми: a few — «есть немного», few без a — «мало, почти нет».',
    exampleEn: "Don't worry, we still have a few minutes before the train leaves.",
    exampleRu: 'Не волнуйся, у нас ещё есть несколько минут до отправления поезда.',
    distractors: ['a little', 'few', 'much'],
  },
  {
    word: 'a little', transcription: '/ə ˈlɪtl/', category: 'quantifiers', subCategory: 'Немного (неисчисляемые)', level: 'A2',
    translation: 'немного',
    grammarNote: 'С неисчисляемыми: a little time / money / sugar; little без a — «мало».',
    exampleEn: 'Could you add a little sugar to my tea?',
    exampleRu: 'Можешь добавить мне в чай немного сахара?',
    distractors: ['a few', 'many', 'several'],
  },
  {
    word: 'plenty of', transcription: '/ˈplenti əv/', category: 'quantifiers', subCategory: 'Много, с запасом', level: 'B1',
    translation: 'полно, много',
    grammarNote: 'И с исчисляемыми, и с неисчисляемыми; значит «более чем достаточно», в утвердительных предложениях.',
    exampleEn: "Don't rush — we have plenty of time.",
    exampleRu: 'Не спеши — у нас полно времени.',
    distractors: ['many', 'a few', 'several'],
  },
  {
    word: 'each', transcription: '/iːtʃ/', category: 'quantifiers', subCategory: 'Каждый по отдельности', level: 'A2',
    translation: 'каждый',
    grammarNote: 'Подчёркивает каждого по отдельности; после each — единственное число: each student has…',
    exampleEn: 'Each student has their own laptop.',
    exampleRu: 'У каждого студента свой ноутбук.',
    distractors: ['all', 'both', 'several'],
  },
  {
    word: 'hardly any', transcription: '/ˈhɑːdli ˈeni/', category: 'quantifiers', subCategory: 'Почти нет', level: 'B2',
    translation: 'почти нет, почти никаких',
    grammarNote: 'Отрицание уже внутри — not не добавляют; подходит и к исчисляемым, и к неисчисляемым.',
    exampleEn: 'There was hardly any milk left, so I bought more.',
    exampleRu: 'Молока почти не осталось, поэтому я купил ещё.',
    distractors: ['plenty of', 'a few', 'several'],
  },

  // ---- Фокус и ограничение ----
  {
    word: 'merely', transcription: '/ˈmɪəli/', category: 'focus', subCategory: 'Преуменьшение', level: 'C1',
    translation: 'всего лишь, просто',
    grammarNote: 'Преуменьшает значимость; формальнее, чем just; стоит перед тем, что ограничивает.',
    exampleEn: 'It was merely a suggestion, not an order.',
    exampleRu: 'Это было всего лишь предложение, а не приказ.',
    distractors: ['especially', 'even', 'mostly'],
  },
  {
    word: 'solely', transcription: '/ˈsəʊlli/', category: 'focus', subCategory: 'Исключительность', level: 'C1',
    translation: 'исключительно, единственно',
    grammarNote: '= only, но формальнее; часто в сочетаниях solely responsible / based solely on.',
    exampleEn: 'The decision was based solely on the test results.',
    exampleRu: 'Решение было принято исключительно по результатам теста.',
    distractors: ['especially', 'even', 'rather'],
  },
  {
    word: 'even', transcription: '/ˈiːvn/', category: 'focus', subCategory: 'Неожиданность', level: 'A2',
    translation: 'даже',
    grammarNote: 'Подчёркивает неожиданное; ставится перед словом, к которому относится, или перед глаголом.',
    exampleEn: 'Everyone was dancing — even my grandmother!',
    exampleRu: 'Танцевали все — даже моя бабушка!',
    distractors: ['only', 'merely', 'solely'],
  },
  {
    word: 'especially', transcription: '/ɪˈspeʃəli/', category: 'focus', subCategory: 'Выделение', level: 'B1',
    translation: 'особенно',
    grammarNote: 'Выделяет главный пример из группы; в начало предложения не ставится — там говорят In particular.',
    exampleEn: 'I love Italian food, especially pizza.',
    exampleRu: 'Я люблю итальянскую кухню, особенно пиццу.',
    distractors: ['merely', 'solely', 'instead'],
  },
  {
    word: 'mainly', transcription: '/ˈmeɪnli/', category: 'focus', subCategory: 'Преобладание', level: 'B1',
    translation: 'главным образом, в основном',
    grammarNote: 'Большая часть, но не всё; ставится перед глаголом или перед тем, что уточняет.',
    exampleEn: 'The audience was mainly teenagers, with a few parents.',
    exampleRu: 'Зрителями были в основном подростки и несколько родителей.',
    distractors: ['solely', 'merely', 'even'],
  },
];

export const GRAMMAR_WORDS: readonly GrammarWord[] = ROWS.map((r) => ({
  ...r,
  id: `g-${r.word.toLowerCase().replace(/[^a-z]+/g, '-')}`,
}));

export const categoryLabel = (id: GrammarCategory): string => GRAMMAR_CATEGORIES.find((c) => c.id === id)?.label ?? id;
