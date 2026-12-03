# O'z DSt 2816:2014 bo'yicha tekshiruv

**O'z DSt 2816:2014.** Axborot texnologiyasi. Axborotni muhofaza qilish vositalarining dasturiy ta'minotini
deklaratsiya qilinmagan imkoniyatlar (NDV) yo'qligini nazorat qilish darajasi bo'yicha tasniflash.

## 0. Muhim eslatma

- Standartning rasmiy matni qo'limizda yo'q. Tekshiruv shu standart asos qilingan NDV nazorati metodikasi bo'yicha
  o'tkazildi: 4 ta nazorat darajasi, hujjatlar tarkibi nazorati, manba kodining statik tahlili, dinamik tahlil.
  Band raqamlari va har bir darajaning aniq tarkibi rasmiy matn bilan solishtirilishi kerak.
- Bu **o'z-o'zini baholash**. Rasmiy tasnif (daraja berish) faqat akkreditatsiyalangan sinov laboratoriyasi
  tomonidan beriladi. Bu hujjat va avtomatik hisobot laboratoriyaga topshiriladigan materiallarning asosi.

Avtomatik tahlil: `node_modules/.bin/jiti scripts/ndv/analyze.ts` → [hisobot-avto.md](hisobot-avto.md) va
[funksional-obyektlar.json](funksional-obyektlar.json) (har bir funksiya: chaqiradi / chaqiriladi / testda bajarilish soni).

## 1. Tahlil obyekti

