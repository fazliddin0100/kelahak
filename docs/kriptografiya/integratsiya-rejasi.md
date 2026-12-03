# Milliy algoritmlarni tizimga ulash rejasi

Hozir tizimda: AES-256-GCM + HKDF-SHA256 (`lib/documentContentEncryption.ts`), ECDSA P-256 + SHA-256
(`lib/eimzo/*`, `lib/internalKeys.ts`, CA), Mezon agentida CNG ECDSA P-256 qurilma kaliti (`agent/MezonAgent/DeviceKey.cs`),
parollar — bcrypt. Yangi modullar: `lib/crypto/uz/*`, `lib/crypto/mezon/*`.

Asosiy tamoyillar:

- **Har bosqich alohida commit/deploy**, avvalgi formatni o'qish saqlanadi (eski ma'lumot yo'qolmaydi), orqaga qaytish mumkin.
- **Versiyalangan formatlar**: yozuvda algoritm versiyasi (`v3`) bo'ladi — o'tish davrida ikkalasi o'qiladi.
- Har bosqich dev (3005) da sinovdan o'tadi, keyin production. Production ma'lumotlarini o'zgartiruvchi migratsiya
  faqat zaxira nusxadan keyin va sizning roziligingiz bilan.

## 0-bosqich. Tizim parametrlari — ✅ bajarildi (dev)

- `scripts/crypto/gen-sbox.ts` bilan tizim S-blokini yaratish, `secrets/mezon-sbox` fayliga yozish (Docker secret `mezon_sbox`)
  va oflayn zaxiraga (fleshka/seyf) saqlash. S-blok yo'qolsa — 285 xeshlari va imzolarni tekshirib bo'lmaydi.
- Ilova ishga tushganda `selftest` ning qisqa versiyasi (nazorat misollari) bajariladi; xato bo'lsa — ilova ishlamaydi
  (kriptomodul yaxlitligi nazorati).

## 1-bosqich. Hujjat matni va fayllarni shifrlash — v3 — ✅ bajarildi (dev)

- `documentContentEncryption` ga v3 konverti: kalit = HKDF-285(master, tuz), shifr = O'zMSt 270/2 (AES-256) GCM,
  AAD — yozuv identifikatori (v2 dagi bog'lash saqlanadi).
- Master kalit faylda O'zMSt 270/3 kalitni o'rash (`wrapKey`) bilan saqlanishi mumkin (`scripts/crypto/wrap-key.ts`,
  `APP_ENCRYPTION_KEK_FILE`) — ixtiyoriy, production'da yoqish sizning qaroringiz.
- Yangi yozuvlar v3 da, v1/v2 o'qiladi. Mavjud yozuvlarni qayta shifrlash — alohida skript, zaxiradan keyin.
- Hammasi serverda — brauzer va agentga ta'sir yo'q.

## 2-bosqich. Xeshlar (1–2 kun)

- Hujjat xeshi, fayl nazorat yig'indilari, qurilma/kalit barmoq izlari → O'zMSt 285. O'tish davrida ikkala xesh saqlanadi
  (yangi ustun), tekshiruv 285 bo'yicha.
- HMAC/ichki tokenlar (`lib/internalKeys.ts`) → HMAC-285.
- Parollar (bcrypt) o'zgarmaydi: standart parol xeshini belgilamaydi; xohlasangiz PBKDF2-285 ga o'tkazish mumkin
  (foydalanuvchi keyingi kirishida qayta xeshlanadi).

## 3-bosqich. ERI — O'zMSt 286 (1–2 hafta, eng katta ish)

- CA: Mezon sertifikatlari (`lib/crypto/mezon/cert.ts`, brainpoolP256r1 + 286) chiqarish. Ildiz kaliti oflayn qoladi.
- Brauzerda imzolash: modullar sof TypeScript, brauzerda ishlaydi. Lekin WebCrypto «eksport qilinmaydigan kalit»
  himoyasi yo'qoladi — yopiq kalit parol bilan shifrlangan holda (PBKDF2-285 + GCM) saqlanadi va faqat imzolash
  paytida ochiladi.
- O'tish davri: hujjat ikkala imzo bilan (ECDSA + 286) imzolanadi, tekshiruv 286 bo'yicha; keyin ECDSA o'chiriladi.
- Kirish (login) challenge-imzosi ham 286 ga.

## 4-bosqich. Agent ↔ server kanali Mezon/1 orqali (1–2 hafta)

- Agent C# da: 270/285/286 va Mezon/1 ni C# ga ko'chirish va TS realizatsiya bilan bir xil nazorat misollari bo'yicha
  o'zaro tekshirish (bir test vektorlari to'plami ikkala tilda).
- Muammo: hozir qurilma kaliti CNG da eksport qilinmaydigan ECDSA kaliti. CNG 286 formulasini bajarmaydi, shuning uchun
  286 kaliti dastur ichida bo'ladi — u Windows DPAPI (mashinaga bog'langan) bilan shifrlanib saqlanadi.
- Transport: mavjud HTTPS ichida Mezon/1 yozuvlari (WebSocket yoki POST), ya'ni TLS + Mezon ikki qatlam.

## 5-bosqich. Brauzer ↔ server Mezon/1 kanali (ixtiyoriy)

- Eng maxfiy amallar (imzolash, kalit paketlari) uchun brauzer ↔ server WebSocket ustida Mezon/1.
- Keyin O'z DSt 2816 bo'yicha laboratoriyaga AMV sifatida kriptomodul + agent topshiriladi.

## Tavsiya etilgan tartib

0 → 1 → 2 → 3 → 4 → (5). 1- va 2-bosqichlar foydalanuvchilarga sezilmaydi va tezda natija beradi;
3- va 4-bosqichlar foydalanuvchi kalitlari va agentni qayta chiqarishni talab qiladi, shuning uchun ular rejali
o'tkaziladi (barcha foydalanuvchilar sertifikatlarini qayta olish).
