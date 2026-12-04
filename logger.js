const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, 'logs.txt');

function writeLog(event, data) {
  const line = `[${new Date().toISOString()}] ${event}: ${data}\n`;
  // асинхронная запись в файл
  fs.appendFile(LOG_FILE, line, (err) => {
    if (err) console.error('Ошибка записи в лог:', err.message);
  });
}

function setupLogger(app) {
  app.on('server:started', (port) => {
    writeLog('server:started', `port ${port}`);
  });

  app.on('server:stopped', () => {
    writeLog('server:stopped', 'сервер остановлен');
  });

  app.on('request:received', ({ method, url }) => {
    writeLog('request:received', `${method} ${url}`);
  });
}

module.exports = { setupLogger };
