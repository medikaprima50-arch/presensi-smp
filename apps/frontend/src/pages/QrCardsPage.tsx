import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IdCard, Printer, RefreshCw, ShieldOff } from 'lucide-react';
import { api } from '../services/api';

interface PrintableCard {
  studentId: number;
  nis: string;
  nisn: string | null;
  fullName: string;
  gender: string;
  className: string;
  schoolName: string;
  qrToken: string;
  qrDataUrl: string;
}

export function QrCardsPage() {
  const queryClient = useQueryClient();
  const [selectedClassId, setSelectedClassId] = useState('');
  const [cards, setCards] = useState<PrintableCard[]>([]);

  const { data: classes = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => (await api.get('/classes')).data.data,
  });

  const { data: students = [] } = useQuery({
    queryKey: ['students', selectedClassId],
    queryFn: async () =>
      (await api.get('/students', { params: selectedClassId ? { classId: selectedClassId } : {} })).data.data,
  });

  const bulkPrintMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/students/qr/bulk-print', {
          classId: selectedClassId ? Number(selectedClassId) : undefined,
        })
      ).data.data,
    onSuccess: (data: PrintableCard[]) => {
      setCards(data);
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (studentId: number) => api.post(`/students/${studentId}/qr/revoke`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['students'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Kartu Pelajar & Siklus Token QR</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Terbitkan token QR acak kriptografis (tanpa data pribadi) dan cetak kartu pelajar massal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c: { id: number; name: string }) => (
              <option key={c.id} value={c.id}>
                Kelas {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={() => bulkPrintMutation.mutate()}
            disabled={bulkPrintMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${bulkPrintMutation.isPending ? 'animate-spin' : ''}`} />
            Terbitkan & Siapkan Kartu
          </button>

          {cards.length > 0 && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak PDF / Printer
            </button>
          )}
        </div>
      </div>

      {/* Printable Cards Grid */}
      {cards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cards.map((card) => (
            <div
              key={card.studentId}
              className="rounded-2xl bg-white border border-slate-300 overflow-hidden shadow-sm break-inside-avoid"
            >
              <div className="bg-gradient-to-r from-indigo-700 to-violet-700 px-5 py-3 text-white flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-widest opacity-80">Kartu Pelajar</p>
                  <p className="font-display font-bold text-sm">{card.schoolName}</p>
                </div>
                <IdCard className="h-6 w-6 opacity-80" />
              </div>
              <div className="p-5 flex items-center gap-4">
                <img src={card.qrDataUrl} alt={`QR ${card.fullName}`} className="h-28 w-28 rounded-xl border border-slate-200 p-1" />
                <div className="min-w-0 space-y-1">
                  <p className="font-display font-bold text-slate-900 text-base leading-tight">{card.fullName}</p>
                  <p className="text-xs text-slate-600 font-mono">NIS: {card.nis}</p>
                  <p className="text-xs font-semibold text-indigo-700">Kelas {card.className}</p>
                  <p className="text-[10px] text-slate-400 break-all font-mono pt-1">Token: {card.qrToken}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Student QR Status Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden no-print">
        <div className="px-6 py-4 border-b border-slate-100 font-display font-bold text-slate-900">
          Status Token QR Siswa ({students.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">NIS</th>
                <th className="px-5 py-3">Nama Siswa</th>
                <th className="px-5 py-3">Kelas</th>
                <th className="px-5 py-3">Status QR</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((s: { id: number; nis: string; full_name: string; current_class_name: string | null; active_qr_id: number | null }) => (
                <tr key={s.id}>
                  <td className="px-5 py-3 font-mono text-xs">{s.nis}</td>
                  <td className="px-5 py-3 font-semibold text-slate-900">{s.full_name}</td>
                  <td className="px-5 py-3 text-slate-600">{s.current_class_name || '—'}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        s.active_qr_id ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {s.active_qr_id ? 'Aktif' : 'Dicabut / Belum Ada'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {s.active_qr_id && (
                      <button
                        onClick={() => revokeMutation.mutate(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Cabut QR
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
