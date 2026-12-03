/**
 * Standartlardagi nazorat misollari (faqat sinov uchun!).
 * Qiymatlar standart yozuvida (so'zlar MSB chapda).
 */
import type { SBox } from './mst270Block64';

/**
 * O'zMSt 285:2024 C ilovasi: sinov o'rniga qo'yish bloki.
 * Jadval satri i (0..15) ustunlari π8..π1 bo'yicha; sbox[j][i] = π_{j+1}(i).
 */
const ROWS = [
  '1D4675E4', 'FBBCD8BA', 'D4A7A149', '01011DC2', '53750A6D', '7F2F83D8', 'A51D94F0', '49D8F2AE',
  '9034EE26', '2A6A4F3B', '3E896C81', 'E75EC71C', '6690B607', 'B8C3207F', '82FB5955', 'CCE23B93',
];
export const TEST_SBOX_285: SBox = (() => {
  const s: number[][] = Array.from({ length: 8 }, () => new Array<number>(16));
  ROWS.forEach((row, i) => {
    for (let c = 0; c < 8; c++) s[7 - c][i] = parseInt(row[c], 16); // c=0 -> π8
  });
  return s;
})();

export const MST285_C31 = {
  message: 'This is message, length=32 bytes',
  steps: [
    {
      keys: [
        '733D2C20 65686573 74746769 79676120 626E7373 20657369 326C6568 33206D54',
        '110C733D 0D166568 130E7474 06417967 1D00626E 161A2065 090D326C 4D393320',
        '80B111F3 730DF216 850013F1 C7E1F941 620C1DFF 3ABAE91A 3FA109F2 F513B239',
        'A0E2804E FF1B73F2 ECE27A00 E7B8C7E1 EE1D620C AC0CC5BA A804C05E A18B0AEC',
      ],
      s: ['42ABBCCE 32BC0B1B', '5203EBC8 5D9BCFFD', '8D345899 00FF0E28', 'E7860419 0D2A562D'],
      result: 'CF9A8C65 505967A4 68A03B8C 42DE7624 D99C4124 883DA687 561C7DE3 3315C034',
    },
  ],
  afterL: '2B6EC233 C7BC89E4 2ABC2692 5FEA7285 DD3848D1 C6AC997A 24F74E2B 09A3AEF7',
  hash: 'FAFF37A6 15A81669 1CFF3EF8 B68CA247 E09525F3 9F811983 2EB81975 D366C4B1',
};

export const MST285_C32 = {
  message: 'Suppose the original message has length = 50 bytes',
  hash: '0852F562 3B89DD57 AEB4781F E54DF14E EAFBC135 0613763A 0D770AA6 57BA1A47',
};
