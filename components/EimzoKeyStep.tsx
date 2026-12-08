'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import KeyPasswordInput from '@/components/KeyPasswordInput';
import { Label } from '@/components/ui/label';
import { FileKey2, KeyRound, Loader2, RefreshCw, ShieldCheck, Usb } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AgentUnavailableError,
  getDeviceAttestation,
  KeyNotOnUsbError,
  listUsbKeys,
  type DeviceAttestation,
  type UsbKey,
} from '@/lib/eimzo/agentClient';
import {
  EimzoClientError,
  isEimzoSupported,
  readCertificateFile,
  signWithKey,
  unlockKeyFile,
} from '@/lib/eimzo/client';

/**
 * E-IMZO bosqichi. Kompyuterda «Mezon agenti» bo'lsa kalit (`login.mzk`) va sertifikat
 * fleshkadan avtomatik olinadi — faqat kalit paroli so'raladi. Agent bo'lmasa fleshkadagi
 * `.crt` (ochiq sertifikat) va `.mzk` (parol bilan shifrlangan yopiq kalit) qo'lda tanlanadi. Kalit faqat shu sahifaning xotirasida
 * WebCrypto orqali ochiladi va chiqarib olib bo'lmaydigan CryptoKey sifatida ishlatiladi.
 * Brauzerda (localStorage, IndexedDB, cookie) hech narsa saqlanmaydi.
 */

export type EimzoChallenge = { challengeId: string; nonce: string; expiresAt: string };

/** Kalit faylining SHA-256 (agent fleshkadagi faylni xuddi shunday — xom baytlardan — hisoblaydi) */
async function fileSha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Fleshkadagi kalitlar ichidan shu loginnikini topish (paketda fayl nomi `login.mzk`) */
const keyForLogin = (keys: UsbKey[], login?: string) => {
  const l = login?.trim().toLowerCase();
  return (
    (l && keys.find((k) => k.fileName.replace(/\.mzk$/i, '').toLowerCase() === l)) ||
    (keys.length === 1 ? keys[0] : null)
  );
};

