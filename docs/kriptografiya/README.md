# Milliy kriptografik algoritmlar — realizatsiya va tekshiruv

Bu bo'lim tizimda noldan yozilgan (tashqi kriptokutubxonasiz) quyidagi algoritmlarni hujjatlaydi:

| Standart | Algoritm | Fayl |
|---|---|---|
| O'zMSt 270:2024, 2-algoritm | 128 bitli blokli shifr (6-bo'lim), GCM rejimi (6.5.5 → SP 800-38D) | `lib/crypto/uz/mst270Aes.ts` |
| O'zMSt 270:2024, 3-algoritm | 64 bitli blok, 256 bitli kalit: oddiy almashtirish, gammalash, teskari aloqali gammalash, imitoqo'shilma, kalitni o'rash | `lib/crypto/uz/mst270Block64.ts` |
| O'zMSt 285:2024, 2-algoritm | 256 bitli xesh-funksiya (7-bo'lim) | `lib/crypto/uz/mst285Hash.ts` |
| — (285 asosida) | HMAC, HKDF, PBKDF2 | `lib/crypto/uz/mst285Mac.ts` |
| O'zMSt 286:2024, 2-algoritm | Elliptik egri chiziqdagi ERI (7-bo'lim), ECDH | `lib/crypto/uz/mst286Sign.ts` |
| — | S-blok mezonlari va generatsiyasi | `lib/crypto/uz/sbox.ts` |
| — | **Mezon/1** xavfsiz kanal protokoli | `lib/crypto/mezon/*`, [mezon-protokoli.md](mezon-protokoli.md) |

Tekshiruv:

```
node_modules/.bin/jiti scripts/crypto/selftest.ts     # 114 ta tekshiruv
node_modules/.bin/jiti scripts/crypto/mezon-test.ts   # 26 ta protokol tekshiruvi
```

## 1. Bitlar va baytlar (kiruvchi qiymatlarni asoslash)

### 1.1 O'zMSt 285 va 270 (3-algoritm): razryadlar o'ngdan chapga

285 ning atamalar bo'limida so'z simvollari **o'ngdan chapga** raqamlanadi: `X = x_n … x_2 x_1`, `x_1` — eng
kichik razryad. A, P, ψ funksiyalari ham shu raqamlashda berilgan (`η1` — eng kichik 16 bit, `ξ1` — eng kichik bayt).
Shuning uchun dasturda V256 so'zi **little-endian** baytlar massivi: `bytes[0] = ξ1`.

Standart misollarida so'zlar odatdagi yozuvda — katta razryad chapda (MSB-first) — keltirilgan. Masalan C.3.1:

```
M = 73657479 62203233 3D687467 6E656C20 2C656761 7373656D 20736920 73696854
```

Bu so'z baytlari kichigidan boshlab o'qilsa `54 68 69 73 20 69 73 20 …` = ASCII `"This is message, length=32 bytes"`.
Demak xabar baytlar ketma-ketligi sifatida **birinchi bayt — eng kichik bayt**. Bu kelishuv faqat taxmin emas:
u bilan standartdagi barcha oraliq qiymatlar (K1–K4, s1–s4, χ(M,H), χ(L,H), yakuniy xesh) bit-bitigacha mos keldi.

270 ning 3-algoritmida (7.3.1.1, 7.3.1.5) 64 bitli blok `T = (a1…a32, b1…b32)` jamlagichlarga `N1 = (a32…a1)`,
`N2 = (b32…b1)` ko'rinishida yoziladi, kalit `X_i = (W_{32i+32} … W_{32i+1})`. Baytlarda:

| Qiymat | Baytlardagi ko'rinish |
|---|---|
| `N1`, `N2` | `LE32(blok[0..3])`, `LE32(blok[4..7])` |
| kalit so'zi `X_i` | `LE32(kalit[4i..4i+3])` |
| natija | `blok[0..3] = LE32(N1)`, `blok[4..7] = LE32(N2)` |
| `s_i = E_{K_i}(h_i)` | `h_i` — H so'zining i-chi 64 bitli qismi (`bytes[8(i−1) .. 8i−1]`) |

Bu kelishuv ham 285 C.3.1 dagi `s1 = E_K1(0) = 42ABBCCE 32BC0B1B` … `s4` qiymatlari bilan tasdiqlangan
(4 ta mustaqil 270/3 shifrlash, har biri 32 sikl).

### 1.2 O'zMSt 270, 2-algoritm: baytlar ustunlar bo'yicha

