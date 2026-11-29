const http = require(‘http’);

// ====== ДАННЫЕ СТУДЕНТА ======
const FULL_NAME = ‘Бартош Любомила’;
const GROUP = ‘477’;
const JOURNAL_NUMBER = 1;   // номер по журналу = количество знаков числа Пи
// =============================

/**
 * Вычисляет число Пи с точностью до n знаков после запятой.
 * Без сторонних библиотек: формула Мэчина
 *   pi = 16 * arctan(1/5) - 4 * arctan(1/239)
 * на целочисленной арифметике BigInt.
 */
function calculatePi(n) {
  const guard = 10n;
  const scale = 10n ** (BigInt(n) + guard);

  // arctan(1/x) = 1/x - 1/(3x^3) + 1/(5x^5) - ...
  function arctanInv(x) {
    const x2 = BigInt(x) * BigInt(x);
    let term = scale / BigInt(x);
    let sum = term;
    let k = 1n;
    let sign = -1n;
    while (term !== 0n) {
      term /= x2;
      k += 2n;
      sum += sign * (term / k);
      sign = -sign;
    }
    return sum;
  }

  const pi = 16n * arctanInv(5) - 4n * arctanInv(239);
  const digits = (pi / 10n ** guard).toString();
  if (n === 0) return digits;
  return ${digits[0]}.${digits.slice(1)};
}

const piValue = calculatePi(JOURNAL_NUMBER);

const server = http.createServer((req, res) => {
  res.writeHead(200, { ‘Content-Type’: ‘text/html; charset=utf-8’ });
  res.end(
    <p>${FULL_NAME}</p> +
    <p>${GROUP}</p> +
    <p>${piValue}</p>
  );
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});
