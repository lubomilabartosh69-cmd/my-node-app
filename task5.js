/**
 * Задание 5. Копирование и синхронизация (вариант 1)
 *
 * 1. Создаёт тестовую структуру source_1 (20 файлов, 3 подпапки, manifest.json).
 * 2. Копирует её в backup_1 с фильтрацией:
 *      - .txt, .js, .json            -> потоковое копирование;
 *      - .jpg, .png, .gif и прочие   -> обычное копирование;
 *      - файлы > 1 МБ                -> копирование чанками по 512 КБ.
 *    Структура папок сохраняется, выводится прогресс.
 * 3. Сравнивает source_1 и backup_1 (добавленные, удалённые, изменённые файлы)
 *    и пишет отчёт sync_report_1.txt.
 *
 * Дополнительное условие (варианты 1-5): при копировании сжимать текстовые файлы
 * (удалять лишние пробелы).
 */
const fs = require('fs/promises');
const { createReadStream, createWriteStream } = require('fs');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const crypto = require('crypto');
const path = require('path');

const VARIANT = 1;
const SOURCE_DIR = path.join('.', `source_${VARIANT}`);
const BACKUP_DIR = path.join('.', `backup_${VARIANT}`);
const REPORT_PATH = path.join('.', `sync_report_${VARIANT}.txt`);

const KB = 1024;
const MB = 1024 * 1024;
const CHUNK_SIZE = 512 * KB; // размер чанка для больших файлов
const BIG_FILE = 1 * MB;     // порог "большого" файла

const STREAM_EXT = ['.txt', '.js', '.json'];            // копируем потоками
const IMAGE_EXT = ['.jpg', '.png', '.gif'];             // копируем обычным способом
const TEXT_EXT = ['.txt', '.js', '.json', '.md', '.csv']; // текстовые - сжимаем пробелы

const isText = (file) => TEXT_EXT.includes(path.extname(file).toLowerCase());

function formatSize(bytes) {
    if (bytes >= MB) return `${(bytes / MB).toFixed(1)} МБ`;
    if (bytes >= KB) return `${Math.round(bytes / KB)} КБ`;
    return `${bytes} Б`;
}

function filesWord(n) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'файл';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'файла';
    return 'файлов';
}

// ============================================================
// Сжатие текста: удаление лишних пробелов
// ============================================================

/** Схлопывает повторяющиеся пробелы/табы и убирает пробелы по краям строки */
const compressLine = (line) => line.replace(/[ \t]+/g, ' ').trim();

/** Потоковое сжатие: обрабатывает данные построчно, держит в памяти только хвост чанка */
function createCompressStream() {
    let leftover = '';
    return new Transform({
        decodeStrings: false,
        transform(chunk, enc, cb) {
            const lines = (leftover + chunk).split('\n');
            leftover = lines.pop(); // последняя строка может быть неполной
            cb(null, lines.map(compressLine).join('\n') + (lines.length ? '\n' : ''));
        },
        flush(cb) {
            cb(null, leftover ? compressLine(leftover) : '');
        }
    });
}

// ============================================================
// Шаг 1. Создание тестовой структуры
// ============================================================

/** Генерирует текст заданного размера со "лишними" пробелами */
function makeText(size, label) {
    const line = `${label}:   строка   с   лишними     пробелами   \n`;
    return line.repeat(Math.ceil(size / Buffer.byteLength(line))).slice(0, size);
}

