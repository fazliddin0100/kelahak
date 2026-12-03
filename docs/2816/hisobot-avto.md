# O‘z DSt 2816 — avtomatlashtirilgan NDV tahlili natijalari

> Bu fayl `scripts/ndv/analyze.ts` tomonidan yaratilgan; qo‘lda tahrirlamang. Izoh va xulosalar: [README.md](README.md).

## 1. Tahlil obyekti

- Loyiha fayllari (git, TypeScript/JavaScript): **488**; Mezon agenti (C#): **4** fayl, 847 satr.
- Kriptografik modul (`lib/crypto/uz`, `lib/crypto/mezon`): **17** fayl, 3685 satr, **227** funksional obyekt, **80** axborot obyekti (modul darajasidagi o‘zgarmas/jadval).
- Kriptografik modulning tashqi importlari: `node:fs`, `node:path`.
- npm bog‘liqliklari: to‘g‘ridan-to‘g‘ri 73 + 16 (dev), `package-lock.json` da jami 858 paket (versiyalari qotirilgan).

## 2. Fayl darajasida ortiqchalik

Kirish nuqtalari: Next.js `app/**/(page|layout|route|…)`, `middleware.ts`, `instrumentation*.ts`, `next.config.ts`, `scripts/**`, `prisma/**`. Ulardan import grafi bo‘yicha erishib bo‘lmaydigan fayllar:

- `app/kotibiyat/(navbar)/reg-documents.tsx`
- `app/user/(navbar)/jurnal.tsx`
- `components/modals/UserCredentialsSection.tsx`
- `components/ui/accordion.tsx`
- `components/ui/alert.tsx`
- `components/ui/aspect-ratio.tsx`
- `components/ui/breadcrumb.tsx`
- `components/ui/button-group.tsx`
- `components/ui/calendar.tsx`
- `components/ui/card.tsx`
- `components/ui/chart.tsx`
- `components/ui/collapsible.tsx`
- `components/ui/context-menu.tsx`
- `components/ui/drawer.tsx`
- `components/ui/dropdown-menu.tsx`
- `components/ui/empty.tsx`
- `components/ui/field.tsx`
- `components/ui/hover-card.tsx`
- `components/ui/input-group.tsx`
- `components/ui/input-otp.tsx`
- `components/ui/item.tsx`
- `components/ui/kbd.tsx`
- `components/ui/menubar.tsx`
- `components/ui/navigation-menu.tsx`
- `components/ui/pagination.tsx`
- `components/ui/progress.tsx`
- `components/ui/radio-group.tsx`
- `components/ui/resizable.tsx`
- `components/ui/scroll-area.tsx`
- `components/ui/sheet.tsx`
- `components/ui/sidebar.tsx`
- `components/ui/skeleton.tsx`
- `components/ui/slider.tsx`
- `components/ui/spinner.tsx`
- `components/ui/switch.tsx`
- `components/ui/toggle-group.tsx`
- `components/ui/toggle.tsx`
- `components/user-avatar.tsx`
- `data/mockDocuments.ts`
- `hooks/seCheckUser.ts`
- `hooks/setEditorContentHook.tsx`
- `hooks/use-mobile.ts`
- `hooks/useBosSignDocuments.ts`
- `hooks/useKotibiyatUsers.ts`
- `hooks/useSignDocumentUser.ts`
- `interfaces/Role.ts`
- `lib/axios.ts`
- `lib/kotibiyatDocumentQueue.ts`
- `lib/middlewareAuth.ts`
- `lib/redis-ratelimit.ts`
- `lib/redis.ts`
- `lib/security.ts`
- `lib/simple-offline-ratelimit.ts`
- `types/documentType.ts`

## 3. Kriptografik modul: funksional obyektlar

| Funksional obyekt | Tur | Satr | Eksport | Chaqiradi | Chaqiriladi | Testda bajarildi |
|---|---|---|---|---|---|---|
| `lib/crypto/mezon/cert.ts#issueCert` | funksiya | 50 | ha | 12 | 2 | 7 |
| `lib/crypto/mezon/cert.ts#parseCert` | funksiya | 66 | ha | 9 | 1 | 37 |
| `lib/crypto/mezon/cert.ts#selfSignedRoot` | funksiya | 128 | ha | 1 | 1 | 3 |
| `lib/crypto/mezon/cert.ts#tbsDigest` | funksiya | 35 | yo‘q | 1 | 2 | 36 |
| `lib/crypto/mezon/cert.ts#verifyChain` | funksiya | 92 | ha | 3 | 2 | 13 |
| `lib/crypto/mezon/codec.ts#Reader.constructor` | konstruktor | 59 | ha | 0 | 11 | 213 |
| `lib/crypto/mezon/codec.ts#Reader.end` | metod | 111 | ha | 0 | 7 | 131 |
| `lib/crypto/mezon/codec.ts#Reader.need` | xususiy metod | 61 | yo‘q | 0 | 5 | 1,198 |
| `lib/crypto/mezon/codec.ts#Reader.raw` | metod | 93 | ha | 1 | 5 | 1,457 |
| `lib/crypto/mezon/codec.ts#Reader.remaining` | metod | 108 | ha | 0 | 2 | 158 |
| `lib/crypto/mezon/codec.ts#Reader.u16` | metod | 68 | ha | 1 | 4 | 952 |
| `lib/crypto/mezon/codec.ts#Reader.u24` | metod | 74 | ha | 1 | 1 | 223 |
| `lib/crypto/mezon/codec.ts#Reader.u32` | metod | 80 | ha | 1 | 1 | 176 |
| `lib/crypto/mezon/codec.ts#Reader.u64` | metod | 86 | ha | 1 | 1 | 88 |
| `lib/crypto/mezon/codec.ts#Reader.u8` | metod | 64 | ha | 1 | 5 | 1,438 |
| `lib/crypto/mezon/codec.ts#Reader.vec16` | metod | 102 | ha | 2 | 2 | 212 |
| `lib/crypto/mezon/codec.ts#Reader.vec24` | metod | 105 | ha | 2 | 1 | 223 |
| `lib/crypto/mezon/codec.ts#Reader.vec8` | metod | 99 | ha | 2 | 6 | 970 |
| `lib/crypto/mezon/codec.ts#utf8Dec` | funksiya | 117 | ha | 0 | 2 | 74 |
| `lib/crypto/mezon/codec.ts#utf8Enc` | funksiya | 116 | ha | 0 | 6 | 415 |
| `lib/crypto/mezon/codec.ts#Writer.bytes` | metod | 46 | ha | 0 | 10 | 713 |
| `lib/crypto/mezon/codec.ts#Writer.push` | xususiy metod | 10 | yo‘q | 0 | 5 | 3,048 |
| `lib/crypto/mezon/codec.ts#Writer.raw` | metod | 31 | ha | 1 | 5 | 1,457 |
| `lib/crypto/mezon/codec.ts#Writer.u16` | metod | 18 | ha | 1 | 7 | 952 |
| `lib/crypto/mezon/codec.ts#Writer.u24` | metod | 21 | ha | 1 | 1 | 223 |
| `lib/crypto/mezon/codec.ts#Writer.u32` | metod | 24 | ha | 1 | 1 | 176 |
| `lib/crypto/mezon/codec.ts#Writer.u64` | metod | 27 | ha | 1 | 1 | 88 |
| `lib/crypto/mezon/codec.ts#Writer.u8` | metod | 15 | ha | 1 | 8 | 1,438 |
| `lib/crypto/mezon/codec.ts#Writer.vec16` | metod | 38 | ha | 2 | 3 | 212 |
| `lib/crypto/mezon/codec.ts#Writer.vec24` | metod | 42 | ha | 2 | 3 | 223 |
| `lib/crypto/mezon/codec.ts#Writer.vec8` | metod | 34 | ha | 2 | 6 | 970 |
| `lib/crypto/mezon/protocol.ts#deriveSecret` | funksiya | 68 | yo‘q | 1 | 3 | 134 |
| `lib/crypto/mezon/protocol.ts#destroyDirection` | funksiya | 82 | yo‘q | 2 | 5 | 78 |
| `lib/crypto/mezon/protocol.ts#expandLabel` | funksiya | 63 | yo‘q | 5 | 6 | 350 |
| `lib/crypto/mezon/protocol.ts#makeDirection` | funksiya | 74 | yo‘q | 3 | 6 | 86 |
| `lib/crypto/mezon/protocol.ts#MezonAlert.constructor` | konstruktor | 53 | ha | 0 | 11 | 16 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.checkPeerChain` | xususiy metod | 432 | yo‘q | 3 | 2 | 13 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.close` | metod | 250 | ha | 3 | 1 | 1 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.computeAppSecrets` | xususiy metod | 389 | yo‘q | 5 | 2 | 20 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.computeHandshakeSecrets` | xususiy metod | 378 | yo‘q | 7 | 2 | 26 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.constructor` | konstruktor | 150 | ha | 0 | 2 | 28 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.cvDigest` | xususiy metod | 409 | yo‘q | 3 | 2 | 24 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.emitHandshake` | xususiy metod | 196 | yo‘q | 4 | 4 | 80 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.emitRecord` | xususiy metod | 181 | yo‘q | 8 | 4 | 117 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.established` | getter | 160 | ha | 0 | 1 | 14 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.exportKeyingMaterial` | metod | 258 | ha | 3 | 1 | 2 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.finishedMac` | xususiy metod | 402 | yo‘q | 4 | 3 | 32 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.finishHandshake` | xususiy metod | 600 | yo‘q | 1 | 2 | 12 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.flush` | xususiy metod | 203 | yo‘q | 1 | 5 | 146 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.handleHandshake` | xususiy metod | 341 | yo‘q | 12 | 1 | 69 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.isClosed` | getter | 163 | ha | 0 | 2 | 155 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.keyUpdate` | metod | 243 | ha | 2 | 1 | 1 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.now` | xususiy metod | 175 | yo‘q | 0 | 1 | 13 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.onClientFlight` | xususiy metod | 500 | yo‘q | 9 | 1 | 10 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.onClientHello` | xususiy metod | 455 | yo‘q | 22 | 1 | 13 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.onServerFlight` | xususiy metod | 554 | yo‘q | 18 | 1 | 28 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.onServerHello` | xususiy metod | 530 | yo‘q | 9 | 1 | 13 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.parseCertificate` | xususiy metod | 421 | yo‘q | 7 | 2 | 14 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.peerCertificate` | getter | 167 | ha | 0 | 1 | 3 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.peerCertificateChain` | getter | 171 | ha | 0 | 1 | 2 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.processRecord` | xususiy metod | 298 | yo‘q | 12 | 1 | 102 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.receive` | metod | 264 | ha | 7 | 1 | 118 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.send` | metod | 232 | ha | 2 | 1 | 17 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.sendCertificateFlight` | xususiy metod | 413 | yo‘q | 7 | 2 | 15 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.sendKeyUpdate` | xususiy metod | 365 | yo‘q | 10 | 3 | 5 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.start` | metod | 216 | ha | 9 | 1 | 13 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.teardown` | xususiy metod | 607 | yo‘q | 2 | 3 | 22 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.th` | xususiy metod | 209 | yo‘q | 1 | 4 | 102 |
| `lib/crypto/mezon/protocol.ts#MezonEndpoint.verifyPeerCv` | xususiy metod | 444 | yo‘q | 6 | 2 | 9 |
| `lib/crypto/mezon/protocol.ts#nonce` | funksiya | 88 | yo‘q | 3 | 3 | 169 |
| `lib/crypto/mezon/suite.ts#curveId` | funksiya | 22 | ha | 0 | 5 | 33 |
| `lib/crypto/mezon/suite.ts#H` | funksiya | 32 | ha | 1 | 8 | 212 |
| `lib/crypto/uz/bytes.ts#bigFromHex` | funksiya | 122 | ha | 0 | 6 | 35 |
| `lib/crypto/uz/bytes.ts#bigToBytesBE` | funksiya | 111 | ha | 1 | 6 | 186 |
| `lib/crypto/uz/bytes.ts#bigToBytesLE` | funksiya | 118 | ha | 1 | 7 | 5 |
| `lib/crypto/uz/bytes.ts#bytesToBigBE` | funksiya | 103 | ha | 1 | 8 | 614 |
| `lib/crypto/uz/bytes.ts#bytesToBigLE` | funksiya | 107 | ha | 1 | 2 | 71 |
| `lib/crypto/uz/bytes.ts#bytesToHex` | funksiya | 21 | ha | 0 | 11 | 1,213 |
| `lib/crypto/uz/bytes.ts#concatBytes` | funksiya | 37 | ha | 0 | 13 | 776 |
| `lib/crypto/uz/bytes.ts#equalBytes` | funksiya | 57 | ha | 0 | 8 | 111 |
| `lib/crypto/uz/bytes.ts#hexToBytes` | funksiya | 13 | ha | 0 | 8 | 303 |
| `lib/crypto/uz/bytes.ts#leToWordHex` | funksiya | 33 | ha | 1 | 8 | 39 |
| `lib/crypto/uz/bytes.ts#randomBytes` | funksiya | 129 | ha | 0 | 11 | 94,664 |
| `lib/crypto/uz/bytes.ts#readU32BE` | funksiya | 86 | ha | 0 | 8 | 597,101 |
| `lib/crypto/uz/bytes.ts#readU32LE` | funksiya | 68 | ha | 0 | 7 | 282,954 |
| `lib/crypto/uz/bytes.ts#u64BE` | funksiya | 91 | ha | 0 | 2 | 169 |
| `lib/crypto/uz/bytes.ts#utf8` | funksiya | 64 | ha | 0 | 8 | 49 |
| `lib/crypto/uz/bytes.ts#wipe` | funksiya | 138 | ha | 0 | 20 | 10,224 |
| `lib/crypto/uz/bytes.ts#wordHexToLe` | funksiya | 28 | ha | 1 | 5 | 17 |
| `lib/crypto/uz/bytes.ts#writeU32BE` | funksiya | 79 | ha | 0 | 8 | 298,459 |
| `lib/crypto/uz/bytes.ts#writeU32LE` | funksiya | 72 | ha | 0 | 6 | 56,702 |
| `lib/crypto/uz/bytes.ts#xorBytes` | funksiya | 49 | ha | 0 | 3 | 172 |
| `lib/crypto/uz/katManual.ts#bytesLabel` | funksiya | 34 | yo‘q | 0 | 1 | 21 |
| `lib/crypto/uz/katManual.ts#checkLength` | funksiya | 51 | yo‘q | 0 | 1 | 22 |
| `lib/crypto/uz/katManual.ts#clean` | funksiya | 30 | yo‘q | 0 | 2 | 73 |
| `lib/crypto/uz/katManual.ts#compareExpected` | funksiya | 212 | yo‘q | 2 | 1 | 22 |
| `lib/crypto/uz/katManual.ts#compute` | funksiya | 147 | yo‘q | 31 | 1 | 12 |
| `lib/crypto/uz/katManual.ts#curveOf` | funksiya | 112 | yo‘q | 0 | 2 | 6 |
| `lib/crypto/uz/katManual.ts#extraChecks` | funksiya | 120 | yo‘q | 2 | 1 | 12 |
| `lib/crypto/uz/katManual.ts#groupWords` | funksiya | 31 | yo‘q | 0 | 2 | 8 |
| `lib/crypto/uz/katManual.ts#intOut` | funksiya | 33 | yo‘q | 0 | 1 | 10 |
| `lib/crypto/uz/katManual.ts#parseField` | funksiya | 59 | yo‘q | 6 | 1 | 49 |
| `lib/crypto/uz/katManual.ts#parseSBox` | funksiya | 36 | yo‘q | 1 | 1 | 2 |
| `lib/crypto/uz/katManual.ts#runManualCheck` | funksiya | 246 | ha | 5 | 2 | 14 |
| `lib/crypto/uz/katManual.ts#sboxOf` | funksiya | 115 | yo‘q | 0 | 1 | 4 |
| `lib/crypto/uz/katManual.ts#visible` | funksiya | 110 | yo‘q | 0 | 1 | 52 |
| `lib/crypto/uz/katManual.ts#wordsOut` | funksiya | 32 | yo‘q | 2 | 1 | 4 |
| `lib/crypto/uz/katReport.ts#aesSection` | funksiya | 41 | yo‘q | 11 | 1 | 1 |
| `lib/crypto/uz/katReport.ts#block64Section` | funksiya | 145 | yo‘q | 7 | 1 | 1 |
| `lib/crypto/uz/katReport.ts#buildKatReport` | funksiya | 318 | ha | 5 | 2 | 1 |
| `lib/crypto/uz/katReport.ts#hashSection` | funksiya | 175 | yo‘q | 6 | 1 | 1 |
| `lib/crypto/uz/katReport.ts#hx` | funksiya | 39 | yo‘q | 0 | 1 | 17 |
| `lib/crypto/uz/katReport.ts#norm` | funksiya | 27 | yo‘q | 0 | 1 | 102 |
| `lib/crypto/uz/katReport.ts#out` | funksiya | 29 | yo‘q | 1 | 4 | 51 |
| `lib/crypto/uz/katReport.ts#sboxRows` | funksiya | 139 | yo‘q | 0 | 1 | 1 |
| `lib/crypto/uz/katReport.ts#signSection` | funksiya | 225 | yo‘q | 7 | 1 | 1 |
| `lib/crypto/uz/mst270Aes.ts#expandKey` | funksiya | 60 | ha | 2 | 1 | 387 |
| `lib/crypto/uz/mst270Aes.ts#gctr` | funksiya | 348 | yo‘q | 4 | 2 | 492 |
| `lib/crypto/uz/mst270Aes.ts#gfMul` | funksiya | 196 | yo‘q | 0 | 1 | 3 |
| `lib/crypto/uz/mst270Aes.ts#gfMulSpec` | funksiya | 214 | ha | 3 | 1 | 3 |
| `lib/crypto/uz/mst270Aes.ts#Ghash.constructor` | konstruktor | 261 | yo‘q | 1 | 4 | 263 |
| `lib/crypto/uz/mst270Aes.ts#Ghash.digest` | metod | 323 | yo‘q | 2 | 3 | 263 |
| `lib/crypto/uz/mst270Aes.ts#Ghash.mulBlock` | xususiy metod | 287 | yo‘q | 0 | 1 | 74,039 |
| `lib/crypto/uz/mst270Aes.ts#Ghash.update` | metod | 311 | yo‘q | 2 | 4 | 777 |
| `lib/crypto/uz/mst270Aes.ts#gmul` | funksiya | 14 | yo‘q | 1 | 2 | 135,748 |
| `lib/crypto/uz/mst270Aes.ts#inc32` | funksiya | 343 | yo‘q | 2 | 2 | 241 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.addRoundKey` | xususiy metod | 91 | yo‘q | 0 | 2 | 2,735 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.constructor` | konstruktor | 86 | ha | 1 | 10 | 387 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.decryptBlock` | metod | 158 | ha | 2 | 3 | 9 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.encryptBlock` | metod | 124 | ha | 3 | 5 | 375 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.encryptBlockSpec` | metod | 134 | ha | 2 | 3 | 202 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.encryptWords` | metod | 105 | ha | 0 | 2 | 74,025 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.roundWord` | metod | 184 | ha | 0 | 2 | 6 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Aes.wipe` | metod | 188 | ha | 0 | 1 | 148 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Gcm.constructor` | konstruktor | 383 | ha | 2 | 11 | 164 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Gcm.j0` | xususiy metod | 388 | yo‘q | 3 | 2 | 251 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Gcm.open` | metod | 420 | ha | 7 | 5 | 83 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Gcm.seal` | metod | 402 | ha | 6 | 7 | 168 |
| `lib/crypto/uz/mst270Aes.ts#Mst270Gcm.wipe` | metod | 435 | ha | 2 | 2 | 148 |
| `lib/crypto/uz/mst270Aes.ts#xtime` | funksiya | 11 | yo‘q | 0 | 4 | 1,010,246 |
| `lib/crypto/uz/mst270Block64.ts#add32` | funksiya | 29 | yo‘q | 0 | 1 | 23 |
| `lib/crypto/uz/mst270Block64.ts#add32m1` | funksiya | 31 | yo‘q | 0 | 1 | 23 |
| `lib/crypto/uz/mst270Block64.ts#buildTables` | funksiya | 48 | yo‘q | 1 | 1 | 28,276 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.cfbDecrypt` | metod | 207 | ha | 1 | 2 | 1 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.cfbEncrypt` | metod | 194 | ha | 1 | 2 | 1 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.constructor` | konstruktor | 68 | ha | 2 | 12 | 28,276 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.decryptBlock` | metod | 147 | ha | 3 | 4 | 25 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.decryptWords` | metod | 103 | ha | 1 | 1 | 25 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.ecbDecrypt` | metod | 164 | ha | 1 | 2 | 4 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.ecbEncrypt` | metod | 157 | ha | 1 | 2 | 2 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.encryptBlock` | metod | 138 | ha | 3 | 8 | 28,296 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.encryptWords` | metod | 83 | ha | 1 | 3 | 28,326 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.f` | xususiy metod | 76 | yo‘q | 0 | 3 | 908,000 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.gamma` | metod | 173 | ha | 5 | 2 | 3 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.imito` | metod | 227 | ha | 3 | 4 | 8 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.mac16` | xususiy metod | 125 | yo‘q | 1 | 1 | 48 |
| `lib/crypto/uz/mst270Block64.ts#Mst270Block64.wipe` | metod | 245 | ha | 0 | 3 | 28,260 |
| `lib/crypto/uz/mst270Block64.ts#unwrapKey` | funksiya | 264 | ha | 4 | 3 | 3 |
| `lib/crypto/uz/mst270Block64.ts#validateSBox` | funksiya | 36 | ha | 0 | 6 | 28,282 |
| `lib/crypto/uz/mst270Block64.ts#wrapKey` | funksiya | 254 | ha | 4 | 2 | 1 |
| `lib/crypto/uz/mst285Hash.ts#A` | funksiya | 26 | yo‘q | 0 | 1 | 63,576 |
| `lib/crypto/uz/mst285Hash.ts#add256` | funksiya | 64 | yo‘q | 0 | 2 | 4,534 |
| `lib/crypto/uz/mst285Hash.ts#generateKeys` | funksiya | 76 | ha | 3 | 1 | 7,064 |
| `lib/crypto/uz/mst285Hash.ts#lengthWord` | funksiya | 120 | yo‘q | 0 | 1 | 1,265 |
| `lib/crypto/uz/mst285Hash.ts#mst285` | funksiya | 192 | ha | 3 | 1 | 1 |
| `lib/crypto/uz/mst285Hash.ts#Mst285Hash.compress` | xususiy metod | 152 | yo‘q | 2 | 1 | 3,269 |
| `lib/crypto/uz/mst285Hash.ts#Mst285Hash.constructor` | konstruktor | 143 | ha | 0 | 11 | 1,265 |
| `lib/crypto/uz/mst285Hash.ts#Mst285Hash.digest` | metod | 176 | ha | 4 | 6 | 1,265 |
| `lib/crypto/uz/mst285Hash.ts#Mst285Hash.update` | metod | 159 | ha | 1 | 6 | 3,526 |
| `lib/crypto/uz/mst285Hash.ts#P` | funksiya | 39 | yo‘q | 0 | 1 | 28,256 |
| `lib/crypto/uz/mst285Hash.ts#psiInPlace` | funksiya | 46 | yo‘q | 0 | 2 | 522,736 |
| `lib/crypto/uz/mst285Hash.ts#psiN` | funksiya | 53 | yo‘q | 1 | 1 | 14,128 |
| `lib/crypto/uz/mst285Hash.ts#stepFunction` | funksiya | 91 | ha | 8 | 2 | 7,064 |
| `lib/crypto/uz/mst285Hash.ts#xor32` | funksiya | 57 | yo‘q | 0 | 2 | 63,576 |
| `lib/crypto/uz/mst285Mac.ts#hash285` | funksiya | 14 | ha | 3 | 5 | 1,257 |
| `lib/crypto/uz/mst285Mac.ts#hkdfExpand` | funksiya | 64 | ha | 3 | 6 | 375 |
| `lib/crypto/uz/mst285Mac.ts#hkdfExtract` | funksiya | 59 | ha | 1 | 7 | 71 |
| `lib/crypto/uz/mst285Mac.ts#hmac285` | funksiya | 51 | ha | 3 | 6 | 114 |
| `lib/crypto/uz/mst285Mac.ts#Hmac285.constructor` | konstruktor | 24 | ha | 2 | 5 | 492 |
| `lib/crypto/uz/mst285Mac.ts#Hmac285.mac` | metod | 35 | ha | 2 | 4 | 520 |
| `lib/crypto/uz/mst285Mac.ts#Hmac285.verify` | metod | 42 | ha | 2 | 1 | 2 |
| `lib/crypto/uz/mst285Mac.ts#Hmac285.wipe` | metod | 46 | ha | 1 | 3 | 491 |
| `lib/crypto/uz/mst285Mac.ts#pbkdf2_285` | funksiya | 79 | ha | 5 | 1 | 2 |
| `lib/crypto/uz/mst286Sign.ts#basePoint` | funksiya | 201 | ha | 0 | 7 | 123 |
| `lib/crypto/uz/mst286Sign.ts#decodePoint` | funksiya | 296 | ha | 3 | 6 | 69 |
| `lib/crypto/uz/mst286Sign.ts#deriveK` | funksiya | 327 | yo‘q | 8 | 1 | 24 |
| `lib/crypto/uz/mst286Sign.ts#doubleMul` | funksiya | 184 | yo‘q | 4 | 1 | 47 |
| `lib/crypto/uz/mst286Sign.ts#ecdh` | funksiya | 375 | ha | 3 | 3 | 31 |
| `lib/crypto/uz/mst286Sign.ts#encodePoint` | funksiya | 289 | ha | 2 | 6 | 39 |
| `lib/crypto/uz/mst286Sign.ts#generateKeyPair` | funksiya | 276 | ha | 6 | 5 | 36 |
| `lib/crypto/uz/mst286Sign.ts#hashToE` | funksiya | 306 | ha | 2 | 2 | 71 |
| `lib/crypto/uz/mst286Sign.ts#invMod` | funksiya | 48 | ha | 1 | 5 | 208 |
| `lib/crypto/uz/mst286Sign.ts#isOnCurve` | funksiya | 155 | ha | 1 | 6 | 150 |
| `lib/crypto/uz/mst286Sign.ts#isProbablePrime` | funksiya | 75 | ha | 4 | 1 | 4 |
| `lib/crypto/uz/mst286Sign.ts#jAdd` | funksiya | 122 | yo‘q | 2 | 3 | 37,849 |
| `lib/crypto/uz/mst286Sign.ts#jDouble` | funksiya | 108 | yo‘q | 1 | 3 | 40,662 |
| `lib/crypto/uz/mst286Sign.ts#mod` | funksiya | 42 | ha | 0 | 14 | 229,619 |
| `lib/crypto/uz/mst286Sign.ts#pointAdd` | funksiya | 162 | ha | 3 | 3 | 4 |
| `lib/crypto/uz/mst286Sign.ts#powMod` | funksiya | 63 | ha | 1 | 1 | 336 |
| `lib/crypto/uz/mst286Sign.ts#publicFromPrivate` | funksiya | 284 | ha | 2 | 7 | 9 |
| `lib/crypto/uz/mst286Sign.ts#scalarMul` | funksiya | 167 | ha | 4 | 9 | 112 |
| `lib/crypto/uz/mst286Sign.ts#sign` | funksiya | 338 | ha | 5 | 5 | 24 |
| `lib/crypto/uz/mst286Sign.ts#signWithK` | funksiya | 312 | ha | 3 | 8 | 28 |
| `lib/crypto/uz/mst286Sign.ts#toAffine` | funksiya | 148 | yo‘q | 1 | 3 | 163 |
| `lib/crypto/uz/mst286Sign.ts#toJ` | funksiya | 144 | yo‘q | 0 | 3 | 214 |
| `lib/crypto/uz/mst286Sign.ts#validateCurve` | funksiya | 237 | ha | 6 | 1 | 2 |
| `lib/crypto/uz/mst286Sign.ts#verify` | funksiya | 368 | ha | 2 | 5 | 42 |
| `lib/crypto/uz/mst286Sign.ts#verifyRS` | funksiya | 355 | ha | 6 | 8 | 49 |
| `lib/crypto/uz/params.ts#readSBoxHex` | funksiya | 17 | yo‘q | 0 | 1 | 1 |
| `lib/crypto/uz/params.ts#resetSystemParamsForTests` | funksiya | 55 | ha | 0 | 1 | 1 |
| `lib/crypto/uz/params.ts#systemCrypto` | funksiya | 50 | ha | 1 | 1 | 1 |
| `lib/crypto/uz/params.ts#systemHashParams` | funksiya | 44 | ha | 1 | 4 | 2 |
| `lib/crypto/uz/params.ts#systemHashParamsOrNull` | funksiya | 30 | ha | 3 | 6 | 4 |
| `lib/crypto/uz/sbox.ts#analyzeNode` | funksiya | 69 | ha | 3 | 3 | 6,204 |
| `lib/crypto/uz/sbox.ts#assertProductionSBox` | funksiya | 85 | ha | 2 | 4 | 2 |
| `lib/crypto/uz/sbox.ts#decodeSBox` | funksiya | 98 | ha | 1 | 3 | 2 |
| `lib/crypto/uz/sbox.ts#differentialUniformity` | funksiya | 19 | ha | 0 | 1 | 6,204 |
| `lib/crypto/uz/sbox.ts#encodeSBox` | funksiya | 94 | ha | 0 | 2 | 5 |
| `lib/crypto/uz/sbox.ts#generateSBox` | funksiya | 117 | ha | 2 | 3 | 3 |
| `lib/crypto/uz/sbox.ts#linearity` | funksiya | 36 | ha | 1 | 1 | 6,204 |
| `lib/crypto/uz/sbox.ts#minAlgebraicDegree` | funksiya | 49 | ha | 2 | 1 | 6,204 |
| `lib/crypto/uz/sbox.ts#nodeMeetsCriteria` | funksiya | 78 | ha | 1 | 3 | 6,195 |
| `lib/crypto/uz/sbox.ts#parity4` | funksiya | 29 | yo‘q | 0 | 2 | 25,312,320 |
| `lib/crypto/uz/sbox.ts#popcnt` | funksiya | 61 | yo‘q | 0 | 1 | 705,008 |
| `lib/crypto/uz/sbox.ts#uniform` | funksiya | 108 | yo‘q | 0 | 1 | 92,655 |
| `lib/crypto/uz/selfTest.ts#expect` | funksiya | 14 | yo‘q | 0 | 1 | 6 |
| `lib/crypto/uz/selfTest.ts#runCryptoSelfTest` | funksiya | 22 | ha | 21 | 2 | 1 |

### 3.1 Funksiya darajasida ortiqchalik

- Eksport qilinmagan va hech qayerdan chaqirilmaydigan funksiyalar (o‘lik kod): **yo‘q**.
- Eksport qilingan, lekin tizimda (testlardan tashqari) hali ishlatilmaydigan funksiyalar: 20. Bu kutilgan holat — modul hali tizimga ulanmagan (integratsiya bosqichlari).

### 3.2 Dinamik tahlil (testlar)

- `scripts/crypto/selftest.ts`: Jami: 143 OK, 0 XATO
- `scripts/crypto/mezon-test.ts`: Jami: 27 OK, 0 XATO  (1.9 s)
- Testlarda bir marta ham bajarilmagan funksional obyektlar: **yo‘q**.

### 3.3 Axborot obyektlari (modul darajasidagi qiymatlar)

| Obyekt | Satr | Eksport | Murojaat qiluvchilar |
|---|---|---|---|
| `lib/crypto/mezon/cert.ts#CERT_CTX` | 33 | yo‘q | 1 |
| `lib/crypto/mezon/cert.ts#CERT_FLAG_CA` | 15 | ha | 3 |
| `lib/crypto/mezon/cert.ts#CERT_FLAG_CLIENT` | 17 | ha | 3 |
| `lib/crypto/mezon/cert.ts#CERT_FLAG_SERVER` | 16 | ha | 3 |
| `lib/crypto/mezon/protocol.ts#ALERT` | 30 | ha | 12 |
| `lib/crypto/mezon/protocol.ts#CT_ALERT` | 17 | ha | 3 |
| `lib/crypto/mezon/protocol.ts#CT_APPDATA` | 20 | ha | 2 |
| `lib/crypto/mezon/protocol.ts#CT_HANDSHAKE` | 18 | ha | 4 |
| `lib/crypto/mezon/protocol.ts#CT_PROTECTED` | 19 | ha | 3 |
| `lib/crypto/mezon/protocol.ts#HEADER_LEN` | 47 | yo‘q | 1 |
| `lib/crypto/mezon/protocol.ts#HS_CERT_REQUEST` | 25 | yo‘q | 2 |
| `lib/crypto/mezon/protocol.ts#HS_CERT_VERIFY` | 26 | yo‘q | 3 |
| `lib/crypto/mezon/protocol.ts#HS_CERTIFICATE` | 24 | yo‘q | 3 |
| `lib/crypto/mezon/protocol.ts#HS_CLIENT_HELLO` | 22 | yo‘q | 2 |
| `lib/crypto/mezon/protocol.ts#HS_FINISHED` | 27 | yo‘q | 3 |
| `lib/crypto/mezon/protocol.ts#HS_KEY_UPDATE` | 28 | yo‘q | 2 |
| `lib/crypto/mezon/protocol.ts#HS_SERVER_HELLO` | 23 | yo‘q | 2 |
| `lib/crypto/mezon/protocol.ts#LABEL_PREFIX` | 50 | yo‘q | 1 |
| `lib/crypto/mezon/protocol.ts#MAX_CIPHERTEXT` | 49 | yo‘q | 1 |
| `lib/crypto/mezon/protocol.ts#MAX_PLAINTEXT` | 48 | ha | 2 |
| `lib/crypto/mezon/suite.ts#CURVE_IDS` | 17 | ha | 3 |
| `lib/crypto/mezon/suite.ts#MEZON_VERSION` | 11 | ha | 7 |
| `lib/crypto/mezon/suite.ts#SUITE_BP256_MST285_AES256GCM` | 14 | ha | 4 |
| `lib/crypto/uz/katManual.ts#ZERO` | 145 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#AES_KEY` | 86 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#B64_KEY` | 87 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#C31_K1` | 68 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#CURVE_FIELD` | 58 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#D286` | 69 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#E286` | 70 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#G270_2` | 81 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#G270_3` | 82 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#G285` | 83 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#G286` | 84 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#GCM_CT` | 78 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#GCM_PT` | 76 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#K286` | 71 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#KM_MAX_DATA` | 36 | ha | 1 |
| `lib/crypto/uz/katManualSpec.ts#KM_OPS` | 90 | ha | 4 |
| `lib/crypto/uz/katManualSpec.ts#R286` | 74 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#S286` | 75 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#SBOX_FIELDS` | 38 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#SYNC` | 88 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#XT` | 72 | yo‘q | 1 |
| `lib/crypto/uz/katManualSpec.ts#YT` | 73 | yo‘q | 1 |
| `lib/crypto/uz/mst270Aes.ts#AES_SBOX` | 42 | ha | 1 |
| `lib/crypto/uz/mst270Aes.ts#GCM_IV_LEN` | 374 | ha | 0 |
| `lib/crypto/uz/mst270Aes.ts#GCM_TAG_LEN` | 373 | ha | 2 |
| `lib/crypto/uz/mst270Aes.ts#INV_SBOX` | 24 | yo‘q | 2 |
| `lib/crypto/uz/mst270Aes.ts#MAX_PT` | 377 | yo‘q | 1 |
| `lib/crypto/uz/mst270Aes.ts#R8` | 231 | yo‘q | 1 |
| `lib/crypto/uz/mst270Aes.ts#SBOX` | 23 | yo‘q | 4 |
| `lib/crypto/uz/mst270Aes.ts#TE0` | 45 | yo‘q | 2 |
| `lib/crypto/uz/mst270Aes.ts#TE1` | 46 | yo‘q | 2 |
| `lib/crypto/uz/mst270Aes.ts#TE2` | 47 | yo‘q | 2 |
| `lib/crypto/uz/mst270Aes.ts#TE3` | 48 | yo‘q | 2 |
| `lib/crypto/uz/mst270Block64.ts#C1` | 24 | ha | 2 |
| `lib/crypto/uz/mst270Block64.ts#C2` | 26 | ha | 2 |
| `lib/crypto/uz/mst285Hash.ts#C3` | 16 | yo‘q | 1 |
| `lib/crypto/uz/mst285Hash.ts#C3_HEX` | 15 | yo‘q | 1 |
| `lib/crypto/uz/mst285Hash.ts#CONSTS` | 23 | yo‘q | 1 |
| `lib/crypto/uz/mst285Hash.ts#PHI` | 34 | yo‘q | 1 |
| `lib/crypto/uz/mst285Hash.ts#W` | 12 | yo‘q | 10 |
| `lib/crypto/uz/mst285Hash.ts#ZERO` | 21 | yo‘q | 1 |
| `lib/crypto/uz/mst285Mac.ts#B` | 11 | yo‘q | 1 |
| `lib/crypto/uz/mst285Mac.ts#HASH_LEN` | 12 | ha | 12 |
| `lib/crypto/uz/mst286Sign.ts#CURVE_286_TEST` | 208 | ha | 8 |
| `lib/crypto/uz/mst286Sign.ts#CURVE_BRAINPOOL_P256R1` | 223 | ha | 7 |
| `lib/crypto/uz/mst286Sign.ts#INF` | 106 | yo‘q | 5 |
| `lib/crypto/uz/mst286Sign.ts#N0` | 19 | yo‘q | 15 |
| `lib/crypto/uz/mst286Sign.ts#N1` | 20 | yo‘q | 11 |
| `lib/crypto/uz/mst286Sign.ts#N2` | 21 | yo‘q | 3 |
| `lib/crypto/uz/mst286Sign.ts#N3` | 22 | yo‘q | 1 |
| `lib/crypto/uz/mst286Sign.ts#N4` | 23 | yo‘q | 3 |
| `lib/crypto/uz/mst286Sign.ts#N8` | 24 | yo‘q | 1 |
| `lib/crypto/uz/params.ts#cached` | 15 | yo‘q | 2 |
| `lib/crypto/uz/testVectors.ts#MST285_C31` | 23 | ha | 6 |
| `lib/crypto/uz/testVectors.ts#MST285_C32` | 41 | ha | 3 |
| `lib/crypto/uz/testVectors.ts#ROWS` | 11 | yo‘q | 1 |
| `lib/crypto/uz/testVectors.ts#TEST_SBOX_285` | 15 | ha | 9 |

## 4. Potensial xavfli konstruksiyalar

- Kriptografik modulda: **topilmadi** (eval, new Function, child_process, tarmoq, Math.random yo‘q).

Butun loyihada (ko‘rib chiqish uchun):

- **modul: node:net** (2):
  - `lib/antivirus.ts:2` — `import net from 'node:net';`
  - `app/api/waf/block/route.ts:5` — `import { isIP } from 'node:net';`
- **modul: node:child_process** (2):
  - `scripts/crypto/doc-encryption-test.ts:6` — `import { execFileSync } from 'node:child_process';`
  - `scripts/ndv/analyze.ts:9` — `import { execFileSync } from 'node:child_process';`
- **dangerouslySetInnerHTML** (8):
  - `app/layout.tsx:50` — `dangerouslySetInnerHTML={{ __html: `document.documentElement.setAttribute('translate','no');document.documentElement.cla`
  - `namunalar/yollov-xati.tsx:199` — `dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(document.content), }}`
  - `namunalar/dalolatnoma.tsx:94` — `dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(document.content), }}`
  - `namunalar/malumotnoma.tsx:43` — `dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(document.content), }}`
  - `namunalar/buyruq.tsx:107` — `dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(document.content), }}`
  - `namunalar/bildirgi.tsx:202` — `dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(sanitizeDocumentHtml(document.content)), }}`
  - `namunalar/umumiy.tsx:37` — `dangerouslySetInnerHTML={{ __html: sanitizeDocumentHtml(document.content) }}`
  - `components/ui/chart.tsx:83` — `dangerouslySetInnerHTML={{ __html: Object.entries(THEMES) .map( ([theme, prefix]) => ` ${prefix} [data-chart=${id}] { ${`

### 4.1 Koddagi tashqi manzillar (lokal tarmoq va hujjat havolalaridan tashqari)

- yo‘q

### 4.2 Mezon agenti (C#)

- **skript/qobiq** (2):
  - `agent/MezonAgent/Program.cs:42` — `Console.Error.WriteLine("O'rnatish: PowerShell ni Administrator sifatida oching va shu papkada bajaring:");`
  - `agent/MezonAgent/Program.cs:43` — `Console.Error.WriteLine("  powershell -ExecutionPolicy Bypass -File .\\install.ps1");`
- **tizim API (P/Invoke)** (1):
  - `agent/MezonAgent/UsbKey.cs:223` — `[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]`

### 4.3 Muhit o‘zgaruvchilari (konfiguratsiya kirishlari)

`ANTIVIRUS_REQUIRED`, `APP_ENCRYPTION_KEK_FILE`, `APP_ENCRYPTION_KEY_FILE`, `APP_ENCRYPTION_PREVIOUS_KEY_FILES`, `APP_ORIGIN`, `CLAMAV_HOST`, `CLAMAV_PORT`, `CSP_EDITOR_UNSAFE_EVAL`, `DATABASE_URL`, `EIMZO_CA_CERT_FILE`, `EIMZO_DEVICE_REQUIRED`, `EIMZO_ISSUING_CA_CERT_FILE`, `EIMZO_ISSUING_CA_KEY_FILE`, `EIMZO_LOGIN_DEVICE_REQUIRED`, `EIMZO_REQUIRED`, `FILE_STAGING_DIR`, `INTERNAL_BASE_URL`, `JWT_EXPIRES_IN`, `JWT_REFRESH_DAY`, `JWT_SECRET`, `JWT_SECRET_REFRESH`, `MEZON_ENV_FILE`, `MEZON_SBOX`, `MEZON_SBOX_FILE`, `NEXT_RUNTIME`, `NODE_ENV`, `PORT`, `SUPERADMIN_BOOTSTRAP_KEY`, `SUPERADMIN_JWT_EXPIRES_IN`, `SUPERADMIN_SETUP_IPS`, `TEST_DIR`, `TLS_DIR`, `TRUSTED_PROXY_HOPS`, `UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_REDIS_REST_URL`

## 5. Kriptografik modul fayllarining nazorat yig‘indilari (SHA-256)

| Fayl | Satr | SHA-256 |
|---|---|---|
| `lib/crypto/mezon/cert.ts` | 131 | `d93f82a80aedc657989c4f107fdfcfbd16ab15991ce8c94e93157e0476ec4430` |
| `lib/crypto/mezon/codec.ts` | 118 | `585e5201d4cbc359da094befde13dac43b81ea328eb1758200412fa05eafa398` |
| `lib/crypto/mezon/protocol.ts` | 616 | `2df6a0723fc8492947ab47559af275d1b47ea8aa11ba7efb8999e7908c263b7c` |
| `lib/crypto/mezon/suite.ts` | 35 | `d34a53700ba08eeebd7b611670f6302036d3064a067e410446c5da0648876686` |
| `lib/crypto/uz/bytes.ts` | 141 | `c50e33868d1ae06b49da2fd06bf8a06e2946f32e6ea567046f0f71261fb37aee` |
| `lib/crypto/uz/katManual.ts` | 284 | `39b7ffebceabf6fd83254a5977a734875c94e115e263e70fd310d0c94f0c09d1` |
| `lib/crypto/uz/katManualSpec.ts` | 342 | `f6a5afd139396017f34fe0f913c02bb31607ebbe9719deb23c4bdf0fd77e7e31` |
| `lib/crypto/uz/katReport.ts` | 337 | `f3ee17a4af7f57f7edcf1be7427b82988ebf34a878e1f356974a8aaa93115d37` |
| `lib/crypto/uz/mst270Aes.ts` | 440 | `8ab16369670314bd369ea8ca09895fa8ed8a9a0b0df2c941edc200678dd16002` |
| `lib/crypto/uz/mst270Block64.ts` | 278 | `65810eecd7c5241269ad4f6206152c08493ee00fd4204b8b09734de34e8e2bc2` |
| `lib/crypto/uz/mst285Hash.ts` | 195 | `4a980b46e54a86dd823dbbde4e1b5ebbce18cb8c3981dfe571194ae5ab30559d` |
| `lib/crypto/uz/mst285Mac.ts` | 97 | `a63c674ffbabec823abd07b47872b6f974f748054d046c99cad9c210a1747629` |
| `lib/crypto/uz/mst286Sign.ts` | 381 | `998a083827bc749abc002741aa57d29d48b3c925fedd6cc11ea41de1c243d900` |
| `lib/crypto/uz/params.ts` | 58 | `1336f6a24423ad2d203efa744cf697b70899ab54e00feaa857d8472a6a140a84` |
| `lib/crypto/uz/sbox.ts` | 134 | `1f31568362c918fa693a12b39a4d7cbb2e41c6ce64dba6fdc12c667af92026d0` |
| `lib/crypto/uz/selfTest.ts` | 53 | `24a15dfdfd1b088a09d987b4a2f071e08f2ccd3f1d7a7f08ee9158ba55fade40` |
| `lib/crypto/uz/testVectors.ts` | 45 | `4efa16f3fe4af0e91c5d7f5597ccc6b15e3fe9921b975f19ab92ed4eba327696` |
