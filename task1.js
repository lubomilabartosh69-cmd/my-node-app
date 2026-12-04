/**
 * Задание 1. Создание и чтение файлов (вариант 1)
 *
 * Программа:
 *  1. создаёт файл student_1.txt;
 *  2. записывает в него данные студента и список любимых книг/фильмов;
 *  3. добавляет в конец строку "Количество записей: X";
 *  4. читает файл и выводит его содержимое в консоль.
 */
const fs = require('fs/promises'); // только асинхронные методы (fs.promises)
const path = require('path');

// ---------- Данные студента ----------
const VARIANT = 1;
const STUDENT = 'Бартош Любомила';
const GROUP = '477';
const FAVORITES = [
    '1. "Война и мир" - Л. Толстой',
    '2. "Преступление и наказание" - Ф. Достоевский',
    '3. "Мастер и Маргарита" - М. Булгаков',
    '4. "1984" - Дж. Оруэлл',
    '5. "Гарри Поттер" - Дж. Роулинг'
];

// Относительный путь к файлу (относительно текущей директории)
const FILE_PATH = path.join('.', `student_${VARIANT}.txt`);

/**
 * Форматирует дату в вид ГГГГ-ММ-ДД ЧЧ:ММ:СС
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
        `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function main() {
    try {
        // 1-2. Создаём файл и записываем данные студента
        const lines = [
            `Студент: ${STUDENT}`,
            `Группа: ${GROUP}`,
            `Вариант: ${VARIANT}`,
            `Дата: ${formatDate(new Date())}`,
            '',
            'Любимые книги:',
            ...FAVORITES,
            ''
        ];
        await fs.writeFile(FILE_PATH, lines.join('\n'), 'utf8');
        console.log(`Создан файл: ${path.basename(FILE_PATH)}`);

        // 3. Считаем количество записей (непустых строк) и дописываем в конец файла
        const written = await fs.readFile(FILE_PATH, 'utf8');
        const recordsCount = written.split('\n').filter((line) => line.trim() !== '').length;
        await fs.appendFile(FILE_PATH, `\nКоличество записей: ${recordsCount}\n`, 'utf8');

        // 4. Читаем файл и выводим в отформатированном виде
        const content = await fs.readFile(FILE_PATH, 'utf8');
        const separator = '_'.repeat(35);
        console.log('Содержимое файла:');
        console.log(separator);
        console.log('');
        console.log(content.trimEnd());
        console.log(separator);
    } catch (err) {
        // Обработка возможных ошибок файловой системы
        console.error(`Ошибка при работе с файлом "${FILE_PATH}": ${err.message}`);
        process.exitCode = 1;
    }
}

main();
