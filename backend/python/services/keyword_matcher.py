"""
Service for improved keyword matching using morphological analysis
Supports Russian (pymorphy2) and English (nltk) languages
"""
import re
import logging
from typing import List, Tuple, Optional

logger = logging.getLogger(__name__)

# Try to import morphological analyzers
try:
    import pymorphy2
    morph_ru = pymorphy2.MorphAnalyzer()
    HAS_PYMORPHY = True
except ImportError:
    HAS_PYMORPHY = False
    morph_ru = None
    logger.warning("pymorphy2 not installed - Russian morphological analysis disabled")

try:
    import nltk
    from nltk.stem import PorterStemmer, WordNetLemmatizer
    try:
        nltk.data.find('tokenizers/punkt')
    except LookupError:
        nltk.download('punkt', quiet=True)
    try:
        nltk.data.find('corpora/wordnet')
    except LookupError:
        nltk.download('wordnet', quiet=True)
    
    stemmer_en = PorterStemmer()
    lemmatizer_en = WordNetLemmatizer()
    HAS_NLTK = True
except ImportError:
    HAS_NLTK = False
    stemmer_en = None
    lemmatizer_en = None
    logger.warning("nltk not installed - English morphological analysis disabled")


def detect_language(text: str) -> str:
    """
    Detect if text is primarily Russian or English
    Returns 'ru' or 'en' or 'mixed'
    """
    # Count Cyrillic vs Latin characters
    cyrillic_count = len(re.findall(r'[а-яёА-ЯЁ]', text))
    latin_count = len(re.findall(r'[a-zA-Z]', text))
    
    if cyrillic_count > latin_count * 1.5:
        return 'ru'
    elif latin_count > cyrillic_count * 1.5:
        return 'en'
    else:
        return 'mixed'


def normalize_word_ru(word: str) -> Optional[str]:
    """
    Normalize Russian word using pymorphy2
    Returns the normal form (lemma) of the word
    """
    if not HAS_PYMORPHY or not morph_ru:
        return word.lower()
    
    try:
        parsed = morph_ru.parse(word.lower())[0]
        return parsed.normal_form
    except Exception as e:
        logger.debug(f"Error normalizing Russian word '{word}': {e}")
        return word.lower()


def normalize_word_en(word: str) -> str:
    """
    Normalize English word using NLTK
    Returns the stem/lemma of the word
    """
    if not HAS_NLTK:
        return word.lower()
    
    try:
        word_lower = word.lower()
        # Try lemmatization first (more accurate)
        lemma = lemmatizer_en.lemmatize(word_lower)
        # Fallback to stemming if lemmatization doesn't change the word
        if lemma == word_lower:
            return stemmer_en.stem(word_lower)
        return lemma
    except Exception as e:
        logger.debug(f"Error normalizing English word '{word}': {e}")
        return word.lower()


def normalize_word(word: str, language: Optional[str] = None) -> str:
    """
    Normalize word based on detected or specified language
    """
    if language is None:
        language = detect_language(word)
    
    if language == 'ru':
        normalized = normalize_word_ru(word)
        return normalized if normalized else word.lower()
    elif language == 'en':
        return normalize_word_en(word)
    else:
        # For mixed or unknown, try both
        normalized_ru = normalize_word_ru(word)
        normalized_en = normalize_word_en(word)
        # Return the one that's different from original (more likely to be correct)
        if normalized_ru and normalized_ru != word.lower():
            return normalized_ru
        return normalized_en


def extract_words(text: str) -> List[str]:
    """
    Extract words from text (handles Cyrillic, Latin, and other scripts)
    """
    # Match words in any language (Unicode letter characters)
    words = re.findall(r'[\p{L}\p{M}]+', text, re.UNICODE)
    return [w for w in words if len(w) >= 2]  # Filter very short words


def find_matching_keywords(keywords: List[str], text: str, min_similarity: float = 0.7) -> List[Tuple[str, float]]:
    """
    Find keywords in text with improved matching using morphological analysis
    
    Args:
        keywords: List of keywords to search for
        text: Text to search in
        min_similarity: Minimum similarity score (0.0-1.0) to consider a match
    
    Returns:
        List of tuples (keyword, similarity_score) sorted by score descending
    """
    if not keywords or not text:
        return []
    
    text_lower = text.lower()
    text_language = detect_language(text)
    text_words = extract_words(text)
    
    # Normalize all words in text
    normalized_text_words = {}
    for word in text_words:
        normalized = normalize_word(word, text_language)
        if normalized not in normalized_text_words:
            normalized_text_words[normalized] = []
        normalized_text_words[normalized].append(word)
    
    matches = []
    
    for keyword in keywords:
        keyword_lower = keyword.lower().strip()
        keyword_language = detect_language(keyword)
        keyword_normalized = normalize_word(keyword, keyword_language)
        
        similarity = 0.0
        
        # 1. Exact match (highest score)
        if keyword_lower in text_lower:
            similarity = 1.0
        # 2. Exact normalized match
        elif keyword_normalized in normalized_text_words:
            similarity = 0.95
        # 3. Substring match (for compound words)
        elif keyword_lower in text_lower or text_lower in keyword_lower:
            similarity = 0.85
        # 4. Word boundary match
        else:
            # Check if keyword appears as a word (not substring)
            escaped_keyword = re.escape(keyword_lower)
            if re.search(rf'\b{escaped_keyword}\b', text_lower, re.IGNORECASE):
                similarity = 0.9
            
            # Check normalized forms
            if similarity < 0.8:
                for text_word in text_words:
                    text_normalized = normalize_word(text_word, text_language)
                    if keyword_normalized == text_normalized:
                        similarity = 0.9
                        break
                    # Check if roots match (first 4-5 characters)
                    if len(keyword_normalized) >= 4 and len(text_normalized) >= 4:
                        keyword_root = keyword_normalized[:min(5, len(keyword_normalized))]
                        text_root = text_normalized[:min(5, len(text_normalized))]
                        if keyword_root == text_root:
                            similarity = 0.8
                            break
                        # Check if one root contains the other
                        if keyword_root in text_root or text_root in keyword_root:
                            similarity = 0.75
                            break
        
        if similarity >= min_similarity:
            matches.append((keyword, similarity))
    
    # Sort by similarity descending
    matches.sort(key=lambda x: x[1], reverse=True)
    return matches


def match_keywords_in_context(keywords: List[str], text: str, context_window: int = 50) -> List[Tuple[str, float, str]]:
    """
    Match keywords considering context (proximity to related words)
    
    Returns:
        List of tuples (keyword, similarity_score, context_snippet)
    """
    matches = find_matching_keywords(keywords, text)
    
    # Add context snippets for each match
    enriched_matches = []
    for keyword, score in matches:
        # Find position of keyword in text
        keyword_lower = keyword.lower()
        pos = text_lower.find(keyword_lower)
        
        if pos >= 0:
            # Extract context around the keyword
            start = max(0, pos - context_window)
            end = min(len(text), pos + len(keyword) + context_window)
            context = text[start:end]
            # Add ellipsis if truncated
            if start > 0:
                context = '...' + context
            if end < len(text):
                context = context + '...'
        else:
            context = text[:100] + '...' if len(text) > 100 else text
        
        enriched_matches.append((keyword, score, context))
    
    return enriched_matches

