/**
 * Zero-dependency Indian PII redaction utility for outbound AI/LLM prompts.
 * Masks recognizable identifiers before provider calls. Free-form personal data
 * can still appear and should be omitted from prompts.
 */
export interface PiiRedactionResult {
  maskedText: string;
  redactedTypes: string[];
}

const PII_PATTERNS: Array<{ type: string; regex: RegExp; replacement: string }> = [
  {
    type: 'PHONE_IN',
    regex: /(?<!\d)(?:(?:\+91|0091|0)[ .-]*)?(?:[6-9]\d{4}[ .-]?\d{5}|[6-9]\d{2}[ .-]\d{3}[ .-]\d{4})(?!\d)/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    type: 'AADHAAR',
    regex: /\b[2-9][0-9]{3}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b/g,
    replacement: '[REDACTED_AADHAAR]',
  },
  {
    type: 'PAN',
    regex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi,
    replacement: '[REDACTED_PAN]',
  },
  {
    type: 'IFSC',
    regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi,
    replacement: '[REDACTED_IFSC]',
  },
  {
    type: 'UPI',
    regex:
      /\b[a-zA-Z0-9._-]{2,}@(okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|axl|paytm|upi|apl|waicici|fbl|sbi|hdfcbank|icici|axisbank|kotak|indus|airtel|jio|freecharge|amazonpay|pingpay|barodampay)\b/gi,
    replacement: '[REDACTED_UPI]',
  },
  {
    type: 'EMAIL',
    regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  {
    type: 'CARD',
    regex: /\b(?:4[0-9]{3}|5[1-5][0-9]{2}|6(?:011|5[0-9]{2}))[\s-]?[0-9]{4}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b/g,
    replacement: '[REDACTED_CARD]',
  },
];

export function maskIndianPii(input: string): PiiRedactionResult {
  if (!input) return { maskedText: input, redactedTypes: [] };

  let maskedText = input.normalize('NFKC').replace(/[\u200b-\u200d\u2060\ufeff]/g, '');
  const redactedSet = new Set<string>();

  for (const { type, regex, replacement } of PII_PATTERNS) {
    regex.lastIndex = 0;
    if (regex.test(maskedText)) {
      redactedSet.add(type);
      regex.lastIndex = 0;
      maskedText = maskedText.replace(regex, replacement);
    }
  }

  return {
    maskedText,
    redactedTypes: Array.from(redactedSet),
  };
}
