import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Pin, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

export function AnnouncementsPage() {
  const isAdmin = useAuthStore((s) => s.hasRole('admin'));
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetAudience, setTargetAudience] = useState<'all' | 'guardians' | 'teachers'>('all');
  const [isPinned, setIsPinned] = useState(false);

  const { data: list = [] } = useQuery({
    queryKey: ['announcements'],
    queryFn: async () => (await api.get('/announcements')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: () => api.post('/announcements', { title, content, targetAudience, isPinned, publishNow: true }),
    onSuccess: () => {
      setTitle('');
      setContent('');
      void queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/announcements/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['announcements'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Pengumuman Sekolah</h1>
        <p className="text-sm text-slate-500 mt-0.5">Informasi resmi sekolah untuk guru dan wali murid.</p>
      </div>

      {isAdmin && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-4"
        >
          <h2 className="font-display font-bold text-slate-900 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-600" />
            Buat Pengumuman Baru
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              required
              placeholder="Judul pengumuman"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <select
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value as 'all' | 'guardians' | 'teachers')}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="all">Semua Pengguna</option>
              <option value="guardians">Wali Murid</option>
              <option value="teachers">Guru</option>
            </select>
          </div>
          <textarea
            required
            rows={3}
            placeholder="Isi pengumuman..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              Sematkan di atas (Penting)
            </label>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              Publikasikan
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {list.map((a: { id: number; title: string; content: string; target_audience: string; is_pinned: boolean; author_name: string; published_at: string }) => (
          <div key={a.id} className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-xs space-y-2">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2">
                {a.is_pinned && <Pin className="h-4 w-4 text-indigo-600 shrink-0" />}
                <h3 className="font-display font-bold text-lg text-slate-900">{a.title}</h3>
              </div>
              {isAdmin && (
                <button
                  onClick={() => deleteMutation.mutate(a.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{a.content}</p>
            <p className="text-xs text-slate-400 pt-2">
              Oleh {a.author_name} • Target: {a.target_audience} • {new Date(a.published_at).toLocaleDateString('id-ID')}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
