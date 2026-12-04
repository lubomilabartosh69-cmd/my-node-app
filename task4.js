/**
 * Задание 4. Потоковая обработка данных (вариант 1)
 *
 * 1. Генерирует data_1.txt (100 000 строк), если файла нет.
 * 2. Читает файл потоком (буфер 64 КБ), не загружая его целиком в память,
 *    считает сумму, среднее, максимум, минимум, количество строк.
 * 3. Записывает результаты в processed_1.txt, показывает прогресс каждые 10%.
 *
 * Дополнительное условие (варианты 1-5): посчитать количество чётных и нечётных чисел.
 */
const fs = require('fs/promises');
const { createReadStream, createWriteStream } = require('fs');
const { once } = require('events');
const path = require('path');

const VARIANT = 1;
const LINES_COUNT = 100000;
const BUFFER_SIZE = 64 * 1024; // 64 КБ

const DATA_PATH = path.join('.', `data_${VARIANT}.txt`);
const RESULT_PATH = path.join('.', `processed_${VARIANT}.txt`);

const fmt = (n) => n.toLocaleString('en-US');

/** Проверяет существование файла (асинхронно) */
async function exists(filePath) {
    try {
        await fs.access(filePath);
        return true;
    } catch {
        return false;
    }
}

/**
 * Генерация файла через поток записи с учётом backpressure
 * Формат строки: "номер, случайное_число, Вариант N"
 */
async function generateFile() {
    const ws = createWriteStream(DATA_PATH, { encoding: 'utf8' });
    ws.on('error', (err) => { throw err; });

    for (let i = 1; i <= LINES_COUNT; i++) {
        const random = Math.floor(Math.random() * 1000) + 1; // 1..1000
        const ok = ws.write(`${i}, ${random}, Вариант ${VARIANT}\n`);
        // Если внутренний буфер заполнен - ждём освобождения
        if (!ok) await once(ws, 'drain');
    }
    ws.end();
    await once(ws, 'finish');
    console.log(`Файл ${path.basename(DATA_PATH)} сгенерирован (${fmt(LINES_COUNT)} строк)`);
}

async function main() {
    const startTime = process.hrtime.bigint();

    try {
        // ---- 1. Генерация файла, если его нет ----
        if (!(await exists(DATA_PATH))) {
            await generateFile();
        }

        const { size: fileSize } = await fs.stat(DATA_PATH);
        console.log(`📊 Обработка файла: ${path.basename(DATA_PATH)}`);
        console.log(`Размер файла: ${(fileSize / 1024 / 1024).toFixed(1)} МБ\n`);

        // ---- 2. Потоковая обработка ----
        const stats = {
            lines: 0,
            sum: 0,
            max: -Infinity,
            min: Infinity,
            even: 0,
            odd: 0,
            invalid: 0
        };

        const processLine = (line) => {
            if (line.trim() === '') return;
            const parts = line.split(',');
            const value = parseInt(parts[1], 10);
            stats.lines++;
            if (Number.isNaN(value)) {
                stats.invalid++;
                return;
            }
            stats.sum += value;
            if (value > stats.max) stats.max = value;
            if (value < stats.min) stats.min = value;
            if (value % 2 === 0) stats.even++; else stats.odd++;
        };

        // Читаем потоком с буфером 64 КБ: в памяти только текущий кусок + остаток строки
        const rs = createReadStream(DATA_PATH, { encoding: 'utf8', highWaterMark: BUFFER_SIZE });
        let leftover = '';
        let bytesRead = 0;
        let nextPercent = 10;

        for await (const chunk of rs) {
            bytesRead += Buffer.byteLength(chunk);
            const lines = (leftover + chunk).split('\n');
            leftover = lines.pop(); // последняя строка может быть неполной
            for (const line of lines) processLine(line);

            // Прогресс каждые 10%
            while (nextPercent <= 100 && (bytesRead / fileSize) * 100 >= nextPercent) {
                console.log(`⏳ Прогресс: ${nextPercent}% (${fmt(stats.lines)} строк обработано)`);
                nextPercent += 10;
            }
        }
        if (leftover) processLine(leftover);
        while (nextPercent <= 100) { // на случай округления
            console.log(`⏳ Прогресс: ${nextPercent}% (${fmt(stats.lines)} строк обработано)`);
            nextPercent += 10;
        }

        // ---- 3. Результаты ----
        const average = stats.lines - stats.invalid > 0
            ? stats.sum / (stats.lines - stats.invalid)
            : 0;

        const resultLines = [
            `Всего строк: ${fmt(stats.lines)}`,
            `Сумма чисел: ${fmt(stats.sum)}`,
            `Среднее значение: ${average.toFixed(2)}`,
            `Максимальное число: ${stats.max}`,
            `Минимальное число: ${stats.min}`,
            `Чётных чисел: ${fmt(stats.even)}`,
            `Нечётных чисел: ${fmt(stats.odd)}`
        ];
        if (stats.invalid > 0) resultLines.push(`Некорректных строк: ${stats.invalid}`);

        console.log('\n✅ Обработка завершена!');
        console.log('📊 Результаты:');
        resultLines.forEach((l) => console.log(`  - ${l}`));

        // Запись результатов через поток записи
        const ws = createWriteStream(RESULT_PATH, { encoding: 'utf8' });
        ws.end(resultLines.join('\n') + '\n');
        await once(ws, 'finish');
        console.log(`\n📄 Результаты сохранены в: ${path.basename(RESULT_PATH)}`);

        const seconds = Number(process.hrtime.bigint() - startTime) / 1e9;
        console.log(`⏱ Время выполнения: ${seconds.toFixed(2)} сек`);
    } catch (err) {
        console.error(`Ошибка при обработке файла: ${err.message}`);
        process.exitCode = 1;
    }
}

main();
