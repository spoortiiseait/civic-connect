import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Hourglass,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Star,
  Users,
  X,
} from 'lucide-react';
import { CivicMap } from '../components/CivicMap';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import { ComplaintPhoto } from '../components/ComplaintPhoto';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { adminService } from '../services/adminService';
import { complaintService } from '../services/complaintService';
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, PRIORITY_LEVELS } from '../utils/constants';
import { formatDateShort, formatDateTime } from '../utils/formatters';

const PIE_COLORS = ['#64748b', '#1d5fd6', '#d97706', '#dc2626', '#0f766e', '#15803d'];

export function AdminDashboard() {
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [tab, setTab] = useState('analytics');
  const [analytics, setAnalytics] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [heatmapPoints, setHeatmapPoints] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const [settingsMap, setSettingsMap] = useState({
    default_sla_hours: '72',
    critical_sla_hours: '24',
    high_sla_hours: '48',
    duplicate_radius_meters: '300',
  });

  // Complaint filters
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchText, setSearchText] = useState('');

  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [trendMode, setTrendMode] = useState('monthly');

  const [newDept, setNewDept] = useState({
    name: '',
    code: '',
    head_name: '',
    contact_email: '',
    sla_hours: 72,
    description: '',
  });

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [ana, compList, userList, deptList, offList, logList, heat, sysSettings] =
        await Promise.all([
          adminService.getAnalytics(),
          complaintService.list(),
          adminService.listUsers(),
          adminService.listDepartments(),
          adminService.listOfficers(),
          adminService.getAuditLogs({ limit: 80 }),
          complaintService.getHeatmap(),
          adminService.getSettings(),
        ]);
      setAnalytics(ana);
      setComplaints(compList);
      setUsers(userList);
      setDepartments(deptList);
      setOfficers(offList);
      setAuditLogs(logList);
      setHeatmapPoints(heat);
      if (sysSettings?.length > 0) {
        const mapped = {};
        sysSettings.forEach((s) => {
          mapped[s.key] = s.value;
        });
        setSettingsMap((prev) => ({ ...prev, ...mapped }));
      }
    } catch (err) {
      const msg = err?.friendlyMessage || 'Failed to load Super Admin analytics.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncComplaint = async (updated) => {
    setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setSelectedComplaint(updated);
    const [freshAna, freshLogs] = await Promise.all([
      adminService.getAnalytics(),
      adminService.getAuditLogs({ limit: 80 }),
    ]);
    setAnalytics(freshAna);
    setAuditLogs(freshLogs);
  };

  const handleUpdateComplaint = async (id, payload) => {
    try {
      const updated = await complaintService.updateStatus(id, payload);
      await syncComplaint(updated);
      showToast(`Complaint ${updated.tracking_id} updated.`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Update failed.', 'error');
    }
  };

  const handleAccept = async (id, remarks) => {
    try {
      const updated = await complaintService.accept(id, remarks);
      await syncComplaint(updated);
      showToast(`Accepted ${updated.tracking_id}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Accept failed.', 'error');
    }
  };

  const handleReject = async (id, reason) => {
    try {
      const updated = await complaintService.reject(id, reason);
      await syncComplaint(updated);
      showToast(`Rejected ${updated.tracking_id}`, 'info');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Reject failed.', 'error');
    }
  };

  const handleResolveWithProof = async (id, formData) => {
    try {
      const updated = await complaintService.resolveWithProof(id, formData);
      await syncComplaint(updated);
      showToast(`Resolved ${updated.tracking_id}`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Resolve failed.', 'error');
    }
  };

  const handleUserChange = async (userId, patch) => {
    try {
      const updated = await adminService.updateUser(userId, patch);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      const offList = await adminService.listOfficers();
      setOfficers(offList);
      showToast(`Updated user ${updated.full_name}.`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to update user.', 'error');
    }
  };

  const handleCreateDept = async (e) => {
    e.preventDefault();
    try {
      const created = await adminService.createDepartment({
        ...newDept,
        sla_hours: Number(newDept.sla_hours) || 72,
      });
      setDepartments((prev) => [...prev, created]);
      setNewDept({
        name: '',
        code: '',
        head_name: '',
        contact_email: '',
        sla_hours: 72,
        description: '',
      });
      showToast(`Department '${created.name}' created.`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to create department.', 'error');
    }
  };

  const handleDeptSlaChange = async (deptId, slaHours) => {
    try {
      const updated = await adminService.updateDepartment(deptId, {
        sla_hours: Number(slaHours),
      });
      setDepartments((prev) => prev.map((d) => (d.id === deptId ? updated : d)));
      showToast(`Updated SLA for ${updated.name} to ${updated.sla_hours}h`, 'success');
    } catch (err) {
      showToast(err.response?.data?.detail || 'SLA update failed.', 'error');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await adminService.updateSettings(settingsMap);
      showToast('System settings saved.', 'success');
    } catch {
      showToast('Failed to save settings.', 'error');
    }
  };

  const handleEscalateOverdue = async () => {
    try {
      const res = await adminService.escalateOverdue();
      showToast(
        res.overdue_count > 0
          ? `Escalated ${res.overdue_count} overdue complaint(s).`
          : 'No overdue complaints at this time.',
        res.overdue_count > 0 ? 'info' : 'success'
      );
      const freshLogs = await adminService.getAuditLogs({ limit: 80 });
      setAuditLogs(freshLogs);
    } catch {
      showToast('Escalation check failed.', 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      await adminService.exportCsv(statusFilter);
      showToast('CSV report downloaded.', 'success');
    } catch {
      showToast('CSV export failed.', 'error');
    }
  };

  const summary = analytics?.summary || {
    total_citizens: 0,
    total_officers: 0,
    total_complaints: 0,
    pending_complaints: 0,
    in_progress_complaints: 0,
    resolved_complaints: 0,
    overdue_complaints: 0,
    resolution_rate: 0,
    avg_resolution_hours: null,
    avg_citizen_rating: null,
  };

  const filteredComplaints = complaints.filter((c) => {
    if (statusFilter && c.status !== statusFilter) return false;
    if (categoryFilter && c.category !== categoryFilter) return false;
    if (priorityFilter && c.priority !== priorityFilter) return false;
    if (overdueOnly && !c.is_overdue) return false;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      const hay = `${c.tracking_id} ${c.title} ${c.address} ${c.ward_area || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-navy-900 p-6 text-white shadow-soft lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-tealcivic-400">
            Super Admin Command Center • Chikkamagaluru
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">{t.admin.title}</h1>
          <p className="mt-1 text-xs text-slate-300">{t.admin.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEscalateOverdue}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            <AlertTriangle className="h-3.5 w-3.5" /> {t.admin.escalateOverdue}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-navy-900 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> {t.admin.exportCsv}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-card dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'analytics', label: t.admin.tabAnalytics },
          { id: 'complaints', label: t.admin.tabComplaints },
          { id: 'users', label: t.admin.tabUsers },
          { id: 'departments', label: t.admin.tabDepartments },
          { id: 'audit', label: t.admin.tabAudit },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? 'bg-navy-900 text-white dark:bg-civic-600'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* KPI Grid */}
      {loadError && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard title={t.dashboard.totalComplaints} value={summary.total_complaints} icon={FileText} accent="blue" />
        <StatCard title={t.dashboard.pendingComplaints} value={summary.pending_complaints} icon={Hourglass} accent="amber" />
        <StatCard title={t.dashboard.inProgressComplaints} value={summary.in_progress_complaints} icon={Clock} accent="teal" />
        <StatCard
          title={t.dashboard.resolvedComplaints}
          value={summary.resolved_complaints}
          subtitle={`${summary.resolution_rate}% rate`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard title={t.dashboard.overdueComplaints} value={summary.overdue_complaints} icon={AlertTriangle} accent="amber" />
        <StatCard
          title={t.admin.citizens}
          value={summary.total_citizens}
          subtitle={`${summary.total_officers} ${t.admin.officers}`}
          icon={Users}
          accent="indigo"
        />
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading Super Admin data...
        </div>
      ) : (
        <>
          {tab === 'analytics' && (
            <div className="space-y-6">
              {/* Resolution Time & Citizen Rating Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] font-bold uppercase text-slate-400">{t.admin.avgResolution}</p>
                  <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">
                    {summary.avg_resolution_hours !== null ? `${summary.avg_resolution_hours} hrs` : 'Insufficient data'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] font-bold uppercase text-slate-400">{t.admin.avgRating}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-navy-900 dark:text-white">
                    <Star className="h-5 w-5 text-amber-500 fill-current" />
                    {summary.avg_citizen_rating !== null
                      ? `${summary.avg_citizen_rating}/5 (${summary.rating_count})`
                      : 'No ratings yet'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Citizen Confirmed Repairs</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                    {summary.confirmed_resolutions}
                  </p>
                </div>
              </div>

              {/* Charts Row 1 */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Complaint Category Distribution
                  </h2>
                  {(analytics?.category_stats || []).length === 0 ? (
                    <p className="py-16 text-center text-xs text-slate-400">No complaint category records yet.</p>
                  ) : (
                    <div className="mt-4 h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.category_stats}>
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                          <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={68} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Complaints" fill="#1d5fd6" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="min-w-0 lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Priority Distribution
                  </h2>
                  {(analytics?.priority_stats || []).length === 0 ? (
                    <p className="py-16 text-center text-xs text-slate-400">No priority distribution records yet.</p>
                  ) : (
                    <div className="mt-4 h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analytics.priority_stats}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={52}
                            outerRadius={86}
                            paddingAngle={3}
                            label
                          >
                            {analytics.priority_stats.map((_, index) => (
                              <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Charts Row 2: Monthly/Daily Trends + Area-wise Ward Distribution */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {trendMode === 'monthly'
                        ? 'Monthly Submission vs Resolution Trend'
                        : 'Daily Submission vs Resolution Trend'}
                    </h2>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setTrendMode('monthly')}
                        className={`rounded-md px-2.5 py-1 ${
                          trendMode === 'monthly' ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrendMode('daily')}
                        className={`rounded-md px-2.5 py-1 ${
                          trendMode === 'daily' ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Daily
                      </button>
                    </div>
                  </div>
                  {(trendMode === 'monthly'
                    ? analytics?.monthly_trend || []
                    : analytics?.trend_stats || []
                  ).length === 0 ? (
                    <p className="py-16 text-center text-xs text-slate-400">No trend records available yet.</p>
                  ) : (
                    <div className="mt-4 h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={
                            trendMode === 'monthly'
                              ? analytics?.monthly_trend || []
                              : analytics?.trend_stats || []
                          }
                        >
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                          <XAxis dataKey={trendMode === 'monthly' ? 'month' : 'date'} tick={{ fontSize: 10 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend />
                          <Line type="monotone" dataKey="submitted" name="Submitted" stroke="#1d5fd6" strokeWidth={2.5} />
                          <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#0f766e" strokeWidth={2.5} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="min-w-0 lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Area / Ward Issue Distribution
                  </h2>
                  {(analytics?.area_stats || []).length === 0 ? (
                    <p className="py-16 text-center text-xs text-slate-400">No area distribution records yet.</p>
                  ) : (
                    <div className="mt-4 h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={(analytics?.area_stats || []).slice(0, 8)} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                          <YAxis dataKey="ward_area" type="category" width={96} tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Issues" fill="#0f766e" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Department Performance + Recent Activities */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Department Performance & SLA
                  </h2>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-slate-800">
                          <th className="py-2 pr-2">Department</th>
                          <th className="py-2 px-2 text-center">Total</th>
                          <th className="py-2 px-2 text-center">Pending</th>
                          <th className="py-2 px-2 text-center">Overdue</th>
                          <th className="py-2 px-2 text-center">Resolved</th>
                          <th className="py-2 pl-2 text-right">Avg Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {(analytics?.department_stats || []).map((d) => (
                          <tr key={d.department_id}>
                            <td className="py-2.5 pr-2 font-bold text-slate-900 dark:text-white">{d.name}</td>
                            <td className="py-2.5 px-2 text-center font-bold">{d.total}</td>
                            <td className="py-2.5 px-2 text-center text-amber-600 font-semibold">{d.pending}</td>
                            <td className="py-2.5 px-2 text-center text-rose-600 font-semibold">{d.overdue}</td>
                            <td className="py-2.5 px-2 text-center text-emerald-700 font-semibold">{d.resolved}</td>
                            <td className="py-2.5 pl-2 text-right text-slate-500">
                              {d.avg_resolution_hours !== null ? `${d.avg_resolution_hours}h` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Recent Administrative & System Activities
                  </h2>
                  <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {(analytics?.recent_activities || []).map((act) => (
                      <div
                        key={act.id}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-navy-900 dark:text-civic-300">{act.action}</span>
                          <span className="text-[10px] text-slate-400">{formatDateTime(act.created_at)}</span>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {act.actor_name} ({act.actor_role}) • {act.target_id || act.target_type}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Map + Heatmap */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Chikkamagaluru Spatial Complaint Overview
                  </h2>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowHeatmap(false)}
                      className={`rounded-md px-3 py-1 ${!showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      {t.landing.markersView}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHeatmap(true)}
                      className={`rounded-md px-3 py-1 ${showHeatmap ? 'bg-navy-900 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      {t.landing.heatmapView}
                    </button>
                  </div>
                </div>
                <CivicMap
                  complaints={complaints}
                  heatmapPoints={heatmapPoints}
                  showHeatmap={showHeatmap}
                  heightClass="h-[380px]"
                  onMarkerClick={(c) => setSelectedComplaint(c)}
                />
              </div>
            </div>
          )}

          {tab === 'complaints' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  All Complaints ({filteredComplaints.length})
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Search ID, title, ward..."
                      className="rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">{t.dashboard.allStatuses}</option>
                    {COMPLAINT_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">{t.dashboard.allCategories}</option>
                    {COMPLAINT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">{t.dashboard.allPriorities}</option>
                    {PRIORITY_LEVELS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overdueOnly}
                      onChange={(e) => setOverdueOnly(e.target.checked)}
                    />
                    Overdue
                  </label>
                  {(statusFilter || categoryFilter || priorityFilter || overdueOnly || searchText) && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('');
                        setCategoryFilter('');
                        setPriorityFilter('');
                        setOverdueOnly(false);
                        setSearchText('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <X className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-slate-800">
                      <th className="py-3 pr-3">Tracking ID</th>
                      <th className="py-3 pr-3">Issue</th>
                      <th className="py-3 pr-3">Department</th>
                      <th className="py-3 pr-3">Priority</th>
                      <th className="py-3 pr-3">Status</th>
                      <th className="py-3 pr-3">Date</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredComplaints.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-mono font-bold text-civic-700 dark:text-civic-400">
                          {c.tracking_id}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <ComplaintPhoto
                              src={c.image_path}
                              alt={c.title}
                              compact={true}
                              className="h-11 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                              placeholderClassName="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                            />
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{c.title}</p>
                              <p className="text-[11px] text-slate-500">{c.address}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                          {c.department_name || '—'}
                        </td>
                        <td className="py-3 pr-3">
                          <PriorityBadge priority={c.priority} />
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <StatusBadge status={c.status} />
                            {c.is_overdue && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                Overdue
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-500">{formatDateShort(c.created_at)}</td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedComplaint(c)}
                            className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                          >
                            <Eye className="h-3.5 w-3.5" /> Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-base font-extrabold text-slate-900 dark:text-white">
                User Role & Department Assignment ({users.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-slate-800">
                      <th className="py-3 pr-3">Name & Email</th>
                      <th className="py-3 pr-3">Role</th>
                      <th className="py-3 pr-3">Department</th>
                      <th className="py-3 pr-3">Status</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 pr-3">
                          <p className="font-bold text-slate-900 dark:text-white">{u.full_name}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={u.role}
                            onChange={(e) => handleUserChange(u.id, { role: e.target.value })}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value="citizen">citizen</option>
                            <option value="officer">officer</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={u.department_id || 0}
                            onChange={(e) =>
                              handleUserChange(u.id, { department_id: Number(e.target.value) })
                            }
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                          >
                            <option value={0}>None</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              u.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {u.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleUserChange(u.id, { is_active: !u.is_active })}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'departments' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <Building2 className="h-4 w-4 text-civic-600" />
                  Municipal Departments & SLA Targets ({departments.length})
                </h2>
                <div className="space-y-3">
                  {departments.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {d.name}
                          </p>
                          <p className="text-xs text-slate-500">{d.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {d.code}
                          </span>
                          <select
                            value={d.sla_hours || 72}
                            onChange={(e) => handleDeptSlaChange(d.id, e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                          >
                            {[24, 48, 72, 96, 120].map((h) => (
                              <option key={h} value={h}>
                                SLA: {h}h
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-6">
                <form
                  onSubmit={handleCreateDept}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900"
                >
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Plus className="h-4 w-4 text-civic-600" /> Add Department
                  </h3>
                  <input
                    type="text"
                    required
                    placeholder="Department Name"
                    value={newDept.name}
                    onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      maxLength={10}
                      placeholder="Code (e.g. PARK)"
                      value={newDept.code}
                      onChange={(e) =>
                        setNewDept({ ...newDept, code: e.target.value.toUpperCase() })
                      }
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-mono uppercase outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      type="number"
                      min={4}
                      max={720}
                      placeholder="SLA Hours"
                      value={newDept.sla_hours}
                      onChange={(e) => setNewDept({ ...newDept, sla_hours: e.target.value })}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Department Head"
                    value={newDept.head_name}
                    onChange={(e) => setNewDept({ ...newDept, head_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <textarea
                    rows={2}
                    placeholder="Scope & Responsibilities"
                    value={newDept.description}
                    onChange={(e) => setNewDept({ ...newDept, description: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-navy-900 py-2.5 text-xs font-bold text-white hover:bg-navy-800 dark:bg-civic-600"
                  >
                    Create Department
                  </button>
                </form>

                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900"
                >
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Settings className="h-4 w-4 text-civic-600" /> System SLA & Threshold Settings
                  </h3>
                  {Object.entries(settingsMap).map(([key, val]) => (
                    <div key={key} className="flex items-center justify-between gap-2 text-xs">
                      <label className="font-semibold text-slate-600 dark:text-slate-300">
                        {key}
                      </label>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-28 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  ))}
                  <button
                    type="submit"
                    className="w-full rounded-lg border border-navy-900 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50 dark:border-civic-500 dark:text-civic-400"
                  >
                    Save System Settings
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <ShieldAlert className="h-4 w-4 text-civic-600" />
                System Audit Logs ({auditLogs.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400 dark:border-slate-800">
                      <th className="py-2.5 pr-3">Time</th>
                      <th className="py-2.5 pr-3">Actor</th>
                      <th className="py-2.5 pr-3">Action</th>
                      <th className="py-2.5 pr-3">Target</th>
                      <th className="py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                          {log.actor_name} ({log.actor_role})
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] font-bold text-civic-700 dark:text-civic-400">
                          {log.action}
                        </td>
                        <td className="py-2.5 pr-3 font-mono">{log.target_id || log.target_type}</td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-300">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ComplaintDetailModal
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        canManage={true}
        departments={departments}
        officers={officers}
        onUpdateStatus={handleUpdateComplaint}
        onAccept={handleAccept}
        onReject={handleReject}
        onResolveWithProof={handleResolveWithProof}
      />
    </div>
  );
}
