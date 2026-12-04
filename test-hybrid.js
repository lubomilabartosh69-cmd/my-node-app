const { FileManagerHybrid, FileOperationError } = require('./fileOperationsHybrid');

const manager = new FileManagerHybrid('./test-data-hybrid');

async function main() {
    console.log('=== ТЕСТИРОВАНИЕ ГИБРИДНОГО МОДУЛЯ ===\n');

    // --- Стиль 1: колбэки ---
    console.log('1. Стиль колбэков');
    await new Promise((done) => {
        manager.createFile('hybrid1.txt', 'Файл через колбэк', (err, filePath) => {
            if (err) {
                console.error('  ❌', err.message);
                return done();
            }
            console.log(`  ✅ Создан: ${filePath}`);
            manager.readFile('hybrid1.txt', (err, content) => {
                if (err) {
                    console.error('  ❌', err.message);
                    return done();
                }
                console.log(`  ✅ Прочитан: "${content}"`);
                done();
            });
        });
    });

    // --- Стиль 2: промисы / async-await ---
    console.log('\n2. Стиль промисов (async/await)');
    try {
        const filePath = await manager.createFile('hybrid2.txt', 'Файл через промис');
        console.log(`  ✅ Создан: ${filePath}`);
        const content = await manager.readFile('hybrid2.txt');
        console.log(`  ✅ Прочитан: "${content}"`);
        const stats = await manager.getFileStats('hybrid2.txt');
        console.log(`  ✅ Размер: ${stats.size} байт`);
    } catch (err) {
        console.error('  ❌', err.message);
    }

    // --- Стиль 3: .then/.catch ---
    console.log('\n3. Стиль .then/.catch');
    await manager.listFiles()
        .then(files => console.log(`  ✅ Файлы: ${files.join(', ')}`))
        .catch(err => console.error('  ❌', err.message));

    // --- Обработка ошибок ---
    console.log('\n4. Обработка ошибок');

    // 4.1 колбэк
    await new Promise((done) => {
        manager.readFile('net-takogo.txt', (err, data) => {
            if (err) {
                console.log(`  ✅ [колбэк] Поймана ошибка: ${err.name}, code=${err.code}`);
                console.log(`     ${err.message}`);
            }
            done();
        });
    });

    // 4.2 промис
    try {
        await manager.readFile('net-takogo.txt');
    } catch (err) {
        console.log(`  ✅ [промис] Поймана ошибка: ${err.name}, code=${err.code}`);
        console.log(`     instanceof FileOperationError: ${err instanceof FileOperationError}`);
    }

    // --- Очистка ---
    console.log('\n5. Очистка');
    for (const f of await manager.listFiles()) {
        await manager.deleteFile(f);
        console.log(`  ✅ ${f} удалён`);
    }

    console.log('\n✅ Все операции завершены!');
}

main();
