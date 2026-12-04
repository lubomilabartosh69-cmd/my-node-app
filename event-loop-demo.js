// Задание 4: порядок выполнения асинхронных операций

setTimeout(() => {
  console.log('1. setTimeout');
}, 0);

setImmediate(() => {
  console.log('2. setImmediate');
});

process.nextTick(() => {
  console.log('3. process.nextTick');
});

Promise.resolve().then(() => {
  console.log('4. Promise.then');
});

console.log('5. Синхронный код');

/*
Порядок вывода:
  5. Синхронный код
  3. process.nextTick
  4. Promise.then
  1. setTimeout
  2. setImmediate

Объяснение:
1) Сначала выполняется весь синхронный код главного модуля (call stack),
   поэтому первым печатается "5. Синхронный код". Остальные колбэки лишь
   ставятся в соответствующие очереди.
2) Когда стек опустел, но ДО перехода к фазам цикла событий, Node.js
   обрабатывает очередь process.nextTick — она имеет наивысший приоритет
   ("3. process.nextTick").
3) Сразу после неё обрабатывается очередь микрозадач (microtask queue)
   промисов: "4. Promise.then".
4) Затем начинается цикл событий. Фаза timers выполняет просроченные
   таймеры: setTimeout(…, 0) (на деле минимум 1 мс) — "1. setTimeout".
5) После фаз pending callbacks и poll наступает фаза check, где
   выполняются колбэки setImmediate — "2. setImmediate".

Примечание: если setTimeout(0) и setImmediate вызваны из главного модуля,
порядок между ними теоретически зависит от производительности процесса
(таймер может ещё не успеть "истечь" к первой итерации цикла). Внутри
I/O-колбэка setImmediate всегда выполняется раньше setTimeout.
*/
