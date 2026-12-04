/**
 * Задание 2. Работа с каталогами (вариант 1)
 *
 * 1. Создаёт структуру каталогов project_1/ (src, data, temp и вложенные).
 * 2. Создаёт в каждой папке файл info.txt с описанием.
 * 3. Выводит дерево структуры.
 * 4. Перемещает temp внутрь data.
 * 5. Переименовывает data/output в data/results.
 * 6. Удаляет temp со всем содержимым.
 * 7. Выводит обновлённое дерево.
 *
 * Дополнительное условие для нечётного варианта:
 * в папке src/components создать 3 вложенные папки с номерами от 1 до 3.
 */
const fs = require('fs/promises');
const path = require('path');

const VARIANT = 1;
const ROOT = path.join('.', `project_${VARIANT}`);

// Папки (относительно ROOT) и описание их назначения
const FOLDERS = [
    { dir: '.', description: 'Корневая папка проекта' },
    { dir: 'src', description: 'Исходный код проекта' },
    { dir: path.join('src', 'modules'), description: 'Модули приложения' },
    { dir: path.join('src', 'components'), description: 'Компоненты приложения' },
    { dir: path.join('src', 'utils'), description: 'Вспомогательные утилиты' },
    { dir: 'data', description: 'Данные проекта' },
    { dir: path.join('data', 'input'), description: 'Входные данные' },
    { dir: path.join('data', 'output'), description: 'Выходные данные (результаты)' },
    { dir: 'temp', description: 'Временные файлы' }
];

/**
 * Рекурсивно выводит дерево каталогов в консоль
 * @param {string} dir - директория
 * @param {string} prefix - отступ для текущего уровня
 */
async function printTree(dir, prefix = '') {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    // Сначала папки, потом файлы; внутри групп - по алфавиту
    entries.sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
        return a.name.localeCompare(b.name);
    });

    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const isLast = i === entries.length - 1;
        console.log(`${prefix}${isLast ? '└── ' : '├── '}${entry.name}${entry.isDirectory() ? '/' : ''}`);
        if (entry.isDirectory()) {
            await printTree(path.join(dir, entry.name), prefix + (isLast ? '    ' : '│   '));
        }
    }
}

async function showTree(title) {
    console.log(`\n${title}`);
    console.log(`${path.basename(ROOT)}/`);
    await printTree(ROOT);
}

async function main() {
    try {
        // Для повторных запусков удаляем старую структуру
        await fs.rm(ROOT, { recursive: true, force: true });

        // 1. Создаём структуру каталогов (recursive создаёт и родительские папки)
        for (const { dir } of FOLDERS) {
            await fs.mkdir(path.join(ROOT, dir), { recursive: true });
        }
        console.log(`Структура каталогов создана: ${ROOT}`);

        // 2. В каждой папке создаём info.txt с описанием назначения
        for (const { dir, description } of FOLDERS) {
            const infoPath = path.join(ROOT, dir, 'info.txt');
            await fs.writeFile(infoPath, `Папка: ${dir === '.' ? path.basename(ROOT) : dir}\nНазначение: ${description}\n`, 'utf8');
        }
        console.log('Файлы info.txt созданы во всех папках');

        // Дополнительное условие (нечётный вариант):
        // в src/components создаём 3 вложенные папки с номерами 1..3
        for (let i = 1; i <= 3; i++) {
            await fs.mkdir(path.join(ROOT, 'src', 'components', String(i)), { recursive: true });
        }
        console.log('Вложенные папки src/components/1, 2, 3 созданы');

        // 3. Выводим полное дерево
        await showTree('Дерево созданной структуры:');

        // 4. Перемещаем temp внутрь data (rename работает как перемещение)
        await fs.rename(path.join(ROOT, 'temp'), path.join(ROOT, 'data', 'temp'));
        console.log('\nПапка temp перемещена в data/');

        // 5. Переименовываем data/output в data/results
        await fs.rename(path.join(ROOT, 'data', 'output'), path.join(ROOT, 'data', 'results'));
        console.log('Папка data/output переименована в data/results');

        // 6. Удаляем temp (теперь data/temp) со всем содержимым
        await fs.rm(path.join(ROOT, 'data', 'temp'), { recursive: true, force: true });
        console.log('Папка temp удалена');

        // 7. Выводим обновлённое дерево
        await showTree('Обновлённое дерево структуры:');
    } catch (err) {
        console.error(`Ошибка при работе с каталогами: ${err.message}`);
        process.exitCode = 1;
    }
}

main();