async function createTestStructure() {
    // Чистим результаты предыдущих запусков
    await fs.rm(SOURCE_DIR, { recursive: true, force: true });
    await fs.rm(BACKUP_DIR, { recursive: true, force: true });

    // 3 подпапки
    for (const sub of ['docs', 'scripts', 'media']) {
        await fs.mkdir(path.join(SOURCE_DIR, sub), { recursive: true });
    }

    // 20 файлов (кроме manifest.json): [путь, тип содержимого, размер]
    const spec = [
        // корень (8)
        ['readme.txt', 'text', 2 * KB],
        ['notes.txt', 'text', 5 * KB],
        ['config.json', 'json', 1 * KB],
        ['app.js', 'text', 8 * KB],
        ['data.csv', 'text', 40 * KB],
        ['big_log.txt', 'text', 1200 * KB],   // > 1 МБ
        ['photo.jpg', 'binary', 200 * KB],
        ['archive.bin', 'binary', 300 * KB],
        // docs (4)
        ['docs/guide.txt', 'text', 12 * KB],
        ['docs/spec.json', 'json', 3 * KB],
        ['docs/report.md', 'text', 6 * KB],
        ['docs/todo.txt', 'text', 1 * KB],
        // scripts (4)
        ['scripts/main.js', 'text', 10 * KB],
        ['scripts/utils.js', 'text', 4 * KB],
        ['scripts/build.js', 'text', 3 * KB],
        ['scripts/settings.json', 'json', 2 * KB],
        // media (4)
        ['media/logo.png', 'binary', 50 * KB],
        ['media/banner.gif', 'binary', 120 * KB],
        ['media/cover.jpg', 'binary', 1500 * KB], // > 1 МБ
        ['media/sound.wav', 'binary', 100 * KB]
    ];

    const manifest = [];
    for (const [rel, type, size] of spec) {
        const filePath = path.join(SOURCE_DIR, rel);
        if (type === 'binary') {
            await fs.writeFile(filePath, crypto.randomBytes(size));
        } else if (type === 'json') {
            const obj = { name: rel, items: Array.from({ length: Math.ceil(size / 40) }, (_, i) => ({ id: i, value: 'x' })) };
            await fs.writeFile(filePath, JSON.stringify(obj, null, 4), 'utf8');
        } else {
            await fs.writeFile(filePath, makeText(size, rel), 'utf8');
        }
        const { size: realSize, birthtime } = await fs.stat(filePath);
        manifest.push({
            path: rel,
            extension: path.extname(rel),
            size: realSize,
            created: birthtime.toISOString()
        });
    }

    // manifest.json с описанием всех файлов
    await fs.writeFile(
        path.join(SOURCE_DIR, 'manifest.json'),
        JSON.stringify({ variant: VARIANT, totalFiles: manifest.length, files: manifest }, null, 2),
        'utf8'
    );
    console.log(`Тестовая структура создана: ${SOURCE_DIR} (${manifest.length} файлов, 3 подпапки, manifest.json)\n`);
}

// ============================================================
// Вспомогательные функции обхода
// ============================================================

/**
 * Рекурсивно собирает все файлы директории
 * @returns {Promise<Map<string, {abs: string, size: number}>>} ключ - относительный путь (через /)
 */
async function listFiles(root, current = root, result = new Map()) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
        const abs = path.join(current, entry.name);
        if (entry.isDirectory()) {
            await listFiles(root, abs, result);
        } else if (entry.isFile()) {
            const { size } = await fs.stat(abs);
            result.set(path.relative(root, abs).split(path.sep).join('/'), { abs, size });
        }
    }
    return result;
}

/** Выбор способа копирования */
function chooseMethod(file, size) {
    if (size > BIG_FILE) return 'chunked';
    if (STREAM_EXT.includes(path.extname(file).toLowerCase())) return 'stream';
    return 'regular';
}

const METHOD_TITLE = {
    stream: 'потоковое копирование',
    regular: 'обычное копирование',
    chunked: 'копирование чанками по 512 КБ'
};

// ============================================================
// Шаг 2. Копирование с фильтрацией
// ============================================================

/** Копирование файла чанками по 512 КБ (для бинарных файлов) */
async function copyBinaryChunked(src, dst) {
    const input = await fs.open(src, 'r');
    const output = await fs.open(dst, 'w');
    try {
        const buffer = Buffer.alloc(CHUNK_SIZE);
        let position = 0;
        while (true) {
            const { bytesRead } = await input.read(buffer, 0, CHUNK_SIZE, position);
            if (bytesRead === 0) break;
            await output.write(buffer, 0, bytesRead);
            position += bytesRead;
        }
    } finally {
        await input.close();
        await output.close();
    }
}