**Axborotni muhofaza qilish vositasi (AMV) — kriptografik modul:** `lib/crypto/uz/*` (O'zMSt 270/285/286),
`lib/crypto/mezon/*` (Mezon/1 protokoli). 17 fayl, 227 funksional obyekt, 80 axborot obyekti (jadvallar, konstantalar).
Tashqi bog'liqligi **yo'q** — faqat o'z fayllari va platformaning `crypto.getRandomValues` funksiyasi.

**Uni o'rab turgan tizim:** Mezon veb-ilovasi (477 ta TS/JS fayl, 858 ta npm paket) va Mezon agenti (C#).

## 2. Talablar va holat

Belgilar: ✅ bajarilgan, ⚠️ qisman, ❌ bajarilmagan. Daraja ustuni — talab qaysi darajadan boshlab qo'yilishi
(4 — eng past, 1 — eng yuqori).

| Talab | Daraja | Kriptomodul | Butun tizim |
|---|---|---|---|
| **Hujjatlar tarkibi:** spetsifikatsiya, dastur tavsifi, dastur matni, sinov dasturi va metodikasi, foydalanuvchi qo'llanmasi | 4 | ⚠️ algoritmlar va protokol tavsifi, sinov dasturlari bor; ESPD shaklidagi rasmiy to'plam yo'q | ⚠️ README va qo'llanma bo'limi bor, rasmiy to'plam yo'q |
| **Manba kodi to'liqligi va fayl darajasida ortiqcha yo'qligi** | 4 | ✅ barcha fayllar ishlatiladi | ❌ 54 ta ishlatilmaydigan fayl (§3.1) |
| **Manba kodi va bajariladigan kod mosligi** (qayta yig'iladigan build) | 4 | ⚠️ manba nazorat yig'indilari bor; build natijasi bilan solishtirilmagan | ⚠️ `npm ci` + qotirilgan versiyalar; bit-bitigacha takrorlanishi tekshirilmagan |
| **Funksional obyektlar darajasida ortiqcha yo'qligi** | 3 | ✅ o'lik funksiya yo'q (227/227 chaqiriladi yoki ommaviy API) | — tahlil qilinmagan |
| **Funksional obyektlar o'rtasidagi bog'lanishlar** (boshqaruv bo'yicha — chaqiruvlar grafi) | 3 | ✅ to'liq graf JSON da | — |
| **Axborot obyektlari bilan bog'lanishlar** | 3 | ✅ 80 obyekt, har birining o‘quvchilari | — |
| **Dinamik tahlil: funksional obyektlarning bajarilishi** | 3 | ✅ 227/227 testlarda bajariladi (170 ta tekshiruv: selftest 143 + mezon-test 27) | — |
| **Bajarilish yo'llari (tarmoqlanish) nazorati** | 2 | ⚠️ faqat funksiya darajasida; shart tarmoqlari bo'yicha qamrov o'lchanmagan | — |
| **Potensial xavfli konstruksiyalar yo'qligi** (eval, dinamik kod, yashirin tarmoq, tasodifiy bo'lmagan RNG) | 3–1 | ✅ topilmadi | ✅ tashqi manzil yo'q; 10 ta joy ko'rib chiqildi, xavfli emas (§3.2) |
| **Ekspert semantik tahlili** (har bir funksiyaning deklaratsiyaga mosligi) | 1 | ⚠️ algoritmlar standart nazorat misollari bilan tasdiqlangan; mustaqil ekspertiza yo'q | — |

**Xulosa (o'z-o'zini baholash).**

- Kriptografik modul **4- va 3-darajaning texnik talablariga** deyarli to'liq javob beradi. Qolgan ishlar: rasmiy
  hujjatlar to'plami, build natijasi bilan moslik isboti.
- 2-darajaga tarmoqlar bo'yicha qamrov va bajarilish yo'llari tahlili kerak.
- Butun tizim hozircha 4-darajaning ham talabiga to'liq javob bermaydi: ishlatilmaydigan fayllar bor va hujjatlar
  to'plami yo'q. Shu sababli laboratoriyaga AMV sifatida **faqat kriptomodul** (keyinchalik agent bilan birga)
  taqdim etilgani ma'qul, veb-ilova esa uni ishlatuvchi tizim sifatida.

## 3. Topilmalar

### 3.1 Ishlatilmaydigan fayllar (54 ta)

To'liq ro'yxat — [hisobot-avto.md §2](hisobot-avto.md). Qo'lda tekshirildi: ularga hech qayerdan import yo'q.

- 34 ta `components/ui/*` — shadcn shablonidan qolgan, ishlatilmagan komponentlar.
- Ishlatilmaydigan hook va kutubxonalar: `hooks/useSignDocumentUser.ts`, `hooks/useBosSignDocuments.ts`,
  `lib/middlewareAuth.ts`, `lib/kotibiyatDocumentQueue.ts`, `lib/simple-offline-ratelimit.ts` va boshqalar.
- **E'tibor talab qiladi:** `lib/redis-ratelimit.ts` va `lib/redis.ts` — tashqi bulut xizmati (Upstash,
  `UPSTASH_REDIS_REST_URL`) uchun kod. Hozir ishlatilmaydi, lekin oflayn tizimda bunday kodning bo'lishi
  laboratoriya savoliga sabab bo'ladi.
- `data/mockDocuments.ts` — sinov ma'lumotlari.

Tavsiya: o'chirish yoki sababini hujjatlashtirish. O'chirish alohida commit bilan, sizning roziligingiz bilan qilinadi.

### 3.2 Ko'rib chiqilgan konstruksiyalar (xavfli emas)

| Joy | Nima | Baho |
|---|---|---|
| `lib/antivirus.ts` | `node:net` | Lokal ClamAV bilan ulanish (`CLAMAV_HOST`) — deklaratsiya qilingan funksiya |
| `app/api/waf/block/route.ts` | `node:net` | Faqat `isIP` — IP manzilni tekshirish |
| `app/layout.tsx` | `dangerouslySetInnerHTML` | O'zgarmas skript (tarjimani o'chirish, mavzu), foydalanuvchi ma'lumoti yo'q |
| `namunalar/*.tsx` (6 ta) | `dangerouslySetInnerHTML` | Hujjat matni `sanitizeDocumentHtml` orqali tozalanadi |
| `components/ui/chart.tsx` | `dangerouslySetInnerHTML` | Ishlatilmaydigan fayl (§3.1) |
| `agent/.../UsbKey.cs` | `DllImport kernel32` | Faqat `GetVolumeInformationW` — fleshka seriya raqamini o'qish |
| `agent/.../Program.cs` | «powershell» so'zi | Faqat o'rnatish bo'yicha yo'riqnoma matni, hech narsa ishga tushirilmaydi |

Koddagi tashqi (lokal tarmoqdan tashqari) manzillar: **yo'q**.

## 4. Laboratoriyaga topshirish uchun qolgan ishlar

1. Ishlatilmaydigan fayllarni olib tashlash (§3.1).
2. Rasmiy hujjatlar to'plami (ESPD shaklida): spetsifikatsiya, dastur tavsifi, sinov dasturi va metodikasi,
   operator qo'llanmasi. Asosi tayyor: [kriptografiya/README.md](../kriptografiya/README.md),
   [mezon-protokoli.md](../kriptografiya/mezon-protokoli.md), shu hujjat va avtomatik hisobot.
3. Qayta yig'iladigan build: bir xil manbadan ikki marta yig'ilgan Docker obrazi / bundle nazorat yig'indilarining
   mosligini ko'rsatuvchi skript.
4. 2-daraja kerak bo'lsa: tarmoqlar bo'yicha qamrov (V8 blok qamrovini manba xaritasi bilan) va bajarilish yo'llari ro'yxati.
5. Standartning rasmiy matnini olib, §2 jadvalini band raqamlari bilan aniqlashtirish.