6.3-bandga ko'ra kirish baytlari `in0…in15` holat massiviga `s[r, c] = in[r + 4c]`; bayt `b7…b0` — GF(2^8)
elementi, `m(x) = x^8 + x^4 + x^3 + x + 1`. S-blok jadvaldan ko'chirilmagan — 6.4.1 dagi ta'rif bo'yicha
(teskari element + affin o'zgartirish, `c = 0x63`) hisoblanadi; `S(0x53) = 0xED` standart misoli bilan tekshirilgan.
B ilovasidagi kalit kengaytirish (`w43 = b6630ca6`, `w51 = 01002202`, `w59 = 706c631e`) va shifrlash misoli
(`3243f6a8… → 3925841d02dc09fbdc118597196a0b32`) mos keldi.

### 1.3 O'zMSt 286, 2-algoritm

- Butun sonlar standartda o'n oltilik ko'rinishda, katta raqam chapda.
- `e = m (mod t)` uchun `m = H(M)` — 285 so'zining **butun son qiymati** (1.1 ga ko'ra little-endian baytlardan).
- Baytlarga o'tkazish standartda belgilanmagan, shuning uchun realizatsiya kelishuvi: imzo `r ‖ s` (har biri 32 bayt
  big-endian), ochiq kalit `04 ‖ x ‖ y` (siqilmagan). Bu kelishuv `lib/crypto/uz/mst286Sign.ts` boshida yozilgan.

## 2. Nazorat misollari natijalari

