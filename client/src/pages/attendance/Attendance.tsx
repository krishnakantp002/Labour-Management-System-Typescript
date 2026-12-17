import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/axios';
import { getStoredUser } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar, Save, CheckCircle2, XCircle, Utensils, IndianRupee, Users, Factory, Truck } from 'lucide-react';

type PartitionType = 'PRODUCTION' | 'LOADING';
type PartitionFilter = 'ALL' | PartitionType;

interface Worker {
  id: string;
  worker_id: string;
  name: string;
  status: string;
  partition_type?: PartitionType;
  partition_types?: PartitionType[];
}

const rolesOf = (worker: Worker): PartitionType[] =>
  worker.partition_types?.length
    ? worker.partition_types
    : worker.partition_type
      ? [worker.partition_type]
      : [];

const partitionLabel = (partition: PartitionType) =>
  partition === 'LOADING' ? 'Loading' : 'Production';

const PARTITION_TABS = [
  { key: 'ALL', label: 'All Workers', icon: Users },
  { key: 'PRODUCTION', label: 'Production', icon: Factory },
  { key: 'LOADING', label: 'Loading', icon: Truck },
] as const;

interface AttendanceRecord {
  id: string;
  worker_id: string;
  status: 'PRESENT' | 'ABSENT';
}

const getLocalDateString = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().split('T')[0];
};

