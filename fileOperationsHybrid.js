const fs = require('fs');
const path = require('path');

/**
 * Собственный класс ошибки для файловых операций
 */
class FileOperationError extends Error {
    constructor(operation, filename, originalError) {
        super(`Ошибка операции "${operation}" для файла "${filename}": ${originalError.message}`);
        this.name = 'FileOperationError';
        this.operation = operation;
        this.filename = filename;
        this.code = originalError.code;
        this.originalError = originalError;
    }
}

/**
 * Гибридный менеджер файлов.
 * Каждый метод поддерживает ОБА стиля:
 *   - с колбэком:  manager.readFile('a.txt', (err, data) => {...})
 *   - с промисом:  const data = await manager.readFile('a.txt')
 */
class FileManagerHybrid {
    constructor(baseDir = './data-hybrid') {
        this.baseDir = baseDir;
        if (!fs.existsSync(baseDir)) {
            fs.mkdirSync(baseDir, { recursive: true });
        }
    }

    /**
     * Универсальная обёртка: если передан колбэк - работаем через него,
     * иначе возвращаем промис.
     */
    _run(operation, filename, executor, callback) {
        const promise = new Promise((resolve, reject) => {
            executor((err, result) => {
                if (err) {
                    reject(new FileOperationError(operation, filename, err));
                } else {
                    resolve(result);
                }
            });
        });

        if (typeof callback === 'function') {
            promise.then(
                (result) => callback(null, result),
                (err) => callback(err, null)
            );
            return undefined;
        }
        return promise;
    }

    _path(filename) {
        return path.join(this.baseDir, filename);
    }

    createFile(filename, content, callback) {
        const filePath = this._path(filename);
        return this._run('createFile', filename,
            (cb) => fs.writeFile(filePath, content, 'utf8', (err) => cb(err, filePath)),
            callback);
    }

    readFile(filename, callback) {
        const filePath = this._path(filename);
        return this._run('readFile', filename,
            (cb) => fs.readFile(filePath, 'utf8', cb),
            callback);
    }

    getFileStats(filename, callback) {
        const filePath = this._path(filename);
        return this._run('getFileStats', filename,
            (cb) => fs.stat(filePath, (err, stats) => {
                if (err) return cb(err);
                cb(null, {
                    size: stats.size,
                    created: stats.birthtime,
                    modified: stats.mtime,
                    isFile: stats.isFile()
                });
            }),
            callback);
    }

    deleteFile(filename, callback) {
        const filePath = this._path(filename);
        return this._run('deleteFile', filename,
            (cb) => fs.unlink(filePath, (err) => cb(err, undefined)),
            callback);
    }

    listFiles(callback) {
        return this._run('listFiles', this.baseDir,
            (cb) => fs.readdir(this.baseDir, { withFileTypes: true }, (err, entries) => {
                if (err) return cb(err);
                cb(null, entries.filter(e => e.isFile()).map(e => e.name));
            }),
            callback);
    }
}

module.exports = { FileManagerHybrid, FileOperationError };
