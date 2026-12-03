import { runCryptoSelfTest } from './lib/crypto/uz/selfTest';
import { sweepExpiredSessions } from './lib/sessionFiles';

// Kriptomodul yaxlitligi: nazorat misollari o'tmasa ilova ishga tushmaydi
{
  const r = runCryptoSelfTest();
  console.log(
    `Kriptomodul (O‘zMSt 270/285/286) o‘z-o‘zini tekshirish: OK, ${r.ms} ms; tizim S-bloki: ${r.systemSBox ? 'sozlangan' : 'YO‘Q — hujjatlar v2 formatda shifrlanadi'}`
  );
}

const globalTimers = globalThis as typeof globalThis & {
  __mexonSessionSweep?: boolean;
};

if (!globalTimers.__mexonSessionSweep) {
  globalTimers.__mexonSessionSweep = true;
  const timer = setInterval(() => {
    void sweepExpiredSessions().catch((error) => {
      console.error('Expired upload session sweep failed:', error);
    });
  }, 60_000);
  timer.unref?.();
}
