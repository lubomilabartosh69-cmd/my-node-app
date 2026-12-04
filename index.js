const http = require('http');
const EventEmitter = require('events');

// ---------- Задание 1: событийный HTTP-сервер ----------
class AppServer extends EventEmitter {
  constructor() {
    super();
    this.server = null;
    this.orderHandler = new OrderHandler();
  }

  start(port) {
    this.server = http.createServer((req, res) => {
      this.emit('request:received', { url: req.url, method: req.method });

      // Задание 3.4: эндпоинт GET /order/<id>
      const match = req.url.match(/^\/order\/([^/?#]+)/);
      if (req.method === 'GET' && match) {
        this.orderHandler.processOrder(match[1]);
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Hello from Event-Driven Server!');
    });

    this.server.listen(port, () => {
      this.emit('server:started', port);
    });
  }

  stop() {
    if (!this.server) return;
    this.server.close(() => {
      this.emit('server:stopped');
    });
    // закрываем keep-alive соединения, чтобы сервер остановился сразу
    if (typeof this.server.closeAllConnections === 'function') {
      this.server.closeAllConnections();
    }
  }
}

// ---------- Задание 3: обработка заказов ----------
// Вычисление π без сторонних библиотек (ряд Нилаканты), 7 знаков без округления
function calculatePi() {
  let pi = 3;
  let sign = 1;
  for (let n = 2; n < 20000; n += 2) {
    pi += (sign * 4) / (n * (n + 1) * (n + 2));
    sign = -sign;
  }
  return (Math.floor(pi * 1e7) / 1e7).toFixed(7); // "3.1415926"
}

class OrderHandler extends EventEmitter {
  constructor() {
    super();

    this.on('order:start', (orderId) => {
      console.log(`[order:start] Заказ #${orderId} начат`);
    });

    this.on('order:processing', (orderId, text) => {
      console.log(`[order:processing] Заказ #${orderId}: ${text}`);
    });

    this.on('order:complete', (orderId, sum) => {
      const pi = calculatePi();
      console.log(`💰 Заказ #${orderId} завершён на сумму ${sum} руб. PI = ${pi}`);
    });
  }

  processOrder(orderId) {
    this.emit('order:start', orderId);

    setTimeout(() => {
      this.emit('order:processing', orderId, 'Идёт обработка...');

      setTimeout(() => {
        const sum = Math.floor(Math.random() * 901) + 100; // 100..1000
        this.emit('order:complete', orderId, sum);
      }, 2000);
    }, 2000);
  }
}

// ---------- Задание 5: UserTracker ----------
class UserTracker extends EventEmitter {
  trackAction(userId, action, metadata) {
    this.emit('user:action', {
      userId: userId,
      action: action,
      timestamp: new Date().toISOString(),
      metadata: metadata,
      id: Math.random().toString(36).substr(2, 9), // уникальный ID события
    });
  }
}

// ---------- Запуск ----------
const logger = require('./logger');

const app = new AppServer();

app.on('server:started', (port) => {
  console.log(`🚀 Сервер запущен на порту ${port}`);
});

app.on('request:received', ({ method, url }) => {
  console.log(`📨 Получен запрос: ${method} ${url}`);
});

app.on('server:stopped', () => {
  console.log('🛑 Сервер остановлен');
});

logger.setupLogger(app);

app.start(3000);

// Эмуляция остановки через 10 секунд
setTimeout(() => {
  app.stop();
}, 10000);

// Задание 5: демонстрация UserTracker
const tracker = new UserTracker();

tracker.on('user:action', (event) => {
  console.log(`👤 Пользователь ${event.userId} совершил действие "${event.action}"`);
  console.log(`   Время: ${event.timestamp}`);
  console.log(`   ID события: ${event.id}`);
  console.log(`   Доп. данные: ${JSON.stringify(event.metadata)}`);
});

tracker.trackAction(1, 'login', { ip: '192.168.0.10', browser: 'Chrome' });
tracker.trackAction(2, 'purchase', { item: 'book', price: 25.5 });
tracker.trackAction(3, 'logout', { reason: 'timeout' });

module.exports = { AppServer, OrderHandler, UserTracker };
