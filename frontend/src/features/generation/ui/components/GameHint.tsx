interface GameHintProps {
  gameHintText: string;
  showArrow?: boolean; // Deprecated - kept for compatibility but not used
  isGifAnimating?: boolean; // Deprecated - kept for compatibility but not used
  gifKey?: number; // Deprecated - kept for compatibility but not used
}

export function GameHint({ gameHintText }: GameHintProps) {
  // Удалено отображение текста - оставляем только для совместимости
  return null;
}
