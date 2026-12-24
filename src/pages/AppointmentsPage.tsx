import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  CalendarDays,
  Kanban,
  List,
  Search,
  CheckCircle2,
  Play,
  PackageCheck,
  ReceiptIndianRupee,
  ClipboardCheck,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { addDays, addMinutes, format, isSameDay, parseISO, setHours, setMinutes } from 'date-fns';
import { usePetCareStore } from '@/store/usePetCareStore';
import { filterByBranch } from '@/store/selectors';
import { canAccess } from '@/lib/permissions';
import { exportToCsv } from '@/lib/exportUtils';
import { formatDateDisplay, formatDateTimeDisplay, formatINR, formatTimeDisplay } from '@/lib/utils';
import type { AppointmentStatus, GroomingAppointment } from '@/types';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  FormField,
  Modal,
  StatusChip,
  inputCls,
  selectCls,
} from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

const KANBAN_COLS: Array<{ status: AppointmentStatus; label: string; color: string }> = [
  { status: 'scheduled', label: 'Scheduled', color: 'border-t-lavender-400' },
  { status: 'checked_in', label: 'Checked In', color: 'border-t-sky-400' },
  { status: 'in_progress', label: 'In Progress', color: 'border-t-lavender-600' },
  { status: 'ready', label: 'Ready for Pickup', color: 'border-t-mint-500' },
  { status: 'collected', label: 'Collected', color: 'border-t-slate-400' },
];

const HOURS = Array.from({ length: 11 }, (_, i) => i + 9); // 9:00 to 19:00

