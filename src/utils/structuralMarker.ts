const NUMBER = 1;
const NUMBER_SEPARATOR = 2;
const CHINESE_NUMBER = 4;
const OPEN_PAREN = 8;
const PAREN_NUMBER = 16;
const PAREN_LETTER = 32;
const LETTER = 64;
const ROMAN = 128;
const COMPLETE = 256;

const DIGIT_PATTERN = /[0-9０-９]/;
const LETTER_PATTERN = /[A-Za-zＡ-Ｚａ-ｚ]/;
const ROMAN_PATTERN = /[IVXLCDMivxlcdm]/;
const CHINESE_NUMBER_PATTERN = /[零〇一二三四五六七八九十百千万两壹贰叁肆伍陆柒捌玖拾佰仟萬]/;
const SEPARATOR_PATTERN = /[.．、]/;
const ALPHANUMERIC_PATTERN = /[0-9０-９A-Za-zＡ-Ｚａ-ｚ]/;

/**
 * Recognize structural suffixes in one pass, without storing or rescanning the
 * line. Several states can be active because a letter can also be a roman
 * numeral. This also keeps arbitrarily long ordinals linear and exact.
 */
export class StructuralMarkerTracker {
  private states = 0;
  private previous = '';

  append(character: string): void {
    const digit = DIGIT_PATTERN.test(character);
    const letter = LETTER_PATTERN.test(character);
    const roman = ROMAN_PATTERN.test(character);
    const chinese = CHINESE_NUMBER_PATTERN.test(character);
    const separator = SEPARATOR_PATTERN.test(character);
    const closeParen = character === ')' || character === '）';
    const states = this.states;
    let next = 0;

    if (states & (NUMBER | NUMBER_SEPARATOR) && digit) next |= NUMBER;
    if (states & NUMBER && separator) next |= NUMBER_SEPARATOR;
    if (states & CHINESE_NUMBER && chinese) next |= CHINESE_NUMBER;
    if (states & CHINESE_NUMBER && separator) next |= COMPLETE;
    if (states & (OPEN_PAREN | PAREN_NUMBER) && (digit || chinese)) next |= PAREN_NUMBER;
    if (states & (OPEN_PAREN | PAREN_LETTER) && letter) next |= PAREN_LETTER;
    if (states & (PAREN_NUMBER | PAREN_LETTER) && closeParen) next |= COMPLETE;
    if (states & ROMAN && roman) next |= ROMAN;
    if (states & (LETTER | ROMAN) && (separator || character === ')')) next |= COMPLETE;

    // The old suffix rule permits a marker after any non-alphanumeric character,
    // including CJK body text, as well as at the beginning of a line.
    if (!ALPHANUMERIC_PATTERN.test(this.previous)) {
      if (digit) next |= NUMBER;
      if (chinese) next |= CHINESE_NUMBER;
      if (letter) next |= LETTER;
      if (roman) next |= ROMAN;
      if (character === '(' || character === '（') next |= OPEN_PAREN;
    }
    this.states = next;
    this.previous = character;
  }

  reset(): void {
    this.states = 0;
    this.previous = '';
  }

  endsWithMarker(): boolean {
    return (this.states & (NUMBER | NUMBER_SEPARATOR | COMPLETE)) !== 0;
  }
}
