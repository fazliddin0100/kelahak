# Mezon/1 — xavfsiz kanal protokoli

Mezon/1 — ikki tomon (mijoz va server) orasida autentifikatsiyalangan va shifrlangan kanal o'rnatish protokoli.
Tuzilishi TLS 1.3 g'oyalariga tayanadi (efemer kalit almashuvi, transkript xeshi, Finished, KeyUpdate), lekin
**sim formati, sertifikat formati, kalit jadvali yorliqlari va algoritmlar to'plami mustaqil** va faqat milliy
standartlar algoritmlaridan foydalanadi. TLS bilan mos emas (versiya `0x4D31` = «M1»).

Realizatsiya: `lib/crypto/mezon/protocol.ts` (transportga bog'liq emas), testlar: `scripts/crypto/mezon-test.ts`.

## 1. Algoritmlar to'plami

`0x4D01  MEZON_BP256_MST285_AES256GCM`

| Vazifa | Algoritm |
|---|---|
| Kalit almashuvi | ECDH, brainpoolP256r1 (egri chiziq id `0x0001`), efemer kalitlar |
| Autentifikatsiya | O'zMSt 286:2024, 2-algoritm ERI |
| Xesh, transkript | O'zMSt 285:2024, 2-algoritm (tizim S-bloki) |
| Kalitlarni hosil qilish | HKDF (RFC 5869) HMAC-285 bilan |
| Yozuvlarni himoyalash | O'zMSt 270:2024, 2-algoritm (256 bitli kalit), GCM rejimi |

## 2. Yozuvlar qatlami

Barcha butun sonlar big-endian. `vecN` — N bitli uzunlik prefiksi + baytlar.

```
Yozuv = u8 tur ‖ u16 versiya (0x4D31) ‖ u16 uzunlik ‖ ma'lumot
tur:  21 ogohlantirish (faqat kalitlar o'rnatilgunga qadar ochiq)
      22 qo'l siqish     (faqat ClientHello/ServerHello ochiq)
      23 himoyalangan
```

Himoyalangan yozuv:

```
ichki   = mazmun ‖ u8 haqiqiy_tur (21 | 22 | 24=ilova ma'lumoti) ‖ 0x00* (to'ldirish)
nonce   = iv ⊕ (0^32 ‖ u64 seq)            — seq har yo'nalishda 0 dan, har yozuvda +1
shifr   = GCM-Seal(kalit, nonce, ichki, AAD = yozuv sarlavhasi)
```

Ochiq matn ≤ 16384 bayt. Ketma-ketlik raqami oshkor yuborilmaydi: takrorlangan, o'chirilgan yoki o'rni almashtirilgan
yozuv autentifikatsiyadan o'tmaydi (`bad_record_mac`) va ulanish yopiladi.

## 3. Qo'l siqish

```
Mijoz                                                   Server
ClientHello  (versiya, random, to'plamlar, egri, Q_m) -->
                                       <--  ServerHello (versiya, random, to'plam, Q_s)
                                            {CertificateRequest (kontekst)}   — ixtiyoriy
                                            {Certificate (zanjir)}
                                            {CertificateVerify (ERI)}
                                            {Finished}
{Certificate}, {CertificateVerify}  — so'ralgan bo'lsa
{Finished}                          -->
[ilova ma'lumotlari]               <-->     [ilova ma'lumotlari]
```

`{}` — qo'l siqish kalitlari bilan, `[]` — ilova kalitlari bilan himoyalangan.

Xabar: `u8 tur ‖ vec24 tana`. Turlar: 1 ClientHello, 2 ServerHello, 11 Certificate, 13 CertificateRequest,
15 CertificateVerify, 20 Finished, 24 KeyUpdate.

| Xabar | Tana |
|---|---|
| ClientHello | `u16 versiya ‖ 32 bayt random ‖ vec8 (u16 to'plamlar) ‖ u16 egri ‖ vec8 Q_m (04‖x‖y)` |
| ServerHello | `u16 versiya ‖ 32 bayt random ‖ u16 to'plam ‖ vec8 Q_s` |
| CertificateRequest | `vec8 kontekst (32 tasodifiy bayt)` |
| Certificate | `vec8 kontekst ‖ u8 soni ‖ (vec16 sertifikat)*` — server uchun kontekst bo'sh |
| CertificateVerify | `vec8 ERI (r‖s)` |
| Finished | `32 bayt` |
| KeyUpdate | `u8 javob_so'raladi (0/1)` |

Qabul qiluvchi efemer kalitni to'liq tekshiradi (egri chiziqda, O emas). Kutilmagan tartibdagi har qanday xabar —
`unexpected_message`.

## 4. Kalit jadvali

`Th(...)` — shu paytgacha yuborilgan/qabul qilingan barcha qo'l siqish xabarlarining (sarlavhasi bilan) 285 xeshi.

```
ExpandLabel(S, yorliq, ctx, L) = HKDF-Expand(S, u16 L ‖ vec8("mezon1 " ‖ yorliq) ‖ vec8 ctx, L)
Derive(S, yorliq, Th)          = ExpandLabel(S, yorliq, Th, 32)

Z        = x([d_e] Q_qarshi)                                 — ECDH
hs       = HKDF-Extract(salt = H("Mezon/1"), Z)
c_hs     = Derive(hs, "c hs", Th(CH..SH))
s_hs     = Derive(hs, "s hs", Th(CH..SH))
ms       = HKDF-Extract(salt = Derive(hs, "hosila", H("")), 0^256)
c_ap     = Derive(ms, "c ap",    Th(CH..server Finished))
s_ap     = Derive(ms, "s ap",    Th(CH..server Finished))
eksport  = Derive(ms, "eksport", Th(CH..server Finished))

kalit    = ExpandLabel(sir, "kalit", "", 32)
iv       = ExpandLabel(sir, "iv",    "", 12)
```

Efemer yopiq kalitlar `Z` hisoblangach o'chiriladi — **oldinga yo'naltirilgan maxfiylik**: uzoq muddatli ERI kaliti
keyinchalik oshkor bo'lsa ham, avvalgi seanslar ochilmaydi.

**Autentifikatsiya.**

```
CertificateVerify = ERI_286( H("Mezon/1 server CertificateVerify" ‖ 0x00 ‖ Th(...Certificate)) )
                    (mijoz uchun "Mezon/1 mijoz CertificateVerify")
Finished          = HMAC-285( ExpandLabel(c_hs | s_hs, "yakun", "", 32), Th(...oldingi xabar) )
```

CertificateVerify transkriptni — demak ikkala tomonning random va efemer kalitlarini — imzolaydi: MITM efemer kalitni
almashtira olmaydi, eski seansni takrorlab bo'lmaydi. Finished barcha qo'l siqish xabarlarini (jumladan taklif qilingan
to'plamlar ro'yxatini) tasdiqlaydi — **pasaytirish hujumi** aniqlanadi.

**Kalit yangilash.** `sir' = ExpandLabel(sir, "yangilash", "", 32)`. KeyUpdate eski kalit bilan yuboriladi, keyin
yuboruvchining yozish kaliti yangilanadi. Bir kalit bilan 2^24 yozuvdan keyin avtomatik yangilanadi (sozlanadi).

**Eksport.** `ExpandLabel(Derive(eksport, yorliq, H("")), "eksport", H(kontekst), L)` — ilova uchun kanalga
bog'langan qo'shimcha kalitlar (masalan, hujjatni shu seansga bog'lash).

## 5. Mezon sertifikati

X.509 o'rniga ixcham ikkilik format (`lib/crypto/mezon/cert.ts`):

```
TBS  = u8 versiya(1) ‖ vec8 seriya ‖ vec16 subyekt ‖ vec16 nashr_etuvchi ‖ u64 notBefore ‖ u64 notAfter
       ‖ u16 egri ‖ vec8 ochiq_kalit ‖ u8 bayroqlar (1 CA, 2 server, 4 mijoz)
Cert = vec16 TBS ‖ vec8 ERI_nashr_etuvchi( H("Mezon/1 sertifikat" ‖ 0x00 ‖ TBS) )
```

Zanjir tekshiruvi: uzunligi ≤ 4; har bir sertifikat muddati; nashr etuvchi CA bayrog'iga ega; imzolar; zanjir oxiri
ishonch langariga (o'z-o'zini imzolagan ildiz) olib boradi; oxirgi sertifikat maqsadi (server/mijoz) va server nomi.

## 6. Ogohlantirishlar

`u8 daraja (1 ogohlantirish, 2 halokatli) ‖ u8 kod`. Kodlar: 0 close_notify, 10 unexpected_message,
20 bad_record_mac, 22 record_overflow, 40 handshake_failure, 42 bad_certificate, 45 certificate_expired,
47 illegal_parameter, 48 unknown_ca, 50 decode_error, 51 decrypt_error, 70 protocol_version, 80 internal_error,
116 certificate_required. Har qanday xato ulanishni yopadi va kalitlar xotiradan o'chiriladi.

## 7. Tekshirilgan hujum ssenariylari

`scripts/crypto/mezon-test.ts`:

- yozuvni takrorlash, shifrmatnda 1 bitni o'zgartirish;
- ServerHello dagi efemer kalitni almashtirish (MITM), ClientHello ni o'zgartirish;
- boshqa server nomi, muddati o'tgan sertifikat, ishonchsiz CA, nomi bir xil lekin kaliti boshqa soxta ildiz;
- talab qilinganda mijoz sertifikatisiz ulanish, begona sertifikatni boshqa kalit bilan ishlatish;
- qo'l siqishdan oldin ilova ma'lumoti, TLS versiyali yozuv;
- 50 KB ma'lumotni 997 baytli bo'laklarda yetkazish, avtomatik va qo'lda kalit yangilash, close_notify.

## 8. Tizimga joylash (keyingi bosqichlar)

Mezon/1 mavjud HTTPS (TLS 1.3) ichida **qo'shimcha himoya qatlami** sifatida ishlatilishi rejalashtirilgan: TLS transport
va brauzer mosligini ta'minlaydi, Mezon esa ma'lumotni milliy algoritmlar bilan oxirigacha himoyalaydi. Ulash variantlari
(WebSocket kanali, agent ↔ server, CA ↔ server) alohida kelishiladi.