export function AppointmentsPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = store.preferences.activeRole;
  const branchId = store.preferences.activeBranchId;

  const [viewMode, setViewMode] = useState<'calendar' | 'kanban' | 'list'>('calendar');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [groomerFilter, setGroomerFilter] = useState<string>('all');
  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);

  // Booking form state
  const [form, setForm] = useState({
    branchId: branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar',
    petId: '',
    servicePackageId: '',
    groomerId: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '10:00',
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const hl = searchParams.get('highlight');
    if (hl) {
      setSelectedApptId(hl);
      const found = store.appointments.find((a) => a.id === hl);
      if (found) setSelectedDate(parseISO(found.startTime));
    }
    const st = searchParams.get('status');
    if (st) {
      setStatusFilter(st);
      setViewMode('list');
    }
    if (searchParams.get('new') === '1' && canAccess(role, 'appointments', 'create')) {
      const petId = searchParams.get('petId') ?? '';
      openBookingModal(petId);
      searchParams.delete('new');
      searchParams.delete('petId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const groomers = useMemo(
    () =>
      store.staff.filter(
        (s) =>
          s.active &&
          s.role === 'groomer' &&
          (branchId === 'all' || s.branchId === branchId),
      ),
    [store.staff, branchId],
  );

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filterByBranch(store.appointments, branchId)
      .filter((a) => !a.archived)
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) => (groomerFilter === 'all' ? true : a.groomerId === groomerFilter))
      .filter((a) => {
        if (!q) return true;
        const pet = store.pets.find((p) => p.id === a.petId);
        const owner = store.customers.find((c) => c.id === a.customerId);
        return (
          a.refId.toLowerCase().includes(q) ||
          (pet?.name ?? '').toLowerCase().includes(q) ||
          (owner?.name ?? '').toLowerCase().includes(q) ||
          a.serviceNameSnapshot.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [store.appointments, store.pets, store.customers, branchId, statusFilter, groomerFilter, search]);

  const dayAppointments = useMemo(
    () => filteredAppointments.filter((a) => isSameDay(parseISO(a.startTime), selectedDate) && a.status !== 'cancelled'),
    [filteredAppointments, selectedDate],
  );

  const openBookingModal = (preselectedPetId = '') => {
    const defaultPet = preselectedPetId || store.pets.find((p) => !p.archived)?.id || '';
    const defaultPkg = store.packages.find((p) => p.active && !p.archived)?.id || '';
    const defaultGroomer = store.staff.find((s) => s.role === 'groomer' && s.active)?.id || '';
    setForm({
      branchId: branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar',
      petId: defaultPet,
      servicePackageId: defaultPkg,
      groomerId: defaultGroomer,
      date: format(selectedDate, 'yyyy-MM-dd'),
      time: '15:30',
      notes: '',
    });
    setFormError(null);
    setBookingOpen(true);
  };

  const selectedPkg = store.packages.find((p) => p.id === form.servicePackageId);
  const selectedPetForBooking = store.pets.find((p) => p.id === form.petId);

  const submitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const pet = store.pets.find((p) => p.id === form.petId);
    const pkg = store.packages.find((p) => p.id === form.servicePackageId);
    if (!pet || !pkg || !form.groomerId) {
      setFormError('Please select pet, service package, and groomer.');
      return;
    }
    const [hh, mm] = form.time.split(':').map(Number);
    const baseDate = parseISO(form.date);
    const start = setMinutes(setHours(baseDate, hh || 10), mm || 0);
    const end = addMinutes(start, pkg.durationMinutes);

    const res = store.addAppointment({
      branchId: form.branchId,
      customerId: pet.customerId,
      petId: pet.id,
      servicePackageId: pkg.id,
      groomerId: form.groomerId,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      notes: form.notes.trim(),
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Booking conflict.');
      showToast(res.error ?? 'Booking conflict', 'error');
      return;
    }
    showToast(`Booked ${res.data?.refId} for ${pet.name}`, 'success', 'Slot confirmed with overlap check.');
    setSelectedDate(baseDate);
    setBookingOpen(false);
  };

  const selectedAppt = store.appointments.find((a) => a.id === selectedApptId) ?? null;

  const handleTransition = (apt: GroomingAppointment, nextStatus: AppointmentStatus, reason?: string) => {
    const res = store.transitionAppointmentStatus(apt.id, nextStatus, reason);
    if (!res.ok) {
      showToast(res.error ?? 'Transition blocked', 'error');
      return;
    }
    showToast(`${apt.refId} moved to ${nextStatus.replace('_', ' ')}`, 'success');
  };

  const handleExport = () => {
    exportToCsv(
      'leo-petcare-appointments.csv',
      ['Ref ID', 'Pet', 'Owner', 'Service', 'Groomer', 'Start', 'Duration (min)', 'Price', 'Status'],
      filteredAppointments.map((a) => [
        a.refId,
        store.pets.find((p) => p.id === a.petId)?.name ?? '',
        store.customers.find((c) => c.id === a.customerId)?.name ?? '',
        a.serviceNameSnapshot,
        store.staff.find((s) => s.id === a.groomerId)?.name ?? '',
        formatDateTimeDisplay(a.startTime),
        a.durationMinutes,
        a.priceSnapshot,
        a.status,
      ]),
    );
    showToast('Appointments CSV exported', 'info');
  };

  const canCreate = canAccess(role, 'appointments', 'create');
  const canEdit = canAccess(role, 'appointments', 'edit');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line p-0.5 bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'calendar' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Day Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'kanban' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'list' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>

          {viewMode === 'calendar' && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-[var(--bg-subtle)] px-2 py-1">
              <button type="button" onClick={() => setSelectedDate((d) => addDays(d, -1))} className="p-1 rounded-lg hover:bg-lavender-100/70 cursor-pointer" aria-label="Previous day">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-ink px-2 min-w-[120px] text-center">
                {format(selectedDate, 'EEE, dd MMM yyyy')}
              </span>
              <button type="button" onClick={() => setSelectedDate((d) => addDays(d, 1))} className="p-1 rounded-lg hover:bg-lavender-100/70 cursor-pointer" aria-label="Next day">
                <ChevronRight className="w-4 h-4" />
              </button>
              <Button size="xs" variant="ghost" onClick={() => setSelectedDate(new Date())}>Today</Button>
            </div>
          )}

          <div className="relative min-w-[190px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pet, owner, ref ID…"
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${selectCls} w-auto py-1.5`} aria-label="Filter status">
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="checked_in">Checked In</option>
            <option value="in_progress">In Progress</option>
            <option value="ready">Ready</option>
            <option value="collected">Collected</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select value={groomerFilter} onChange={(e) => setGroomerFilter(e.target.value)} className={`${selectCls} w-auto py-1.5`} aria-label="Filter groomer">
            <option value="all">All Groomers</option>
            {groomers.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => openBookingModal()}>
              <Plus className="w-4 h-4" /> Book Slot
            </Button>
          )}
        </div>
      </div>

      {/* Calendar Day Grid View */}
      {viewMode === 'calendar' && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-[var(--bg-subtle)] border-b border-line">
                  <th className="w-20 px-3 py-3 text-left text-[11px] font-bold uppercase text-ink-muted">Time</th>
                  {groomers.map((g) => (
                    <th key={g.id} className="px-3 py-3 text-left border-l border-line">
                      <div className="text-xs font-bold text-ink">{g.name}</div>
                      <div className="text-[10.5px] text-ink-muted font-normal truncate">{g.specialty}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {HOURS.map((hour) => (
                  <tr key={hour} className="h-16">
                    <td className="px-3 py-2 text-xs font-semibold text-ink-muted align-top">
                      {format(setMinutes(setHours(selectedDate, hour), 0), 'hh:mm a')}
                    </td>
                    {groomers.map((g) => {
                      const slotAppts = dayAppointments.filter(
                        (a) => a.groomerId === g.id && parseISO(a.startTime).getHours() === hour,
                      );
                      return (
                        <td key={g.id} className="px-2 py-1.5 border-l border-line align-top">
                          <div className="space-y-1.5">
                            {slotAppts.map((apt) => {
                              const pet = store.pets.find((p) => p.id === apt.petId);
                              return (
                                <button
                                  key={apt.id}
                                  type="button"
                                  onClick={() => setSelectedApptId(apt.id)}
                                  className="w-full text-left rounded-xl p-2 border border-lavender-200 dark:border-lavender-800/60 bg-lavender-50 dark:bg-lavender-900/30 hover:border-lavender-500 transition cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-bold text-ink truncate">{pet?.name ?? apt.refId}</span>
                                    <StatusChip status={apt.status} />
                                  </div>
                                  <div className="text-[11px] text-ink-secondary truncate mt-0.5">{apt.serviceNameSnapshot}</div>
                                  <div className="text-[10.5px] text-ink-muted flex items-center gap-1 mt-0.5">
                                    <Clock className="w-3 h-3" /> {formatTimeDisplay(apt.startTime)}–{formatTimeDisplay(apt.endTime)}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {dayAppointments.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-ink-muted border-t border-line">
              No grooming slots booked on {format(selectedDate, 'dd MMM yyyy')}. Click &ldquo;Book Slot&rdquo; to schedule.
            </div>
          )}
        </div>
      )}

      {/* Kanban Board View */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {KANBAN_COLS.map((col) => {
            const colItems = filteredAppointments.filter((a) => a.status === col.status);
            return (
              <div key={col.status} className={`surface-card rounded-2xl border-t-4 ${col.color} p-3 flex flex-col gap-2.5 min-h-[300px]`}>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-ink">{col.label}</span>
                  <Badge tone="slate">{colItems.length}</Badge>
                </div>
                <div className="space-y-2 flex-1">
                  {colItems.map((apt) => {
                    const pet = store.pets.find((p) => p.id === apt.petId);
                    const groomer = store.staff.find((s) => s.id === apt.groomerId);
                    return (
                      <button
                        key={apt.id}
                        type="button"
                        onClick={() => setSelectedApptId(apt.id)}
                        className="w-full text-left surface-subtle rounded-xl p-3 hover:border-lavender-400 transition cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-mono text-ink-muted">{apt.refId}</span>
                          <span className="text-[11px] font-semibold text-ink">{formatINR(apt.priceSnapshot)}</span>
                        </div>
                        <div className="text-sm font-bold text-ink">{pet?.name ?? 'Pet'}</div>
                        <div className="text-[11px] text-ink-secondary line-clamp-1">{apt.serviceNameSnapshot}</div>
                        <div className="text-[10.5px] text-ink-muted flex items-center justify-between pt-1">
                          <span>{formatDateDisplay(apt.startTime)} {formatTimeDisplay(apt.startTime)}</span>
                          <span>{groomer?.name.split(' ')[0]}</span>
                        </div>
                      </button>
                    );
                  })}
                  {colItems.length === 0 && (
                    <div className="text-[11px] text-ink-muted text-center py-6">No bookings</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* List Table View */}
      {viewMode === 'list' && (
        <div className="surface-card rounded-2xl overflow-hidden">
          {filteredAppointments.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No appointments found" description="Try changing filters or book a new grooming slot." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Pet / Owner</th>
                    <th className="px-4 py-3 font-semibold">Service</th>
                    <th className="px-4 py-3 font-semibold">Duration</th>
                    <th className="px-4 py-3 font-semibold">Groomer</th>
                    <th className="px-4 py-3 font-semibold">Time Slot</th>
                    <th className="px-4 py-3 font-semibold">Price</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredAppointments.map((apt) => {
                    const pet = store.pets.find((p) => p.id === apt.petId);
                    const owner = store.customers.find((c) => c.id === apt.customerId);
                    const groomer = store.staff.find((s) => s.id === apt.groomerId);
                    return (
                      <tr key={apt.id} className="hover:bg-lavender-50/50 dark:hover:bg-lavender-900/15">
                        <td className="px-4 py-3 text-xs font-mono text-ink-muted">{apt.refId}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{pet?.name ?? '—'}</div>
                          <div className="text-[11px] text-ink-muted">{owner?.name}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary">{apt.serviceNameSnapshot}</td>
                        <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">{apt.durationMinutes} min</td>
                        <td className="px-4 py-3 text-xs text-ink">{groomer?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <div className="text-ink">{formatDateDisplay(apt.startTime)}</div>
                          <div className="text-ink-muted">{formatTimeDisplay(apt.startTime)} – {formatTimeDisplay(apt.endTime)}</div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-ink">{formatINR(apt.priceSnapshot)}</td>
                        <td className="px-4 py-3"><StatusChip status={apt.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <Button size="xs" variant="secondary" onClick={() => setSelectedApptId(apt.id)}>
                            Manage
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Appointment Detail & Workflow Drawer */}
      <Drawer
        open={Boolean(selectedAppt)}
        onClose={() => setSelectedApptId(null)}
        title={selectedAppt ? `${selectedAppt.refId} — ${store.pets.find((p) => p.id === selectedAppt.petId)?.name ?? 'Pet'}` : ''}
        subtitle={selectedAppt ? selectedAppt.serviceNameSnapshot : ''}
        footer={
          selectedAppt && (
            <Button size="sm" variant="outline" onClick={() => setSelectedApptId(null)}>Close</Button>
          )
        }
      >
        {selectedAppt && (() => {
          const pet = store.pets.find((p) => p.id === selectedAppt.petId);
          const owner = store.customers.find((c) => c.id === selectedAppt.customerId);
          const groomer = store.staff.find((s) => s.id === selectedAppt.groomerId);
          const branch = store.branches.find((b) => b.id === selectedAppt.branchId);
          return (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <StatusChip status={selectedAppt.status} />
                <span className="font-display font-bold text-lg text-ink">{formatINR(selectedAppt.priceSnapshot)}</span>
              </div>

              <div className="surface-subtle rounded-xl p-3.5 text-xs space-y-2">
                <div className="flex justify-between"><span className="text-ink-muted">Owner</span><span className="font-semibold text-ink">{owner?.name} ({owner?.phone})</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Pet</span><span className="font-semibold text-ink">{pet?.name} ({pet?.species} • {pet?.breed})</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Groomer</span><span className="font-semibold text-ink">{groomer?.name}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Branch</span><span className="font-semibold text-ink">{branch?.name}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Slot</span><span className="font-semibold text-ink">{formatDateTimeDisplay(selectedAppt.startTime)} ({selectedAppt.durationMinutes} min)</span></div>
              </div>

              {pet?.documentedRestrictions && (
                <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs">
                  <div className="font-semibold text-amber-900 dark:text-amber-200">Handling Restrictions</div>
                  <p className="text-amber-800 dark:text-amber-300 mt-0.5">{pet.documentedRestrictions}</p>
                </div>
              )}

              {selectedAppt.notes && (
                <div className="text-xs">
                  <span className="font-semibold text-ink">Booking Notes: </span>
                  <span className="text-ink-secondary">{selectedAppt.notes}</span>
                </div>
              )}

              {/* Workflow Actions */}
              {canEdit && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-ink uppercase tracking-wider">Workflow Stage Actions</div>
                  <div className="flex flex-wrap gap-2">
                    {selectedAppt.status === 'scheduled' && (
                      <Button size="sm" variant="primary" onClick={() => handleTransition(selectedAppt, 'checked_in')}>
                        <CheckCircle2 className="w-4 h-4" /> Check In Pet
                      </Button>
                    )}
                    {selectedAppt.status === 'checked_in' && (
                      <Button size="sm" variant="primary" onClick={() => handleTransition(selectedAppt, 'in_progress')}>
                        <Play className="w-4 h-4" /> Start Grooming
                      </Button>
                    )}
                    {selectedAppt.status === 'in_progress' && (
                      <Button size="sm" variant="mint" onClick={() => handleTransition(selectedAppt, 'ready')}>
                        <PackageCheck className="w-4 h-4" /> Mark Ready for Pickup
                      </Button>
                    )}
                    {selectedAppt.status === 'ready' && (
                      <Button size="sm" variant="mint" onClick={() => handleTransition(selectedAppt, 'collected')}>
                        <CheckCircle2 className="w-4 h-4" /> Mark Collected
                      </Button>
                    )}
                    {['scheduled', 'checked_in', 'in_progress'].includes(selectedAppt.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleTransition(selectedAppt, 'cancelled', 'Cancelled from appointment drawer')}
                      >
                        <XCircle className="w-4 h-4 text-rose-500" /> Cancel Slot
                      </Button>
                    )}
                    {selectedAppt.status === 'cancelled' && (
                      <Button size="sm" variant="secondary" onClick={() => handleTransition(selectedAppt, 'scheduled')}>
                        Re-open as Scheduled
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Linked Records */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="text-xs font-bold text-ink uppercase tracking-wider">Connected Records</div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate(`/grooming-notes?appointmentId=${selectedAppt.id}`)}
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    {selectedAppt.groomingNoteId ? 'Open Grooming Note' : 'Create Grooming Note'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      selectedAppt.invoiceId
                        ? navigate(`/billing?invoice=${selectedAppt.invoiceId}`)
                        : navigate(`/billing?new=1&appointmentId=${selectedAppt.id}`)
                    }
                  >
                    <ReceiptIndianRupee className="w-4 h-4" />
                    {selectedAppt.invoiceId ? 'View Linked Invoice' : 'Generate Invoice'}
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}
      </Drawer>

      {/* Book Appointment Modal */}
      <Modal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        title="Book Grooming Appointment"
        subtitle="Overlapping staff slots are automatically blocked."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setBookingOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitBooking}>Confirm Slot</Button>
          </>
        }
      >
        <form onSubmit={submitBooking} className="space-y-4">
          {formError && (
            <div className="rounded-xl p-3 bg-rose-50 dark:bg-rose-900/25 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Pet Profile" required>
              <select value={form.petId} onChange={(e) => setForm({ ...form, petId: e.target.value })} className={selectCls}>
                <option value="">Select pet…</option>
                {store.pets.filter((p) => !p.archived).map((p) => {
                  const owner = store.customers.find((c) => c.id === p.customerId);
                  return <option key={p.id} value={p.id}>{p.name} ({p.species}) — {owner?.name}</option>;
                })}
              </select>
            </FormField>
            <FormField label="Branch" required>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className={selectCls}>
                {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Service Package" required>
              <select value={form.servicePackageId} onChange={(e) => setForm({ ...form, servicePackageId: e.target.value })} className={selectCls}>
                <option value="">Select package…</option>
                {store.packages.filter((p) => p.active && !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.durationMinutes} min • {formatINR(p.price)})</option>
                ))}
              </select>
            </FormField>
            <FormField label="Assign Groomer" required>
              <select value={form.groomerId} onChange={(e) => setForm({ ...form, groomerId: e.target.value })} className={selectCls}>
                <option value="">Select groomer…</option>
                {store.staff.filter((s) => s.role === 'groomer' && s.active).map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Date" required>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Start Time" required>
              <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          {selectedPkg && (
            <div className="surface-subtle rounded-xl p-3 flex items-center justify-between text-xs">
              <div>
                <span className="font-semibold text-ink">{selectedPkg.name}</span>
                <span className="text-ink-muted"> • {selectedPkg.durationMinutes} minutes</span>
                {selectedPetForBooking && !selectedPkg.speciesEligibility.includes(selectedPetForBooking.species) && (
                  <div className="text-amber-600 font-semibold mt-0.5">
                    Note: Package is listed for {selectedPkg.speciesEligibility.join(', ')}.
                  </div>
                )}
              </div>
              <span className="font-display font-bold text-sm text-lavender-700 dark:text-lavender-300">
                {formatINR(selectedPkg.price)}
              </span>
            </div>
          )}
          <FormField label="Notes">
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} placeholder="Customer requests, trim notes…" />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