export default function EimzoKeyStep({
  challenge,
  onSuccess,
  onCancel,
  login,
}: {
  challenge: EimzoChallenge;
  onSuccess: (data: Record<string, unknown>) => void;
  onCancel: () => void;
  /** Kiritilgan login — fleshkada bir nechta kalit bo'lsa shu loginniki tanlanadi */
  login?: string;
}) {
  // Fleshkadagi kalitlar: undefined — qidirilmoqda, null — agent yo'q
  const [usbKeys, setUsbKeys] = useState<UsbKey[] | null | undefined>(undefined);
  const [selectedSha, setSelectedSha] = useState('');
  const [manual, setManual] = useState(false);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [keyFile, setKeyFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.round((new Date(challenge.expiresAt).getTime() - Date.now()) / 1000))
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const t = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.round((new Date(challenge.expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [challenge.expiresAt]);

  const applyKeys = (keys: UsbKey[] | null) => {
    setUsbKeys(keys);
    setSelectedSha(keys ? (keyForLogin(keys, login)?.keySha256 ?? '') : '');
  };
  useEffect(() => {
    let active = true;
    void listUsbKeys().then((keys) => active && applyKeys(keys));
    return () => {
      active = false;
    };
    // Bosqich ochilganda bir marta qidiriladi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const rescan = () => {
    setUsbKeys(undefined);
    void listUsbKeys().then(applyKeys);
  };

  const expired = secondsLeft === 0;
  const secure = isEimzoSupported();
  const selected = usbKeys?.find((k) => k.keySha256 === selectedSha) ?? null;
  // Fleshkadan: agent bor, kalit topilgan va user qo'lda tanlashni so'ramagan
  const fromUsb = !manual && !!selected;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const missing =
      !password || (fromUsb ? !selected!.certPem && !certFile : !certFile || !keyFile);
    if (missing) {
      setError(fromUsb ? 'Kalit parolini kiriting.' : 'Sertifikat, kalit fayli va kalit parolini kiriting.');
      return;
    }
    setBusy(true);
    try {
      const certPem =
        fromUsb && selected!.certPem ? selected!.certPem : await readCertificateFile(certFile as File);
      const origin = window.location.origin;
      const key = await unlockKeyFile(fromUsb ? selected!.keyFile : (keyFile as File), password);
      const signature = await signWithKey(key, `mezon-login|${challenge.challengeId}|${challenge.nonce}|${origin}`);
      // Kompyuter va kalit fleshkasi tasdig'i (Mezon agenti) — server ro'yxatdagi kompyuter bilan solishtiradi
      let device: DeviceAttestation | undefined;
      if (fromUsb) device = await getDeviceAttestation(challenge.nonce, selected!.keySha256);
      else {
        // Kalit qo'lda tanlangan (masalan, fleshka keyin ulangan): fayl fleshkada bo'lsa agent baribir
        // tasdiqlaydi. Agent yo'q bo'lsa tasdiqsiz yuboriladi — kerak bo'lsa server rad etadi.
        try {
          device = await getDeviceAttestation(challenge.nonce, await fileSha256(keyFile as File));
        } catch (err) {
          if (err instanceof KeyNotOnUsbError) {
            throw new AgentUnavailableError(
              'Tanlangan kalit fayli ulangan fleshkada emas. E-IMZO kaliti fleshkadan tanlanishi kerak.'
            );
          }
          if (!(err instanceof AgentUnavailableError)) throw err;
        }
      }
      setPassword('');
      const res = await fetch('/api/auth/eimzo/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ challengeId: challenge.challengeId, origin, certPem, signature, ...(device ? { device } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'E-IMZO tekshiruvidan o‘tmadi.');
        if (['CHALLENGE_EXPIRED', 'NO_CHALLENGE'].includes(data.code)) onCancel();
        return;
      }
      formRef.current?.reset();
      onSuccess(data);
    } catch (err) {
      setError(
        err instanceof EimzoClientError || err instanceof AgentUnavailableError ?
          err.message
        : 'Kalitni ochib bo‘lmadi. Fayllarni tekshiring.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-5" autoComplete="off">
      <div className="flex items-start gap-3 rounded-xl bg-primary-soft p-3 text-sm text-primary">
        <ShieldCheck className="mt-0.5 size-5 shrink-0" />
        <p>
          Parol to‘g‘ri. Endi fleshkadagi E-IMZO kalitingiz bilan tasdiqlang. Kalit faqat shu sahifada ochiladi
          va hech qayerda saqlanmaydi.
        </p>
      </div>

      {!secure && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          E-IMZO faqat himoyalangan ulanishda (HTTPS) ishlaydi. Administratorga murojaat qiling.
        </p>
      )}

      {usbKeys === undefined ?
        <p className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200">
          <Loader2 className="size-4 animate-spin" /> Fleshkadagi E-IMZO kaliti qidirilmoqda...
        </p>
      : fromUsb ?
        <div className="space-y-2">
          {usbKeys && usbKeys.length > 1 ?
            <fieldset className="space-y-1.5">
              <legend className="mb-1 flex items-center gap-2 text-sm font-medium">
                <Usb className="size-4" /> Fleshkadagi kalit
              </legend>
              {usbKeys.map((k) => (
                <label
                  key={k.keySha256}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-slate-200 has-[:checked]:bg-sky-50 has-[:checked]:ring-sky-300">
                  <input
                    type="radio"
                    name="login-key"
                    checked={selectedSha === k.keySha256}
                    onChange={() => setSelectedSha(k.keySha256)}
                  />
                  <span className="font-medium text-slate-800">{k.fileName}</span>
                  <span className="text-xs text-slate-500">{k.drive}</span>
                </label>
              ))}
            </fieldset>
          : <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-200">
              <Usb className="size-4 shrink-0" />
              Fleshkadagi kalit: <b className="font-medium">{selected!.fileName}</b>
            </p>
          }
          {!selected!.certPem && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="eimzo-cert" className="flex items-center gap-2">
                  <FileKey2 className="size-4" /> Sertifikat (.crt)
                </Label>
                <Input
                  id="eimzo-cert"
                  type="file"
                  accept=".crt,.cer,.pem"
                  onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                  className="h-11 cursor-pointer"
                />
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => setManual(true)}
            className="text-xs font-medium text-slate-500 underline-offset-2 hover:underline">
            Faylni qo‘lda tanlash
          </button>
        </div>
      : <>
          {usbKeys === null && !manual && (
            <div className="space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              <p className="flex items-center gap-2 font-medium">
                <Usb className="size-4" />
                «Mezon agenti» bilan bog‘lanib bo‘lmadi
              </p>
              <p className="text-xs">
                Agent o‘rnatilganini va sayt <b>{typeof window !== 'undefined' ? window.location.origin : ''}</b> manzili
                bilan ochilganini tekshiring. Brauzer lokal tarmoqqa ruxsat so‘rasa — «Ruxsat berish».
              </p>
              <button
                type="button"
                onClick={rescan}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                <RefreshCw className="size-3" /> Qayta qidirish
              </button>
            </div>
          )}
          {usbKeys && !manual && (
            <div className="space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              <p className="flex items-center gap-2 font-medium">
                <Usb className="size-4" />
                {usbKeys.length === 0 ?
                  'Fleshkada E-IMZO kaliti topilmadi'
                : `Fleshkada «${login ?? ''}.mzk» kaliti topilmadi`}
              </p>
              <p className="text-xs">Kalit yozilgan fleshkani ulang yoki fayllarni qo‘lda tanlang.</p>
              <button
                type="button"
                onClick={rescan}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                <RefreshCw className="size-3" /> Qayta qidirish
              </button>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="eimzo-cert" className="flex items-center gap-2">
              <FileKey2 className="size-4" /> Sertifikat (.crt)
            </Label>
            <Input
              id="eimzo-cert"
              type="file"
              accept=".crt,.cer,.pem"
              onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
              className="h-11 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eimzo-key" className="flex items-center gap-2">
              <KeyRound className="size-4" /> Kalit fayli (.mzk)
            </Label>
            <Input
              id="eimzo-key"
              type="file"
              accept=".mzk"
              onChange={(e) => setKeyFile(e.target.files?.[0] ?? null)}
              className="h-11 cursor-pointer"
            />
          </div>
          {usbKeys && usbKeys.length > 0 && manual && (
            <button
              type="button"
              onClick={() => setManual(false)}
              className="text-xs font-medium text-primary hover:underline">
              Fleshkadagi kalitdan foydalanish
            </button>
          )}
        </>
      }

      <div className="space-y-1.5">
        <Label htmlFor="eimzo-pass">Kalit paroli</Label>
        <KeyPasswordInput
          id="eimzo-pass"
          value={password}
          onChange={setPassword}
          placeholder="E-IMZO kalitining paroli"
          className="h-11"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}

      <Button
        type="submit"
        disabled={busy || expired || !secure}
        className="h-12 w-full gap-2 text-lg font-semibold">
        {busy && <Loader2 className="size-5 animate-spin" />}
        {expired ? 'Vaqt tugadi' : 'E-IMZO bilan kirish'}
      </Button>

      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onCancel} className="font-medium text-primary hover:underline">
          ← Orqaga
        </button>
        <span className={expired ? 'text-red-600' : 'text-slate-500'} aria-live="polite">
          {expired ?
            'Muddat tugadi — qayta kiring'
          : `Qolgan vaqt: ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}
        </span>
      </div>
    </form>
  );
}