export default function Attendance() {
  const queryClient = useQueryClient();
  const currentUser = getStoredUser();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [date, setDate] = useState(getLocalDateString());
  const [partitionFilter, setPartitionFilter] = useState<PartitionFilter>('ALL');
  const [localAttendance, setLocalAttendance] = useState<Record<string, 'PRESENT' | 'ABSENT'>>({});
  const [foodRateInput, setFoodRateInput] = useState('');

  const { data: foodSettings } = useQuery({
    queryKey: ['settings', 'food-allowance'],
    queryFn: async () => {
      const res = await api.get('/settings/food-allowance');
      return res.data.data as { foodAllowancePerDay: number };
    }
  });

  const foodAllowancePerDay = foodSettings?.foodAllowancePerDay ?? 0;

  useEffect(() => {
    if (foodSettings) setFoodRateInput(String(foodSettings.foodAllowancePerDay));
  }, [foodSettings]);

  const updateFoodMutation = useMutation({
    mutationFn: async (amount: number) => {
      await api.put('/settings/food-allowance', { foodAllowancePerDay: amount });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'food-allowance'] });
    }
  });

  const { data: workers = [] } = useQuery({
    queryKey: ['workers'],
    queryFn: async () => {
      const res = await api.get('/workers', {
        params: { limit: 1000, sortBy: 'name', sortOrder: 'asc' }
      });
      // Only show active workers for attendance
      return (res.data.data as Worker[]).filter(w => w.status === 'ACTIVE');
    }
  });

  const partitionCounts: Record<PartitionFilter, number> = {
    ALL: workers.length,
    PRODUCTION: workers.filter(w => rolesOf(w).includes('PRODUCTION')).length,
    LOADING: workers.filter(w => rolesOf(w).includes('LOADING')).length,
  };

  const filteredWorkers = workers.filter(
    (worker) => partitionFilter === 'ALL' || rolesOf(worker).includes(partitionFilter)
  );

  const { data: attendanceData = [], isLoading: isLoadingAttendance } = useQuery({
    queryKey: ['attendance', date],
    queryFn: async () => {
      const res = await api.get(`/attendance?date=${date}&limit=1000`);
      const records = res.data.data as AttendanceRecord[];
      
      // Initialize local state with DB state
      const initialMap: Record<string, 'PRESENT' | 'ABSENT'> = {};
      records.forEach(r => {
        initialMap[r.worker_id] = r.status;
      });
      setLocalAttendance(initialMap);
      return records;
    }
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const entries = Object.keys(localAttendance).map(workerId => ({
        workerId,
        status: localAttendance[workerId]
      }));
      if (entries.length === 0) return;
      await api.post('/attendance/bulk', { date, entries });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attendance', date] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['workers'] });
      queryClient.invalidateQueries({ queryKey: ['worker-earnings'] });
      queryClient.invalidateQueries({ queryKey: ['payments-pending'] });
      queryClient.invalidateQueries({ queryKey: ['report-worker-summary'] });
    }
  });

  const handleMark = (workerId: string, status: 'PRESENT' | 'ABSENT') => {
    setLocalAttendance(prev => ({ ...prev, [workerId]: status }));
  };

  const handleMarkAll = (status: 'PRESENT' | 'ABSENT') => {
    const newMap = { ...localAttendance };
    filteredWorkers.forEach(w => {
      newMap[w.id] = status;
    });
    setLocalAttendance(newMap);
  };

  const isDirty = useMemo(() => {
    // Check if local state differs from DB or has unsaved entries
    for (const w of workers) {
      const dbStatus = attendanceData.find(a => a.worker_id === w.id)?.status;
      const localStatus = localAttendance[w.id];
      if (localStatus && localStatus !== dbStatus) return true;
    }
    return false;
  }, [localAttendance, attendanceData, workers]);

  return (
    <div className="p-8 max-w-5xl mx-auto animate-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Daily Attendance</h1>
          <p className="text-slate-500 mt-1">Mark present or absent for active workers.</p>
        </div>
        
        <div className="flex items-center gap-4 bg-white p-2 rounded-xl shadow-sm border border-slate-200">
          <Calendar className="w-5 h-5 text-indigo-500 ml-2" />
          <input 
            type="date" 
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="outline-none text-slate-700 font-medium bg-transparent mr-2"
          />
        </div>
      </div>

      <div className="glass p-5 rounded-2xl border border-amber-100 bg-amber-50/50 shadow-sm mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Daily Food Allowance</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                <span className="font-bold text-amber-700">₹{foodAllowancePerDay.toLocaleString('en-IN')}/day</span>{' '}
                is automatically deducted from wages for each day a worker is marked <span className="font-semibold text-emerald-700">Present</span>.
              </p>
            </div>
          </div>
          {isAdmin ? (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">Rate (₹/day)</label>
              <div className="relative">
                <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={foodRateInput}
                  onChange={(e) => setFoodRateInput(e.target.value)}
                  className="w-28 pl-8 pr-3 py-2 rounded-xl border border-amber-200 bg-white focus:ring-2 focus:ring-amber-400 outline-none text-sm font-semibold text-slate-800"
                />
              </div>
              <Button
                onClick={() => {
                  const amount = Number(foodRateInput);
                  if (Number.isFinite(amount) && amount >= 0) updateFoodMutation.mutate(amount);
                }}
                disabled={foodRateInput === '' || Number(foodRateInput) < 0 || updateFoodMutation.isPending}
                className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
              >
                {updateFoodMutation.isPending ? 'Saving...' : 'Save Rate'}
              </Button>
            </div>
          ) : (
            <span className="text-xs font-medium text-slate-400">Only admins can change this rate</span>
          )}
        </div>
      </div>

      <div className="glass p-6 rounded-2xl border border-slate-100 shadow-sm">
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

        <div className="flex justify-between items-center mb-6 pb-6 border-b border-slate-100">
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => handleMarkAll('PRESENT')} className="text-emerald-600 border-emerald-200 hover:bg-emerald-50">
              Mark All Present
            </Button>
            <Button variant="outline" onClick={() => handleMarkAll('ABSENT')} className="text-rose-600 border-rose-200 hover:bg-rose-50">
              Mark All Absent
            </Button>
          </div>
          
          <Button 
            className="bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-200 text-white min-w-[140px]"
            onClick={() => saveMutation.mutate()}
            disabled={!isDirty || saveMutation.isPending}
          >
            <Save className="w-4 h-4 mr-2" />
            {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>

        {isLoadingAttendance ? (
          <div className="py-12 text-center text-slate-500">Loading attendance data...</div>
        ) : (
          <div className="grid gap-3">
            {filteredWorkers.map((worker) => {
              const currentStatus = localAttendance[worker.id];
              return (
                <div key={worker.id} className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-white hover:border-indigo-100 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600">
                      {worker.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-800">{worker.name}</h3>
                        {rolesOf(worker).map((role) => (
                          <span
                            key={role}
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold",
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
                      <p className="text-xs text-slate-400 font-medium">{worker.worker_id}</p>
                      {currentStatus === 'PRESENT' && foodAllowancePerDay > 0 && (
                        <p className="text-xs font-medium text-rose-600 mt-0.5">
                          Food allowance: -₹{foodAllowancePerDay.toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex bg-slate-50 p-1 rounded-lg border border-slate-100">
                    <button
                      onClick={() => handleMark(worker.id, 'PRESENT')}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        currentStatus === 'PRESENT' 
                          ? 'bg-emerald-500 text-white shadow-sm' 
                          : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" /> Present
                    </button>
                    <button
                      onClick={() => handleMark(worker.id, 'ABSENT')}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        currentStatus === 'ABSENT' 
                          ? 'bg-rose-500 text-white shadow-sm' 
                          : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                      }`}
                    >
                      <XCircle className="w-4 h-4" /> Absent
                    </button>
                  </div>
                </div>
              );
            })}
            
            {filteredWorkers.length === 0 && (
              <div className="py-12 text-center text-slate-500">
                {workers.length === 0
                  ? 'No active workers found. Add some workers first.'
                  : `No active workers found in the ${partitionLabel(partitionFilter as PartitionType)} role.`}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
