'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Check, Download, Eye, Loader2, Printer, RefreshCw, X } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { SectionShell, kotibiyatTdClass, kotibiyatThClass } from './section-shell';
import EimzoSignHost from '@/components/EimzoSignHost';
import { requestEimzoSignature } from '@/lib/eimzo/signRequest';

type PrintRequestView = {
  id: string;
  documentId: string;
  documentTitle: string;
  registrationIndex: number | null;
  reason: string;
  status: string;
  decisionNote: string | null;
  requesterName: string;
  createdAt: string;
  decidedAt: string | null;
  downloadCount: number;
};

const STATUS: Record<string, { text: string; cls: string }> = {
  pending: { text: 'Kutilmoqda', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { text: 'Tasdiqlangan', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { text: 'Rad etilgan', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('uz-UZ', { dateStyle: 'short', timeStyle: 'short' }) : '';

/** Kotibiyat: hujjat egalaridan kelgan chop etish so'rovlari (E-IMZO tasdig'i bilan PDF yuklash) */
export default function PrintRequests() {
  const [rows, setRows] = useState<PrintRequestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PrintRequestView | null>(null);
  const [note, setNote] = useState('');

  const fetchRows = useCallback(async () => {
    const { data } = await axios.get<{ requests: PrintRequestView[] }>('/api/print-requests');
    return Array.isArray(data.requests) ? data.requests : [];
  }, []);

  useEffect(() => {
    let active = true;
    fetchRows()
      .then((r) => active && setRows(r))
      .catch(() => active && toast.error('So‘rovlarni yuklab bo‘lmadi'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchRows]);

  const reload = async () => {
    setLoading(true);
    try {
      setRows(await fetchRows());
    } catch {
      toast.error('So‘rovlarni yuklab bo‘lmadi');
    } finally {
      setLoading(false);
    }
  };

  const replace = (updated: PrintRequestView) =>
    setRows((list) => list.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));

  /**
   * Yuklash: avval yuklovchi o'z E-IMZO kaliti paroli bilan tasdiqlaydi (server tekshiradi va qayd etadi),
   * keyin hujjat barcha rekvizitlari bilan PDF ko'rinishida yuklanadi.
   */
  const download = async (row: PrintRequestView) => {
    setBusyId(row.id);
    try {
      const pre = await fetch(`/api/print-requests/${row.id}/download`, { cache: 'no-store' });
      const challenge = await pre.json().catch(() => ({}));
      if (!pre.ok) {
        toast.error(challenge.message || 'Yuklab bo‘lmadi');
        return;
      }
      const eimzo = await requestEimzoSignature(challenge);
      if (!eimzo) return; // foydalanuvchi bekor qildi

      const res = await fetch(`/api/print-requests/${row.id}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eimzo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Tasdiqlanmadi');
        return;
      }
      replace({ ...row, downloadCount: row.downloadCount + 1 });
      toast.info('PDF tayyorlanmoqda...');
      const { exportDocumentPdf } = await import('@/lib/pdf/exportDocumentPdf');
      await exportDocumentPdf(data.documentId, data.fileName);
      toast.success('PDF yuklandi');
    } catch {
      toast.error('PDF faylini tayyorlab bo‘lmadi');
    } finally {
      setBusyId(null);
    }
  };

  const decide = async (row: PrintRequestView, action: 'approve' | 'reject', reasonNote = '') => {
    setBusyId(row.id);
    try {
      const { data } = await axios.patch(`/api/print-requests/${row.id}`, { action, note: reasonNote });
      replace(data.request);
      if (action === 'approve') {
        toast.success('Tasdiqlandi. Yuklash uchun E-IMZO paroli so‘raladi.');
        await download({ ...row, ...data.request });
      } else {
        toast.success('So‘rov rad etildi');
      }
      return true;
    } catch (err) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.message : null;
      toast.error(msg || 'Amalni bajarib bo‘lmadi');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SectionShell
      title="Chop etish so‘rovlari"
      description="Siz ro‘yxatga olgan hujjatlarni chop etish uchun kelgan so‘rovlar. Tasdiqlangach hujjat barcha rekvizitlari bilan PDF ko‘rinishida yuklanadi (E-IMZO paroli bilan)."
      icon={Printer}
      actions={
        <Button variant="outline" size="sm" onClick={reload} disabled={loading} className="gap-2">
          <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
          Yangilash
        </Button>
      }>
      {loading && rows.length === 0 ?
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Yuklanmoqda...
        </div>
      : rows.length === 0 ?
        <p className="py-12 text-center text-sm text-slate-500">Hozircha so‘rov yo‘q.</p>
      : <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr>
                <th className={kotibiyatThClass}>Hujjat</th>
                <th className={kotibiyatThClass}>So‘ragan</th>
                <th className={kotibiyatThClass}>Sabab</th>
                <th className={kotibiyatThClass}>Holat</th>
                <th className={cn(kotibiyatThClass, 'text-right')}>Amal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className={kotibiyatTdClass}>
                    <p className="font-medium text-slate-800">{r.documentTitle}</p>
                    <p className="text-xs text-slate-500">
                      № {r.registrationIndex ?? '—'} · {fmt(r.createdAt)}
                    </p>
                  </td>
                  <td className={kotibiyatTdClass}>{r.requesterName}</td>
                  <td className={cn(kotibiyatTdClass, 'max-w-[320px] whitespace-pre-wrap')}>
                    {r.reason}
                    {r.decisionNote && (
                      <p className="mt-1 text-xs text-slate-500">Izoh: {r.decisionNote}</p>
                    )}
                  </td>
                  <td className={kotibiyatTdClass}>
                    <span className={cn('rounded-full border px-2 py-0.5 text-xs font-medium', STATUS[r.status]?.cls)}>
                      {STATUS[r.status]?.text ?? r.status}
                    </span>
                    {r.downloadCount > 0 && (
                      <p className="mt-1 text-xs text-slate-500">Yuklandi: {r.downloadCount} marta</p>
                    )}
                  </td>
                  <td className={cn(kotibiyatTdClass, 'text-right')}>
                    <div className="flex justify-end gap-2">
                      <Button asChild size="sm" variant="outline" className="gap-1.5">
                        <Link href={`/document-open/${r.documentId}`} title="Hujjatni ochib ko‘rish">
                          <Eye className="size-4" /> Ko‘rish
                        </Link>
                      </Button>
                      {r.status === 'pending' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === r.id}
                            onClick={() => {
                              setNote('');
                              setRejecting(r);
                            }}
                            className="gap-1.5 text-red-600 hover:text-red-700">
                            <X className="size-4" /> Rad etish
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyId === r.id}
                            onClick={() => decide(r, 'approve')}
                            className="gap-1.5">
                            {busyId === r.id ?
                              <Loader2 className="size-4 animate-spin" />
                            : <Check className="size-4" />}
                            Tasdiqlash va yuklash
                          </Button>
                        </>
                      )}
                      {r.status === 'approved' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => download(r)}
                          className="gap-1.5">
                          {busyId === r.id ?
                            <Loader2 className="size-4 animate-spin" />
                          : <Download className="size-4" />}
                          Yuklash
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }

      <Dialog open={!!rejecting} onOpenChange={(v) => !v && !busyId && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>So‘rovni rad etish</DialogTitle>
            <DialogDescription>
              «{rejecting?.documentTitle}» — sababini yozing, u so‘ragan xodimga ko‘rinadi.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Rad etish sababi"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)} disabled={!!busyId}>
              Orqaga
            </Button>
            <Button
              variant="destructive"
              disabled={!!busyId || note.trim().length < 3}
              onClick={async () => {
                if (rejecting && (await decide(rejecting, 'reject', note.trim()))) setRejecting(null);
              }}>
              Rad etish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Yuklashni tasdiqlash oynasi (E-IMZO kaliti paroli) */}
      <EimzoSignHost />
    </SectionShell>
  );
}
