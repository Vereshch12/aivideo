import { GRADIENTS, SOLID_COLORS } from '../constants';

/**
 * Generates a random gradient or solid color background for a given index
 */
export function generateBackground(index: number): string {
  // Randomly choose gradient or solid
  if (Math.random() > 0.5) {
    return GRADIENTS[index % GRADIENTS.length];
  } else {
    return SOLID_COLORS[index % SOLID_COLORS.length];
  }
}
