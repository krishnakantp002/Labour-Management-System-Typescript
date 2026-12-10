import { useState, type FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/axios';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Calendar,
  Wallet,
  Plus,
  Search,
  IndianRupee,
  Trash2,
  Edit2,
  Users,
  User,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';

type EntryKind = 'WORKER' | 'OTHER';

interface WorkerOption {
  id: string;
  name: string;
  worker_id: string;
  status: string;
}

interface ExtraPayment {
  id: string;
  worker_id: string | null;
  worker_name: string | null;
  worker_code: string | null;
  person_name: string | null;
  amount: string;
  description: string | null;
  payment_date: string;
  recorded_by_name?: string | null;
  created_at: string;
}

const getLocalDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatMoney = (value: number) =>
  value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatEntryDate = (value: string) =>
  new Date(`${value.split('T')[0]}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const entryPersonName = (entry: ExtraPayment) =>
  entry.worker_name || entry.person_name || 'Unknown';

export default function Extras() {
  const queryClient = useQueryClient();

  const [date, setDate] = useState(getLocalDateString());
  const [viewAll, setViewAll] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [kind, setKind] = useState<EntryKind>('WORKER');
  const [form, setForm] = useState({
    workerId: '',
    personName: '',
    amount: '',
    description: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [editEntry, setEditEntry] = useState<ExtraPayment | null>(null);
  const [editForm, setEditForm] = useState({ amount: '', description: '', paymentDate: '' });
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data: workers = [] } = useQuery({
    queryKey: ['workers', 'extras'],
    queryFn: async () => {
      const res = await api.get('/workers', {
        params: { limit: 1000, sortBy: 'name', sortOrder: 'asc' },
      });
      return (res.data.data as WorkerOption[]).filter(w => w.status === 'ACTIVE');
    },
  });

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['extras', viewAll ? 'all' : date],
    queryFn: async () => {
      const params: Record<string, string | number> = { limit: 1000 };
      if (!viewAll) params.date = date;
      const res = await api.get('/extras', { params });
      return res.data.data as ExtraPayment[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        amount: Number(form.amount),
        description: form.description.trim() || undefined,
        paymentDate: date,
      };
      if (kind === 'WORKER') payload.workerId = form.workerId;
      else payload.personName = form.personName.trim();
      await api.post('/extras', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['extras'] });
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      queryClient.invalidateQueries({ queryKey: ['payments-pending'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setFormError(null);
      setSuccessMessage('Extra payment recorded successfully!');
      setForm(prev => ({ ...prev, amount: '', description: '' }));
      setTimeout(() => setSuccessMessage(null), 3500);
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || 'Failed to record extra payment.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editEntry) return;
      await api.put(`/extras/${editEntry.id}`, {
        amount: Number(editForm.amount),
        description: editForm.description.trim() || null,
        paymentDate: editForm.paymentDate,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['extras'] });
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      queryClient.invalidateQueries({ queryKey: ['payments-pending'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditEntry(null);
      setEditError(null);
      setSuccessMessage('Extra payment updated.');
      setTimeout(() => setSuccessMessage(null), 3500);
    },
    onError: (err: any) => {
      setEditError(err?.response?.data?.message || 'Failed to update extra payment.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/extras/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['extras'] });
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      queryClient.invalidateQueries({ queryKey: ['payments-pending'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setDeletingId(null);
      setDeleteError(null);
      setSuccessMessage('Extra payment deleted.');
      setTimeout(() => setSuccessMessage(null), 3500);
    },
    onError: (err: any) => {
      setDeleteError(err?.response?.data?.message || 'Failed to delete extra payment.');
      setDeletingId(null);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    if (kind === 'WORKER' && !form.workerId) {
      setFormError('Please select a registered worker.');
      return;
    }
    if (kind === 'OTHER' && form.personName.trim().length < 2) {
      setFormError('Please enter the other person\'s name.');
      return;
    }
    if (!form.amount || Number(form.amount) <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }

    createMutation.mutate();
  };

  const openEdit = (entry: ExtraPayment) => {
    setEditEntry(entry);
    setEditForm({
      amount: String(Number(entry.amount)),
      description: entry.description || '',
      paymentDate: entry.payment_date.split('T')[0],
    });
    setEditError(null);
  };

  const query = searchTerm.trim().toLowerCase();
  const filteredEntries = entries.filter(entry => {
    if (!query) return true;
    return (
      entryPersonName(entry).toLowerCase().includes(query) ||
      (entry.worker_code || '').toLowerCase().includes(query) ||
      (entry.description || '').toLowerCase().includes(query)
    );
  });

  const totalAmount = entries.reduce((sum, entry) => sum + Number(entry.amount), 0);
  const visibleTotal = filteredEntries.reduce((sum, entry) => sum + Number(entry.amount), 0);

  return (
    <div className="p-8 max-w-6xl mx-auto animate-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Extra Payments</h1>
          <p className="text-slate-500 mt-1">
            Record extra payouts to workers, or pay an outside person for one-off work.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-4 bg-white p-2 rounded-xl shadow-sm border border-slate-200">
            <Calendar className="w-5 h-5 text-indigo-500 ml-2" />
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setViewAll(false);
              }}
              className="outline-none text-slate-700 font-medium bg-transparent mr-2 cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Entry form */}
        <div className="lg:col-span-1">
          <form
            onSubmit={handleSubmit}
            className="glass p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-5"
          >
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-1">
              <Plus className="w-5 h-5 text-indigo-500" />
              Add Extra Payment
            </h2>

            {formError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {successMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Who is the payment for */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Pay To <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setKind('WORKER');
                    setFormError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                    kind === 'WORKER'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                  )}
                >
                  <Users className="w-3.5 h-3.5" />
                  Registered Worker
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKind('OTHER');
                    setFormError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                    kind === 'OTHER'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                  )}
                >
                  <User className="w-3.5 h-3.5" />
                  Other Person
                </button>
              </div>
            </div>

            {kind === 'WORKER' ? (
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Worker <span className="text-rose-500">*</span>
                </label>
                <select
                  value={form.workerId}
                  onChange={(e) => {
                    setForm({ ...form, workerId: e.target.value });
                    setFormError(null);
                  }}
                  className="w-full p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-slate-800 text-sm font-medium"
                >
                  <option value="" disabled>Choose worker...</option>
                  {workers.map(worker => (
                    <option key={worker.id} value={worker.id}>
                      {worker.name} ({worker.worker_id})
                    </option>
                  ))}
                </select>
                {workers.length === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    No active workers. Add workers first.
                  </p>
                )}
              </div>
            ) : (
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Person Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.personName}
                  onChange={(e) => {
                    setForm({ ...form, personName: e.target.value });
                    setFormError(null);
                  }}
                  placeholder="e.g. Ramesh (one-day helper)"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-sm text-slate-800"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount}
                  onChange={(e) => {
                    setForm({ ...form, amount: e.target.value });
                    setFormError(null);
                  }}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-lg font-bold text-slate-800"
                  placeholder="0.00"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Work / Note
              </label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. Extra loading, bonus, one-day help"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-sm text-slate-800"
                maxLength={500}
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white mt-1 py-6 text-base shadow-lg shadow-indigo-200 cursor-pointer"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? 'Saving...' : 'Add Payment'}
            </Button>
          </form>
        </div>

        {/* Entries list */}
        <div className="lg:col-span-2">
          <div className="glass p-6 rounded-2xl border border-slate-100 shadow-sm min-h-[500px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-indigo-500" />
                {viewAll ? 'All Extra Payments' : `Extra Payments — ${formatEntryDate(date)}`}
              </h2>
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setViewAll(false)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                    !viewAll ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  )}
                >
                  Selected date
                </button>
                <button
                  type="button"
                  onClick={() => setViewAll(true)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                    viewAll ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  )}
                >
                  All history
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search person or note..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none text-slate-800"
                />
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>
                  <span className="font-bold text-slate-700">{filteredEntries.length}</span>{' '}
                  {filteredEntries.length === 1 ? 'entry' : 'entries'}
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Total: <span className="font-bold text-emerald-600">₹{formatMoney(visibleTotal)}</span>
                </span>
              </div>
            </div>

            {deleteError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            {isLoading ? (
              <div className="py-12 text-center text-slate-500">Loading extra payments...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="pb-3 pt-2 px-4 font-semibold text-slate-600 text-sm">Person</th>
                      <th className="pb-3 pt-2 px-4 font-semibold text-slate-600 text-sm">Work / Note</th>
                      {viewAll && (
                        <th className="pb-3 pt-2 px-4 font-semibold text-slate-600 text-sm">Date</th>
                      )}
                      <th className="pb-3 pt-2 px-4 font-semibold text-slate-600 text-sm text-right">Amount (₹)</th>
                      <th className="pb-3 pt-2 px-4 font-semibold text-slate-600 text-sm text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 px-4">
                          <p className="font-semibold text-slate-800">{entryPersonName(entry)}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {entry.worker_id ? (
                              <span className="text-xs text-slate-400 font-mono">
                                {entry.worker_code}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-700">
                                Outside person
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-slate-600 text-sm max-w-[220px]">
                          {entry.description || <span className="text-slate-300">—</span>}
                        </td>
                        {viewAll && (
                          <td className="py-4 px-4 text-slate-500 text-sm whitespace-nowrap">
                            {formatEntryDate(entry.payment_date)}
                          </td>
                        )}
                        <td className="py-4 px-4 text-right font-bold text-emerald-600">
                          ₹{Number(entry.amount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-4 px-4 text-right">
                          {deletingId === entry.id ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => deleteMutation.mutate(entry.id)}
                                disabled={deleteMutation.isPending}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-md cursor-pointer"
                              >
                                {deleteMutation.isPending ? '...' : 'Yes'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingId(null)}
                                className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs rounded-md cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Edit payment"
                                onClick={() => openEdit(entry)}
                                className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                title="Delete payment"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeletingId(entry.id);
                                }}
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredEntries.length === 0 && (
                      <tr>
                        <td colSpan={viewAll ? 5 : 4} className="py-16 text-center text-slate-400">
                          <Wallet className="w-12 h-12 mx-auto mb-3 opacity-20" />
                          <p>
                            {searchTerm
                              ? `No extra payments matching "${searchTerm}"`
                              : viewAll
                                ? 'No extra payments recorded yet.'
                                : 'No extra payments for this date.'}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {filteredEntries.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50/60">
                        <td className="py-3 px-4 font-semibold text-slate-600 text-sm" colSpan={viewAll ? 3 : 2}>
                          Total for {viewAll ? 'all history' : 'this date'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-emerald-700 text-sm">
                          ₹{formatMoney(visibleTotal)}
                        </td>
                        <td className="py-3 px-4" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}

            {!isLoading && !searchTerm && !viewAll && totalAmount === 0 && (
              <p className="text-center text-[11px] text-slate-400 mt-4">
                Tip: switch to “All history” to see payments from other dates.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Edit modal */}
      {editEntry && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Edit Extra Payment</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {entryPersonName(editEntry)}
                  {editEntry.worker_code ? ` (${editEntry.worker_code})` : ' — outside person'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditEntry(null);
                  setEditError(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2 mb-4">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={editForm.amount}
                  onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-lg font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Work / Note</label>
                <input
                  type="text"
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-sm text-slate-800"
                  maxLength={500}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={editForm.paymentDate}
                  onChange={(e) => setEditForm({ ...editForm, paymentDate: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white text-sm text-slate-700"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditEntry(null);
                    setEditError(null);
                  }}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  onClick={() => updateMutation.mutate()}
                  disabled={
                    updateMutation.isPending ||
                    !editForm.amount ||
                    Number(editForm.amount) <= 0 ||
                    !editForm.paymentDate
                  }
                >
                  {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
