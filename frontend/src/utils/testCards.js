export const TEST_CARDS = [
  { label: "Visa Success", number: "4242424242424242", brand: "Visa" },
  { label: "Mastercard Success", number: "5555555555554444", brand: "Mastercard" },
  { label: "RuPay Success", number: "6070950000000014", brand: "RuPay" },
  { label: "Amex Success", number: "378282246310005", brand: "Amex" },
];

export const ALLOWED_TEST_NUMBERS = new Set(TEST_CARDS.map((c) => c.number));

export const detectCardBrand = (digits) => {
  if (/^4/.test(digits)) return "Visa";
  if (/^5[1-5]/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^(60|65|81|82)/.test(digits)) return "RuPay";
  return "Card";
};

export const passesLuhn = (digits) => {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
};

export const formatCardNumber = (raw) => {
  const digits = raw.replace(/\D/g, "").slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
};
