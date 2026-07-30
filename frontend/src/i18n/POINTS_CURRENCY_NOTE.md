# IMPORTANT: Currency Name "points"

**"points" is the official currency name and MUST remain unchanged across all languages.**

## Rules:
1. The word "points" (lowercase) should NEVER be translated when referring to the currency
2. Always use "points" (not "Points", "поинтсы", "puntos", etc.) in all translation files
3. In code, use the literal string "points" instead of translation keys when displaying currency amounts

## Examples:
- ✅ Correct: "transfer {quantity} points"
- ❌ Wrong: "transfer {quantity} поинтсов" (Russian)
- ❌ Wrong: "transfer {quantity} puntos" (Spanish)
- ❌ Wrong: "transfer {quantity} Points" (capitalized)

## Where this applies:
- P2P deal descriptions
- Transaction messages
- Balance displays
- Any UI text mentioning the currency amount

## Note for translators:
If you see "points" in a translation string, keep it as "points" - do not translate it.
