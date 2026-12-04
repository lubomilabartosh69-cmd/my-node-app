/**
 * Задание 3. Поиск и фильтрация файлов (вариант 1)
 *
 * Запуск: node task3.js [путь_к_директории]
 * Если путь не указан - анализируется текущая директория.
 *
 * Дополнительное условие (варианты 1-5): игнорировать файлы размером более 10 МБ.
 */
const fs = require('fs/promises');
const path = require('path');

const VARIANT = 1;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 МБ
const REPORT_PATH = path.join('.', `report_${VARIANT}.json`);

/** Форматирует размер в байтах в удобный вид (Б, КБ, МБ) */
function formatSize(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} МБ`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${bytes} Б`;
}

/** Склонение слова "файл" */
function filesWord(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'файл';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'файла';
    return 'файлов';
}

/**
 * Рекурсивно сканирует директорию
 * @param {string} dir - текущая директория
 * @param {Object} ctx - накопитель статистики
 */
async function scan(dir, ctx) {
    let entries;
    try {
        entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
        // Нет доступа или папка исчезла - запоминаем ошибку и идём дальше
        ctx.errors.push({ path: dir, error: err.message });
        return;
    }

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            ctx.folders++;
            await scan(fullPath, ctx);
        } else if (entry.isFile()) {
            // Свой отчёт из прошлых запусков не учитываем
            if (entry.name === path.basename(REPORT_PATH)) continue;
            try {
                const { size } = await fs.stat(fullPath);

                // Вариант 1-5: игнорируем файлы > 10 МБ
                if (size > MAX_FILE_SIZE) {
                    ctx.ignored++;
                    continue;
                }

                const ext = path.extname(entry.name).toLowerCase() || '(без расширения)';
                ctx.files.push({ name: entry.name, path: fullPath, size, ext });
            } catch (err) {
                ctx.errors.push({ path: fullPath, error: err.message });
            }
        }
        // Символические ссылки и прочие типы пропускаем
    }
}

async function main() {
    const targetDir = process.argv[2] || '.';

    try {
        // Проверяем, что путь существует и это директория
        const stat = await fs.stat(targetDir);
        if (!stat.isDirectory()) {
            throw new Error(`"${targetDir}" не является директорией`);
        }

        const ctx = { files: [], folders: 0, ignored: 0, errors: [] };
        await scan(targetDir, ctx);

        // ---------- Статистика ----------
        const totalSize = ctx.files.reduce((sum, f) => sum + f.size, 0);

        // Группировка по расширениям
        const byExt = {};
        for (const f of ctx.files) {
            if (!byExt[f.ext]) byExt[f.ext] = { count: 0, size: 0, files: [] };
            byExt[f.ext].count++;
            byExt[f.ext].size += f.size;
            byExt[f.ext].files.push(path.relative(targetDir, f.path).split(path.sep).join('/'));
        }

        const relPath = (f) => `./${path.relative(targetDir, f.path).split(path.sep).join('/')}`;
        const largest = [...ctx.files].sort((a, b) => b.size - a.size).slice(0, 5);
        const smallest = [...ctx.files].sort((a, b) => a.size - b.size).slice(0, 5);

        // ---------- Вывод в консоль ----------
        const shownDir = targetDir === '.' ? '.' : targetDir;
        console.log(`📊 Анализ директории: ${shownDir}\n`);
        console.log(`📁 Общее количество папок: ${ctx.folders}`);
        console.log(`📄 Общее количество файлов: ${ctx.files.length}`);
        console.log(`💾 Общий размер: ${formatSize(totalSize)} (${totalSize.toLocaleString('en-US')} байт)`);
        if (ctx.ignored > 0) {
            console.log(`🚫 Проигнорировано файлов > 10 МБ: ${ctx.ignored}`);
        }

        console.log('\n📂 Расширения файлов:');
        Object.entries(byExt)
            .sort((a, b) => b[1].count - a[1].count)
            .forEach(([ext, info]) => {
                console.log(`  ${ext}: ${info.count} ${filesWord(info.count)} (${formatSize(info.size)})`);
            });

        console.log('\n🏆 Топ-5 самых больших файлов:');
        largest.forEach((f, i) => console.log(`  ${i + 1}. ${f.name} (${formatSize(f.size)}) - ${relPath(f)}`));

        console.log('\n🔹 Топ-5 самых маленьких файлов:');
        smallest.forEach((f, i) => console.log(`  ${i + 1}. ${f.name} (${formatSize(f.size)}) - ${relPath(f)}`));

        if (ctx.errors.length > 0) {
            console.log(`\n⚠️  Не удалось обработать элементов: ${ctx.errors.length}`);
        }

        // ---------- Отчёт report_1.json ----------
        const report = {
            variant: VARIANT,
            directory: targetDir,
            generatedAt: new Date().toISOString(),
            totalFiles: ctx.files.length,
            totalFolders: ctx.folders,
            totalSize: {
                bytes: totalSize,
                kb: Number((totalSize / 1024).toFixed(2)),
                mb: Number((totalSize / 1024 / 1024).toFixed(4))
            },
            ignoredLargeFiles: ctx.ignored,
            extensions: byExt, // для каждого расширения: количество, размер и список файлов
            top5Largest: largest.map((f) => ({ name: f.name, path: relPath(f), size: f.size })),
            top5Smallest: smallest.map((f) => ({ name: f.name, path: relPath(f), size: f.size })),
            errors: ctx.errors
        };

        await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
        console.log(`\n📄 Отчет сохранен: ${path.basename(REPORT_PATH)}`);
    } catch (err) {
        console.error(`Ошибка: ${err.message}`);
        process.exitCode = 1;
    }
}

main();
