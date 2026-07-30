const MAX_DECIMALS_FOR_SMALL = 8;

/**
 * Минимальное число знаков после запятой, чтобы ненулевое число не отображалось как "0".
 * Например: 0.003 нужны 3 знака, 0.00001 — 5 знаков.
 */
function minDecimalsToShowNonZero(value: number): number {
  if (value === 0 || !Number.isFinite(value)) return 0;
  const abs = Math.abs(value);
  if (abs >= 1) return 0;
  const decimals = Math.ceil(-Math.log10(abs));
  return Math.min(decimals, MAX_DECIMALS_FOR_SMALL);
}

/**
 * Форматирование баланса с удалением trailing zeros.
 * Малые числа (например 0.003) не сводятся к "0" — показывается достаточно знаков после запятой.
 *
 * @param balance - баланс для форматирования
 * @param maxDecimals - максимальное количество знаков после запятой (по умолчанию 7)
 * @param maxLength - максимальная длина строки, если превышена - обрезается с добавлением "..." (опционально)
 * @returns отформатированная строка без trailing zeros
 */
export function formatBalance(balance: number, maxDecimals: number = 7, maxLength?: number): string {
  if (!Number.isFinite(balance)) {
    return '0';
  }

  const numBalance = typeof balance === 'number' ? balance : parseFloat(String(balance)) || 0;

  if (numBalance === 0) {
    return '0';
  }

  if (numBalance % 1 === 0) {
    const result = numBalance.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    return maxLength && result.length > maxLength ? result.substring(0, maxLength) + '...' : result;
  }

  const minDecimals = minDecimalsToShowNonZero(numBalance);
  const decimals = Math.max(maxDecimals, minDecimals);

  const formatted = numBalance.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });

  const result = formatted.replace(/\.?0+$/, '') || '0';
  return maxLength && result.length > maxLength ? result.substring(0, maxLength) + '...' : result;
}
