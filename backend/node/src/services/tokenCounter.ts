/**
 * Сервис для подсчета токенов в промптах
 * Использует приблизительную оценку: 1 токен ≈ 4 символа (английский), ≈ 2 символа (русский)
 */

/**
 * Подсчет токенов в тексте
 * Использует приблизительную оценку на основе символов
 */
export function estimateTokens(text: string): number {
  if (!text || text.length === 0) {
    return 0;
  }
  
  // Определяем, какой язык преобладает (русский или английский)
  const cyrillicChars = (text.match(/[а-яёА-ЯЁ]/gi) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/gi) || []).length;
  const totalChars = text.length;
  
  // Если больше 50% кириллицы - считаем как русский, иначе английский
  const isRussian = cyrillicChars > latinChars;
  
  // Приблизительная оценка:
  // - Английский: 1 токен ≈ 4 символа
  // - Русский: 1 токен ≈ 2 символа
  // - Смешанный: среднее значение
  let tokensPerChar = 0.25; // Английский по умолчанию
  
  if (isRussian) {
    tokensPerChar = 0.5; // Русский
  } else if (cyrillicChars > 0 && latinChars > 0) {
    // Смешанный текст - взвешенное среднее
    const russianRatio = cyrillicChars / totalChars;
    tokensPerChar = 0.5 * russianRatio + 0.25 * (1 - russianRatio);
  }
  
  // Добавляем небольшой запас для специальных символов, пробелов и т.д.
  const estimatedTokens = Math.ceil(text.length * tokensPerChar * 1.1);
  
  return estimatedTokens;
}

/**
 * Подсчет токенов для системного и пользовательского промпта
 */
export function estimatePromptTokens(systemPrompt: string, userPrompt: string): number {
  return estimateTokens(systemPrompt) + estimateTokens(userPrompt);
}

/**
 * Подсчет токенов для сгенерированного текста (output tokens)
 */
export function estimateOutputTokens(text: string): number {
  return estimateTokens(text);
}

