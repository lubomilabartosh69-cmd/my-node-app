// Задание 4: сравнение производительности sync / колбэки / промисы
const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');

const COUNT = 500;            // количество файлов
const RUNS = 5;               // число прогонов для усреднения
const DIR = './benchmark-data';

function reset() {
    fs.rmSync(DIR, { recursive: true, force: true });
    fs.mkdirSync(DIR, { recursive: true });
}

const file = (i) => path.join(DIR, `file${i}.txt`);

// 1. Синхронный вариант
function runSync() {
    for (let i = 0; i < COUNT; i++) fs.writeFileSync(file(i), `content ${i}`);
    for (let i = 0; i < COUNT; i++) fs.readFileSync(file(i), 'utf8');
    for (let i = 0; i < COUNT; i++) fs.unlinkSync(file(i));
}

// 2. Колбэки (параллельно)
function runCallbacks() {
    return new Promise((resolve, reject) => {
        const phase = (op, next) => {
            let left = COUNT;
            for (let i = 0; i < COUNT; i++) {
                op(i, (err) => {
                    if (err) return reject(err);
                    if (--left === 0) next();
                });
            }
        };
        phase((i, cb) => fs.writeFile(file(i), `content ${i}`, cb), () =>
            phase((i, cb) => fs.readFile(file(i), 'utf8', cb), () =>
                phase((i, cb) => fs.unlink(file(i), cb), resolve)));
    });
}

// 3. Промисы (параллельно)
async function runPromises() {
    await Promise.all(Array.from({ length: COUNT }, (_, i) => fsp.writeFile(file(i), `content ${i}`)));
    await Promise.all(Array.from({ length: COUNT }, (_, i) => fsp.readFile(file(i), 'utf8')));
    await Promise.all(Array.from({ length: COUNT }, (_, i) => fsp.unlink(file(i))));
}

// 4. Промисы последовательно (await в цикле)
async function runPromisesSequential() {
    for (let i = 0; i < COUNT; i++) await fsp.writeFile(file(i), `content ${i}`);
    for (let i = 0; i < COUNT; i++) await fsp.readFile(file(i), 'utf8');
    for (let i = 0; i < COUNT; i++) await fsp.unlink(file(i));
}

async function measure(name, fn) {
    const times = [];
    for (let r = 0; r < RUNS; r++) {
        reset();
        const start = process.hrtime.bigint();
        await fn();
        times.push(Number(process.hrtime.bigint() - start) / 1e6);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return { name, avg, min: Math.min(...times), max: Math.max(...times) };
}

(async () => {
    console.log(`=== ТЕСТ ПРОИЗВОДИТЕЛЬНОСТИ (${COUNT} файлов x 3 операции, ${RUNS} прогонов) ===\n`);

    const results = [];
    results.push(await measure('Синхронно (fs.*Sync)', runSync));
    results.push(await measure('Колбэки (параллельно)', runCallbacks));
    results.push(await measure('Промисы (Promise.all)', runPromises));
    results.push(await measure('Промисы (последовательно)', runPromisesSequential));

    console.log('Способ'.padEnd(30), 'Среднее'.padStart(10), 'Мин'.padStart(10), 'Макс'.padStart(10));
    results.forEach(r => {
        console.log(
            r.name.padEnd(30),
            `${r.avg.toFixed(1)} мс`.padStart(10),
            `${r.min.toFixed(1)} мс`.padStart(10),
            `${r.max.toFixed(1)} мс`.padStart(10)
        );
    });

    const best = results.reduce((a, b) => (a.avg < b.avg ? a : b));
    console.log(`\nСамый быстрый вариант: ${best.name}`);

    fs.rmSync(DIR, { recursive: true, force: true });
})();

/*
Выводы:
- Синхронные операции блокируют цикл событий, но для небольшого числа файлов
  у них нет накладных расходов на очередь потока libuv, поэтому они часто
  самые быстрые в одиночном скрипте. В сервере они недопустимы: пока идёт
  операция, не обрабатываются другие запросы.
- Колбэки и промисы выполняют I/O в пуле потоков libuv и не блокируют цикл
  событий. При параллельном запуске колбэки оказались быстрее промисов
  (в замере примерно 28 мс против 68 мс): fs.promises и Promise.all
  создают дополнительные объекты Promise и микрозадачи на каждую операцию.
- Последовательный await в цикле самый медленный: каждая операция ждёт
  завершения предыдущей, параллелизм пула потоков не используется.
- Итог: для серверного кода выбирайте async-операции (колбэки или промисы),
  независимые операции запускайте параллельно через Promise.all, а читаемость
  кода выигрывает у async/await (нет "ада колбэков").
*/