| Tekshiruv | Natija |
|---|---|
| 285 C.3.1: K1, K2, K3, K4 | 4/4 mos |
| 285 C.3.1: s1…s4 (= 270/3 oddiy almashtirish) va teskari o'girish | 8/8 mos |
| 285 C.3.1: S, χ(M,H), χ(L,H), h(M) | 4/4 mos |
| 285 C.3.2: 50 baytli xabar (7 baytli bo'laklarda berilgan) | mos |
| 270/2 B ilova: kalit kengaytirish (128/192/256) va shifrlash misoli | mos |
| FIPS-197 C ilova (AES-128/192/256, ikki yo'nalish) | 6/6 mos |
| GCM: McGrew–Viega 1, 2, 4-holatlar | 3/3 mos |
| GCM: OpenSSL bilan 60 ta tasodifiy holat (kalit 128/192/256, IV 1–40 bayt, AAD) | 60/60 mos |
| 286 B ilova: T = [d]N, C = [k]N, r, s, v, z1, z2, R = r | 10/10 mos |
| 286 5.2.3 talablari (B ilova egri chizig'i va brainpoolP256r1) | 13/13 + 13/13 |
| brainpoolP256r1: [d]G va ECDH OpenSSL bilan | 5/5 mos |

270/3 ning gammalash, teskari aloqali gammalash va imitoqo'shilma rejimlari uchun standartda (C ilova) faqat sxemalar
bor, raqamli misol yo'q. Ular qo'lda hisoblangan qiymatlar va xossalar bilan tekshirilgan
(`Гш = A(Y ⊞ C2, Z ⊞′ C1)`, `(2^32−1) ⊞′ C1 = C1`, CFB bloklari, imitoqo'shilmaning 1 bitga sezgirligi va h.k.).

## 3. Standart matnidagi xatolar (hisob bilan tasdiqlangan)

286 ning B ilovasi lotin yozuviga o'girilganda kirill harflari almashib ketgan. Quyidagi tuzatishlar bilan barcha qiymatlar
mos keldi, demak tuzatishlar to'g'ri:

| Matnda | To'g'ri | Izoh |
|---|---|---|
| `r` (modul, 5.2.3 a va B ilova) | `p` | kirill «р» → lotin «r»; imzo komponenti r bilan aralashadi |
| `ye` | `e` | kirill «е» |
| `xs`, «S nuqta» | `x_C`, C nuqta | kirill «С» |
| «V uchun B ≥ 31» | B ≥ 31 | kirill «В» |
| `b = …514COCE9…` | `…514C0CE9…` | lotin «O» o'rniga nol |
| `N0`, `(xr, yr)` (5.2.3 f) | N, `(x_N, y_N)` | |
| `p^i ≠ 1 (mod t)` matnda `ri ≠ 1` | `p^i ≠ 1 (mod t)` | daraja ko'rsatkichi tushib qolgan |

285 da C3 konstanta yozuvi va φ akslantirish formulasi to'g'ri ekanligi C.3.1 dagi K2–K4 orqali tasdiqlandi.

## 4. S-blok (270/3 va 285 uchun)

Standart S-blokni belgilamaydi — u tarmoq bo'yicha umumiy uzoq muddatli element. 285 C ilovasidagi S-blok faqat sinov
uchun va kriptografik jihatdan kuchsiz (δ = 6–8, L = 12). Tizim S-bloki:

- `scripts/crypto/gen-sbox.ts` bilan CSPRNG dan generatsiya qilinadi;
- har bir uzel: biyektiv, differensial bir xillik δ = 4, chiziqlilik L = 8 (4 bit uchun optimal), barcha komponentlari
  3-darajali, qo'zg'almas nuqtasiz; 8 ta uzel har xil;
- `MEZON_SBOX` muhit o'zgaruvchisida yoki `MEZON_SBOX_FILE` faylida (standart: `secrets/mezon-sbox`; production'da
  Docker secret `/run/secrets/mezon_sbox`) saqlanadi — git'da emas — va har yuklashda shu mezonlar bo'yicha qayta
  tekshiriladi (`lib/crypto/uz/params.ts`). `MEZON_SBOX_FILE` aniq berilgan-u fayl yo'q bo'lsa — ilova ishga tushmaydi.
- **Oflayn zaxira shart**: S-blok yo'qolsa v3 yozuvlarni ochib bo'lmaydi.

## 4a. Tizimga ulangan joylar

- **Ishga tushishda o'z-o'zini tekshirish** (`lib/crypto/uz/selfTest.ts`, `instrumentation.node.ts`): 270/3, 285,
  270/2 (AES va GCM), 286 nazorat misollari; birortasi o'tmasa ilova ishlamaydi.
- **Hujjat matni va fayllar — v3** (`lib/documentContentEncryption.ts`): kalit = HKDF-285(master, 16 bayt tuz,
  `mezon/document-content/v3` | `mezon/document-file/v3`), shifr = O'zMSt 270/2 GCM, AAD = `doc:<id>` | `file:<id>`.
  Matn konverti: `{__mexonEncryptedContent: 3, algorithm: 'mst270-gcm', kdf: 'hkdf-mst285', kid, salt, iv, tag, data}`;
  fayl: `MXF3 | kid(8) | salt(16) | iv(12) | tag(16) | shifrmatn`. S-blok sozlanmagan bo'lsa yangi yozuvlar v2
  (AES-256-GCM + HKDF-SHA256) da yoziladi; v1/v2 doim o'qiladi.
- **Master kalitni o'rash** (O'zMSt 270/3, `wrapKey`): `scripts/crypto/wrap-key.ts <kalit> <kek>` →
  `mst270-wrap:<hex>` qatori `APP_ENCRYPTION_KEY_FILE` ga yoziladi, KEK — `APP_ENCRYPTION_KEK_FILE` (alohida tashuvchi).
- Testlar: `scripts/crypto/doc-encryption-test.ts` (v1/v2/v3, S-bloksiz o'qish, o'ralgan kalit, OpenSSL bilan
  mustaqil ochish).

## 5. Standartdan tashqaridagi qarorlar

- **Egri chiziq.** 286 parametr generatsiyasini realizatorga qoldiradi (B ilova faqat sinov uchun). Ishchi egri chiziq —
  brainpoolP256r1 (RFC 5639): parametrlari ochiq, tekshiriladigan tarzda generatsiya qilingan, kofaktor 1. 5.2.3-band
  talablarining barchasi dasturda tekshiriladi (`validateCurve`).
- **k generatsiyasi.** `k = HKDF-285(d ‖ CSPRNG, m)` — tasodifiy, lekin CSPRNG nosoz bo'lsa ham takrorlanmaydi.
- **HMAC/HKDF/PBKDF2** — RFC 2104/5869/8018 sxemalari 285 xeshi bilan (blok uzunligi 32 bayt).
- **GCM** — 6.5.5 ga ko'ra SP 800-38D; IV 96 bit, teg 128 bit.

## 6. Cheklovlar

- JavaScript `BigInt` va jadvalli S-bloklar vaqt bo'yicha doimiy emas. Skalyar ko'paytirish Montgomery narvoni bilan
  (amallar ketma-ketligi kalitga bog'liq emas), lekin bu kesh/vaqt hujumlaridan kafolat emas. Yopiq kalit bilan ishlash
  ishonchli muhitda (server, CA) bo'lishi kerak.
- Bu kod hali sertifikatlanmagan. Kriptografik modul sifatida rasmiy foydalanish uchun O'z DSt 2816 bo'yicha baholash
  (keyingi bosqich) va vakolatli organ ekspertizasi kerak.
- 270/3 imitoqo'shilmasi 32 bitdan oshmaydi — yakka o'zi ma'lumot yaxlitligi uchun yetarli emas; tizimda faqat kalitni
  o'rashda ishlatiladi, ma'lumotlar uchun GCM.
