import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/axios';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Plus, Search, Edit2, Trash2, Factory, Truck, Users, AlertTriangle } from 'lucide-react';

type PartitionType = 'PRODUCTION' | 'LOADING';
type PartitionFilter = 'ALL' | PartitionType;

interface Worker {
  id: string;
  worker_id: string;
  name: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
  partition_type: PartitionType;
  partition_types?: PartitionType[];
  earnings?: { production: number; loading: number; total: number };
  food_deduction?: number;
  today_attendance?: string;
  balance?: number;
}

const ALL_PARTITIONS: PartitionType[] = ['PRODUCTION', 'LOADING'];

const rolesOf = (worker: Worker): PartitionType[] =>
  worker.partition_types?.length ? worker.partition_types : [worker.partition_type];

const formatMoney = (value: number) =>
  value.toLocaleString('en-IN', { maximumFractionDigits: 0 });

const PARTITION_TABS = [
  { key: 'ALL', label: 'All Workers', icon: Users },
  { key: 'PRODUCTION', label: 'Production', icon: Factory },
  { key: 'LOADING', label: 'Loading', icon: Truck },
] as const;

const partitionLabel = (partition: PartitionType) =>
  partition === 'LOADING' ? 'Loading' : 'Production';

export default function Workers() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [partitionFilter, setPartitionFilter] = useState<PartitionFilter>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [newWorker, setNewWorker] = useState<{ name: string; phone: string; partitionTypes: PartitionType[] }>({
    name: '',
    phone: '',
    partitionTypes: ['PRODUCTION']
  });
  const [editWorker, setEditWorker] = useState<Worker | null>(null);
  const [editInitialStatus, setEditInitialStatus] = useState<Worker['status'] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Worker | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['workers', 'directory'],
    queryFn: async () => {
      const res = await api.get('/workers', {
        params: { limit: 1000, sortBy: 'name', sortOrder: 'asc' }
      });
      return res.data.data as Worker[];
    }
  });

  const createMutation = useMutation({
    mutationFn: async (workerData: { name: string; phone: string; partitionTypes: PartitionType[] }) => {
      await api.post('/workers', workerData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      setIsAddModalOpen(false);
      setNewWorker({ name: '', phone: '', partitionTypes: ['PRODUCTION'] });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async (workerData: Worker) => {
      const { id, status, today_attendance: _today_attendance, balance: _balance, earnings: _earnings, ...data } = workerData;
      await api.put(`/workers/${id}`, { ...data, partitionTypes: rolesOf(workerData) });
      if (editInitialStatus && status !== editInitialStatus) {
        await api.patch(`/workers/${id}/status`, { status });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      setIsEditModalOpen(false);
      setEditWorker(null);
      setEditInitialStatus(null);
    }
  });

  const toggleNewRole = (role: PartitionType) => {
    setNewWorker((prev) => ({
      ...prev,
      partitionTypes: prev.partitionTypes.includes(role)
        ? prev.partitionTypes.filter((r) => r !== role)
        : ALL_PARTITIONS.filter((r) => [...prev.partitionTypes, role].includes(r)),
    }));
  };

  const toggleEditRole = (role: PartitionType) => {
    setEditWorker((prev) => {
      if (!prev) return prev;
      const current = rolesOf(prev);
      const next = current.includes(role)
        ? current.filter((r) => r !== role)
        : ALL_PARTITIONS.filter((r) => [...current, role].includes(r));
      return { ...prev, partition_types: next };
    });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/workers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      setDeleteTarget(null);
      setDeleteError(null);
      setNotice('Worker deleted successfully.');
      setTimeout(() => setNotice(null), 3500);
    },
    onError: (err: any) => {
      setDeleteError(err?.response?.data?.message || 'Failed to delete worker.');
    }
  });

  const allWorkers = data || [];
  const partitionCounts: Record<PartitionFilter, number> = {
    ALL: allWorkers.length,
    PRODUCTION: allWorkers.filter(w => rolesOf(w).includes('PRODUCTION')).length,
    LOADING: allWorkers.filter(w => rolesOf(w).includes('LOADING')).length,
  };

  const filteredWorkers = allWorkers.filter(w => {
    const matchesPartition = partitionFilter === 'ALL' || rolesOf(w).includes(partitionFilter);
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      w.name.toLowerCase().includes(term) ||
      w.worker_id.toLowerCase().includes(term);
    return matchesPartition && matchesSearch;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto animate-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Workers Directory</h1>
          <p className="text-slate-500 mt-1">Manage all your daily wage employees here.</p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-200 text-white">
          <Plus className="w-4 h-4 mr-2" />
          Add Worker
        </Button>
      </div>

      {notice && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium animate-in">
          {notice}
        </div>
      )}

      <div className="glass p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div className="relative mb-5">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input 
            type="text"
            placeholder="Search workers by name or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all outline-none"
          />
        </div>

        {/* Partition tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {PARTITION_TABS.map(({ key, label, icon: Icon }) => {
            const isActive = partitionFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setPartitionFilter(key)}
                className={cn(
                  "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all cursor-pointer",
                  isActive
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-200"
                    : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700"
                )}
              >
                <Icon className="w-4 h-4" />
                {label}
                <span
                  className={cn(
                    "text-[11px] px-1.5 py-0.5 rounded-md font-bold",
                    isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                  )}
                >
                  {partitionCounts[key]}
                </span>
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-slate-500">Loading workers...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Worker ID</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Name</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Partition</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Phone</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Status</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm">Today's Attendance</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm text-right">Wages (₹)</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm text-right">Food Deducted (₹)</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm text-right">Balance (₹)</th>
                  <th className="pb-3 pt-4 px-4 font-semibold text-slate-600 text-sm text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredWorkers.map((worker) => (
                  <tr key={worker.id} onClick={() => navigate(`/workers/${worker.id}`)} className="border-b border-slate-50 hover:bg-indigo-50/40 transition-colors group cursor-pointer">
                    <td className="py-4 px-4 font-medium text-slate-900">{worker.worker_id}</td>
                    <td className="py-4 px-4 text-slate-700">{worker.name}</td>
                    <td className="py-4 px-4">
                      <div className="flex flex-wrap gap-1">
                        {rolesOf(worker).map((role) => (
                          <span
                            key={role}
                            className={cn(
                              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium",
                              role === 'LOADING'
                                ? "bg-amber-100 text-amber-800"
                                : "bg-sky-100 text-sky-800"
                            )}
                          >
                            {role === 'LOADING'
                              ? <Truck className="w-3 h-3" />
                              : <Factory className="w-3 h-3" />}
                            {partitionLabel(role)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-slate-500">{worker.phone || 'N/A'}</td>
                    <td className="py-4 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        worker.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {worker.status}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      {worker.today_attendance ? (
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          worker.today_attendance === 'PRESENT' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-rose-50 text-rose-600 border border-rose-200'
                        }`}>
                          {worker.today_attendance}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-sm">Not Marked</span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right">
                      {worker.earnings ? (
                        <div className="leading-tight">
                          <p className="font-bold text-slate-800">
                            ₹{formatMoney(worker.earnings.total)}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">
                            <span className="text-sky-600 font-semibold">P ₹{formatMoney(worker.earnings.production)}</span>
                            <span className="mx-1">·</span>
                            <span className="text-amber-600 font-semibold">L ₹{formatMoney(worker.earnings.loading)}</span>
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <span className={`font-medium ${Number(worker.food_deduction || 0) > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {Number(worker.food_deduction || 0) > 0
                          ? `-₹${formatMoney(Number(worker.food_deduction || 0))}`
                          : '₹0'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <span className={`font-bold ${Number(worker.balance || 0) > 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                        ₹{Number(worker.balance || 0).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Edit worker"
                          aria-label={`Edit ${worker.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditWorker(worker);
                            setEditInitialStatus(worker.status);
                            setIsEditModalOpen(true);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete worker"
                          aria-label={`Delete ${worker.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteError(null);
                            setDeleteTarget(worker);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredWorkers.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      {partitionFilter === 'ALL'
                        ? 'No workers found.'
                        : `No workers found in the ${partitionLabel(partitionFilter)} partition.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Worker Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in">
            <h2 className="text-xl font-bold text-slate-900 mb-4">Add New Worker</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                <input 
                  type="text" 
                  value={newWorker.name}
                  onChange={e => setNewWorker({...newWorker, name: e.target.value})}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="e.g. Rahul Kumar"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number (Optional)</label>
                <input 
                  type="text" 
                  value={newWorker.phone}
                  onChange={e => setNewWorker({...newWorker, phone: e.target.value})}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="e.g. 9876543210"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Roles</label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_PARTITIONS.map((role) => {
                    const active = newWorker.partitionTypes.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleNewRole(role)}
                        className={cn(
                          "flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer",
                          active
                            ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                            : "bg-white border-slate-200 text-slate-500 hover:border-indigo-200"
                        )}
                      >
                        {role === 'LOADING' ? <Truck className="w-4 h-4" /> : <Factory className="w-4 h-4" />}
                        {partitionLabel(role)}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 mt-1.5">
                  Select both if this worker does production and loading.
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <Button variant="outline" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
                <Button 
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => createMutation.mutate(newWorker)}
                  disabled={!newWorker.name || newWorker.partitionTypes.length === 0 || createMutation.isPending}
                >
                  {createMutation.isPending ? 'Saving...' : 'Save Worker'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Worker Modal */}
      {isEditModalOpen && editWorker && (        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in">
            <h2 className="text-xl font-bold text-slate-900 mb-4">Edit Worker</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                <input 
                  type="text" 
                  value={editWorker.name}
                  onChange={e => setEditWorker({...editWorker, name: e.target.value})}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
                <input 
                  type="text" 
                  value={editWorker.phone || ''}
                  onChange={e => setEditWorker({...editWorker, phone: e.target.value})}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Roles</label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_PARTITIONS.map((role) => {
                    const active = rolesOf(editWorker).includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleEditRole(role)}
                        className={cn(
                          "flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer",
                          active
                            ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                            : "bg-white border-slate-200 text-slate-500 hover:border-indigo-200"
                        )}
                      >
                        {role === 'LOADING' ? <Truck className="w-4 h-4" /> : <Factory className="w-4 h-4" />}
                        {partitionLabel(role)}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 mt-1.5">
                  Select both if this worker does production and loading.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={editWorker.status}
                  onChange={e => setEditWorker({...editWorker, status: e.target.value as 'ACTIVE' | 'INACTIVE'})}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <Button variant="outline" onClick={() => {
                  setIsEditModalOpen(false);
                  setEditInitialStatus(null);
                }}>Cancel</Button>
                <Button 
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={() => updateMutation.mutate(editWorker)}
                  disabled={!editWorker.name || rolesOf(editWorker).length === 0 || updateMutation.isPending}
                >
                  {updateMutation.isPending ? 'Saving...' : 'Update Worker'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Worker Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-in">
            <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-1">Delete Worker</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span>{' '}
              <span className="font-mono text-xs text-slate-500">({deleteTarget.worker_id})</span>?
              This action cannot be undone.
            </p>
            <p className="text-xs text-slate-400 mt-2">
              This will also permanently delete the worker's attendance, work entries, payments, and extra payments.
            </p>

            {deleteError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-5">
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                className="bg-rose-600 hover:bg-rose-700 text-white"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Worker'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
