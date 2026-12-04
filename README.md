# LexiFlow — тренажёр английских слов B1–C2 / AMIRNET

React 18 + TypeScript (strict, без `any`) + Vite + Tailwind CSS + lucide-react.
Все данные (словарь, прогресс, статистика, дневная цель, тема) хранятся в `localStorage`.

## Запуск

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # проверка типов + production-сборка в dist/
npm run typecheck  # только tsc
```

В WebStorm: **File → Open** → папка проекта → `npm install` → запустить скрипт `dev` из `package.json`.

## Структура

```
src/
├── types.ts                      # WordItem, TrainingMode, UserStats, DailyLog, SRSLevel и др.
├── data/initialWords.ts          # стартовый словарь (20 академических слов и связок)
├── utils/
│   ├── learningHelpers.ts        # SRS, Левенштейн, gap-fill, анаграмма, «туман», варианты ответов, импорт списком
│   ├── statsHelpers.ts           # статистика, streak, дневные логи
│   └── validators.ts             # безопасный разбор localStorage / JSON-бэкапов (unknown → типы)
├── hooks/
│   ├── useLocalStorage.ts        # useLocalStorage<T> с валидацией и синхронизацией между вкладками
│   ├── useVocabularyStore.ts     # единое хранилище приложения
│   ├── useSpeech.ts              # Web Speech API
│   └── useHotkeys.ts             # горячие клавиши
├── context/StoreContext.tsx
├── components/
│   ├── Header.tsx                # счётчики, дневная цель, микро-сессия, вкладки
│   ├── ui.tsx                    # общие UI-компоненты
│   ├── dictionary/               # «Мой словарь»
│   ├── training/                 # «Тренировка»: выбор, раннер и 7 режимов в modes/
│   └── progress/                 # «Прогресс и аналитика»
├── App.tsx
└── main.tsx
```

## SRS

Уровни 0–5, интервалы: 0 → сразу, 1 → 1 день, 2 → 3 дня, 3 → 7, 4 → 14, 5 → 30 дней.
«Не помню» — −1 уровень и повтор в этой же сессии, «Трудно» — +1, «Легко» — +2.
В остальных режимах верный ответ = +1, ошибка = −1.

## Горячие клавиши

`Enter` — проверить / перевернуть / далее · `1–4` — вариант ответа (в карточках `1/2/3` — оценка) ·
`Space` (вне полей ввода) — озвучить слово · в анаграмме буквы набираются с клавиатуры, `Backspace` — стереть.
