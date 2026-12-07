# Tizim domeni: `mezon.internal`

Sayt IP manzil o'rniga **https://mezon.internal** nomi bilan ochiladi. `.internal` zonasi ICANN tomonidan
xususiy (ichki) tarmoqlar uchun ajratilgan (2024): uni sotib olish shart emas va u internetda hech qachon
boshqa saytga olib bormaydi.

Domen **IP o'zgarishini o'zi hal qilmaydi**: har bir kompyuter `mezon.internal` → server IP bog'lanishini
bilishi kerak. Buning uchun server IP si routerda qotiriladi va routerning DNS iga yozuv qo'shiladi.

## Hozirgi holat (server)

| | |
|---|---|
| Server kompyuteri | `WIN-TUTFNP13NQV`, simsiz tarmoq «Беспроводная сеть 3» |
| MAC manzil | `AC-72-89-00-D1-42` |
| Hozirgi IP | `192.168.100.11` (DHCP bergan — o'zgarib turadi) |
| Kerakli IP | `192.168.100.12` (barcha sozlamalar shunga yozilgan) |
| Router (shlyuz va DNS) | `192.168.100.1` |

## 1. Router: server IP sini qotirish va domen yozuvi (tarmoq administratori)

1. Routerga kiring: `http://192.168.100.1`.
2. **DHCP rezervatsiyasi** (DHCP → Address Reservation / Static Lease / «Привязка IP-MAC»):
   MAC `AC-72-89-00-D1-42` → IP `192.168.100.12`.
3. **DNS yozuvi** (DNS → Static DNS / Local DNS / Host records): `mezon.internal` → `192.168.100.12`.
   MikroTik misoli: `/ip dns static add name=mezon.internal address=192.168.100.12`
   Router DNS yozuvini qo'llamasa — 4-band (hosts fayli).
4. Server kompyuterida tarmoqni qayta ulang (yoki `ipconfig /release` va `ipconfig /renew`) — IP `.12` bo'lishi kerak.
5. Istalgan kompyuterda tekshiring: `nslookup mezon.internal` → `192.168.100.12`.

Kompyuterlar DNS sifatida routerni (`192.168.100.1`) ishlatishi kerak — odatda DHCP shunday beradi.

## 2. Server HTTPS sertifikati (oflayn CA kompyuterida)

Brauzer `https://mezon.internal` ni xavfsiz deb ko'rishi uchun server sertifikatida shu nom bo'lishi kerak.
Hozirgi bosh CA `pathlen:0` — oraliq CA server sertifikati bera olmaydi, shuning uchun uni **bosh CA**
(oflayn kompyuter) imzolaydi:

```bash
bash scripts/pki/issue-server.sh server mezon.internal localhost 192.168.100.12 127.0.0.1
```

Natija `secrets/pki-servers/server/` da: `server.key`, `server.crt`, `server.fullchain.crt`. Ularni fleshkada
server kompyuteridagi `E:\kelahak\secrets\pki-servers\server\` ga ko'chiring (eskisini avval zaxiralang), keyin:

```powershell
docker exec mysayt-nginx-prod nginx -s reload
```

Foydalanuvchi kompyuterlari «Mezon TEST Root CA» ga allaqachon ishonadi — qo'shimcha o'rnatish shart emas.

## 3. Mezon agenti (har bir kompyuterda)

Agent faqat ruxsat etilgan saytlarga javob beradi. Yangi paket (`agent\dist`) ro'yxatida
`https://mezon.internal` va `https://192.168.100.12` bor. Har bir kompyuterda administrator sifatida:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

`install.ps1` eski va yangi saytlarni birlashtiradi va xizmatni qayta ishga tushiradi.

## 4. Router DNS bo'lmasa: hosts fayli (zaxira yo'l)

Har bir kompyuterda `C:\Windows\System32\drivers\etc\hosts` ga (administrator sifatida):

```
192.168.100.12   mezon.internal
```

Bu yo'l server IP si qotirilgan bo'lsagina ishonchli (1-bandning 2-qadami).

## 5. E-IMZO sertifikatlari — o'tish davri

`MEZON_DOMAIN=mezon.internal` yozilgach, superadmin beradigan **yangi** E-IMZO sertifikatlari shu domenga
bog'lanadi. Avval berilgan (domensiz) sertifikatlar o'tish davrida qabul qilinadi:

```
EIMZO_DOMAIN_LEGACY_CERTS=true
```

Boshqa domenga berilgan sertifikatlar baribir rad etiladi. Hamma userga yangi E-IMZO berilgach
`EIMZO_DOMAIN_LEGACY_CERTS` ni o'chiring va ilovani qayta ishga tushiring.

## Tekshirish

- `nslookup mezon.internal` → `192.168.100.12`
- Brauzerda `https://mezon.internal` qulf belgisi bilan ochiladi
- Kirish sahifasida fleshkadagi E-IMZO kalitlari ko'rinadi