/**
 * Копирует один файл выбранным способом.
 * Текстовые файлы при копировании сжимаются (дополнительное условие варианта 1).
 */
async function copyOne(src, dst, method) {
    const text = isText(src);

    if (method === 'chunked') {
        if (text) {
            // Текст: поток с чанками 512 КБ + сжатие пробелов
            await pipeline(
                createReadStream(src, { encoding: 'utf8', highWaterMark: CHUNK_SIZE }),
                createCompressStream(),
                createWriteStream(dst)
            );
        } else {
            await copyBinaryChunked(src, dst);
        }
    } else if (method === 'stream') {
        // .txt/.js/.json - обычные потоки (буфер по умолчанию 64 КБ)
        await pipeline(
            createReadStream(src, { encoding: 'utf8' }),
            createCompressStream(),
            createWriteStream(dst)
        );
    } else if (text) {
        // Прочие текстовые (md, csv) - небольшие, читаем целиком и сжимаем
        const content = await fs.readFile(src, 'utf8');
        await fs.writeFile(dst, content.split('\n').map(compressLine).join('\n'), 'utf8');
    } else {
        // Изображения и прочие бинарные - обычное копирование
        await fs.copyFile(src, dst);
    }
}

async function copyWithFilter() {
    const startTime = process.hrtime.bigint();
    const files = await listFiles(SOURCE_DIR);

    console.log(`📂 Исходная директория: ${path.basename(SOURCE_DIR)}`);
    console.log(`📂 Директория назначения: ${path.basename(BACKUP_DIR)}\n`);
    console.log(`📋 Обнаружено файлов: ${files.size}`);

    // Группировка по расширению и способу копирования (для вывода)
    const groups = {};
    for (const [rel, { size }] of files) {
        const ext = path.extname(rel).toLowerCase() || '(без расширения)';
        const method = chooseMethod(rel, size);
        const key = `${ext}|${method}`;
        if (!groups[key]) groups[key] = { ext, method, count: 0, size: 0 };
        groups[key].count++;
        groups[key].size += size;
    }
    const groupList = Object.values(groups).sort((a, b) => a.ext.localeCompare(b.ext) || a.method.localeCompare(b.method));
    groupList.forEach((g, i) => {
        const branch = i === groupList.length - 1 ? '└──' : '├──';
        console.log(`${branch} 📄 ${g.ext}: ${g.count} ${filesWord(g.count)} (${formatSize(g.size)}) - ${METHOD_TITLE[g.method]}`);
    });
    console.log('');

    // Копирование
    const stat = { copied: 0, stream: 0, regular: 0, chunked: 0, totalSize: 0 };
    let done = 0;
    for (const [rel, { abs, size }] of files) {
        const dst = path.join(BACKUP_DIR, rel);
        await fs.mkdir(path.dirname(dst), { recursive: true }); // сохраняем структуру папок
        const method = chooseMethod(rel, size);
        await copyOne(abs, dst, method);

        stat.copied++;
        stat[method]++;
        stat.totalSize += size;
        done++;
        if (done % 5 === 0 || done === files.size) {
            console.log(`⏳ Прогресс копирования: ${done}/${files.size} файлов`);
        }
    }

    const seconds = Number(process.hrtime.bigint() - startTime) / 1e9;
    console.log('\n✅ Копирование завершено!');
    console.log('📊 Статистика:');
    console.log(`  - Скопировано файлов: ${stat.copied}`);
    console.log(`  - Потоковое копирование: ${stat.stream} ${filesWord(stat.stream)}`);
    console.log(`  - Обычное копирование: ${stat.regular} ${filesWord(stat.regular)}`);
    console.log(`  - Копирование чанками (> 1 МБ): ${stat.chunked} ${filesWord(stat.chunked)}`);
    console.log(`  - Общий размер: ${formatSize(stat.totalSize)}`);
    console.log(`  - Время выполнения: ${seconds.toFixed(2)} сек`);
}

