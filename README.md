# Checkpoint

Каталог знижок на ігри з різних магазинів. Дані надає [CheapShark API](https://apidocs.cheapshark.com/).

Стек: React, React Compiler, TypeScript, Vite, CSS-модулі.

## Запуск

```sh
npm install
npm run dev
```

Відкрий адресу, яку покаже термінал (зазвичай http://localhost:5173/game-deal-finder/).

## Команди

| Команда              | Що робить                               |
| -------------------- | --------------------------------------- |
| `npm run dev`        | Запускає сервер розробки                |
| `npm run build`      | Збирає застосунок у `dist`              |
| `npm run preview`    | Показує зібраний застосунок             |
| `npm run check`      | Перевіряє типи, ESLint, Prettier, тести |
| `npm run format`     | Форматує код                            |
| `npm run test:watch` | Запускає тести в режимі спостереження   |

TypeScript закріплено на 6.0, бо `typescript-eslint` ще не підтримує 7.x.