// ============================================================
// Шаг 3. Синхронизация (сравнение директорий)
// ============================================================

/**
 * MD5 файла потоком. Для текстовых файлов источника хэш считается от
 * "сжатого" содержимого - так его можно сравнить с копией в backup.
 */
async function hashFile(filePath, compress) {
    const hash = crypto.createHash('md5');
    const source = createReadStream(filePath, compress ? { encoding: 'utf8' } : {});
    const sink = async function (stream) {
        for await (const chunk of stream) hash.update(chunk);
    };
    if (compress) {
        await pipeline(source, createCompressStream(), sink);
    } else {
        await pipeline(source, sink);
    }
    return hash.digest('hex');
}

async function compareDirs() {
    const src = await listFiles(SOURCE_DIR);
    const dst = await listFiles(BACKUP_DIR);

    const added = [];     // есть в source, нет в backup (новые)
    const deleted = [];   // есть в backup, нет в source (удалены из source)
    const modified = [];  // есть в обоих, но содержимое отличается
    let same = 0;

    for (const [rel, info] of src) {
        if (!dst.has(rel)) {
            added.push(rel);
            continue;
        }
        const compress = isText(rel);
        const [srcHash, dstHash] = await Promise.all([
            hashFile(info.abs, compress),
            hashFile(dst.get(rel).abs, false)
        ]);
        if (srcHash === dstHash) {
            same++;
        } else {
            modified.push(rel);
        }
    }
    for (const rel of dst.keys()) {
        if (!src.has(rel)) deleted.push(rel);
    }

    console.log('\n🔄 Сравнение директорий:');
    console.log(`  - Совпадают: ${same} ${filesWord(same)}`);
    console.log(`  - Изменены: ${modified.length} ${filesWord(modified.length)} (содержимое)`);
    console.log(`  - Добавлены: ${added.length} ${filesWord(added.length)}`);
    console.log(`  - Удалены: ${deleted.length} ${filesWord(deleted.length)}`);

    // Отчёт sync_report_1.txt
    const list = (title, arr) => [`${title} (${arr.length}):`, ...(arr.length ? arr.map((f) => `  - ${f}`) : ['  (нет)'])];
    const report = [
        `Отчёт синхронизации (вариант ${VARIANT})`,
        `Дата: ${new Date().toISOString()}`,
        `Источник: ${path.basename(SOURCE_DIR)}`,
        `Копия: ${path.basename(BACKUP_DIR)}`,
        '',
        `Совпадают: ${same}`,
        '',
        ...list('Изменены', modified),
        '',
        ...list('Добавлены (есть в source, нет в backup)', added),
        '',
        ...list('Удалены (есть в backup, нет в source)', deleted),
        ''
    ].join('\n');
    await fs.writeFile(REPORT_PATH, report, 'utf8');
    console.log(`\n📄 Отчет сохранен: ${path.basename(REPORT_PATH)}`);
}

/** Эмуляция изменений в источнике после резервного копирования */
async function simulateChanges() {
    console.log('\n✏️  Эмуляция изменений в source_1:');
    await fs.appendFile(path.join(SOURCE_DIR, 'docs', 'guide.txt'), 'Новая строка в конце файла\n', 'utf8');
    console.log('  - изменён docs/guide.txt');
    await fs.writeFile(path.join(SOURCE_DIR, 'scripts', 'settings.json'), '{"changed": true}', 'utf8');
    console.log('  - изменён scripts/settings.json');
    await fs.writeFile(path.join(SOURCE_DIR, 'new_file.txt'), 'Новый файл\n', 'utf8');
    console.log('  - добавлен new_file.txt');
    await fs.rm(path.join(SOURCE_DIR, 'scripts', 'build.js'));
    console.log('  - удалён scripts/build.js');
}

async function main() {
    try {
        await createTestStructure();
        await copyWithFilter();
        await simulateChanges();
        await compareDirs();
    } catch (err) {
        console.error(`Ошибка: ${err.message}`);
        process.exitCode = 1;
    }
}

main();
