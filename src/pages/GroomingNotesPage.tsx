import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  ClipboardCheck,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Search,
} from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { filterByBranch } from '@/store/selectors';
import { canAccess } from '@/lib/permissions';
import { formatDateTimeDisplay } from '@/lib/utils';
import type { GroomingNote, GroomingNoteConsumable } from '@/types';
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  Modal,
  StatusChip,
  inputCls,
  selectCls,
} from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

const DEFAULT_CHECKLIST = [
  'Pre-groom coat & mat check',
  'Bath & gentle rinse',
  'Blow dry & brush out',
  'Nail trim & paw balm',
  'Ear wipe & finishing check',
];

export function GroomingNotesPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = store.preferences.activeRole;
  const branchId = store.preferences.activeBranchId;

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroomingNote | null>(null);

  const [appointmentId, setAppointmentId] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [beforeNote, setBeforeNote] = useState('');
  const [afterNote, setAfterNote] = useState('');
  const [issueFlag, setIssueFlag] = useState(false);
  const [issueSummary, setIssueSummary] = useState('');
  const [checklist, setChecklist] = useState(
    DEFAULT_CHECKLIST.map((label, i) => ({ id: `ck_${i}`, label, done: false })),
  );
  const [consumables, setConsumables] = useState<GroomingNoteConsumable[]>([]);
  const [addProdId, setAddProdId] = useState('');

  const consumableProducts = useMemo(
    () => store.products.filter((p) => !p.archived && p.isConsumable),
    [store.products],
  );

  const openForAppointment = (aptId?: string, note?: GroomingNote) => {
    if (note) {
      setEditing(note);
      setAppointmentId(note.appointmentId);
      setAssignedStaffId(note.assignedStaffId);
      setBeforeNote(note.beforeNote);
      setAfterNote(note.afterNote);
      setIssueFlag(note.issueFlag);
      setIssueSummary(note.issueSummary ?? '');
      setChecklist(note.checklist);
      setConsumables(note.consumables);
    } else {
      const targetApt = store.appointments.find((a) => a.id === aptId) ?? store.appointments.find((a) => !a.archived && a.status !== 'cancelled');
      setEditing(null);
      setAppointmentId(targetApt?.id ?? '');
      setAssignedStaffId(targetApt?.groomerId ?? store.staff.find((s) => s.role === 'groomer')?.id ?? '');
      setBeforeNote('');
      setAfterNote('');
      setIssueFlag(false);
      setIssueSummary('');
      setChecklist(DEFAULT_CHECKLIST.map((label, i) => ({ id: `ck_${i}`, label, done: false })));
      const pkg = store.packages.find((p) => p.id === targetApt?.servicePackageId);
      setConsumables(
        (pkg?.suggestedConsumables ?? []).map((sc) => {
          const pr = store.products.find((p) => p.id === sc.productId);
          return {
            productId: sc.productId,
            productNameSnapshot: pr?.name ?? 'Consumable',
            qty: sc.qty,
            unit: pr?.unit ?? 'Unit',
          };
        }),
      );
    }
    setAddProdId(consumableProducts[0]?.id ?? '');
    setModalOpen(true);
  };

  useEffect(() => {
    const aptParam = searchParams.get('appointmentId');
    if (aptParam) {
      const existing = store.groomingNotes.find((g) => g.appointmentId === aptParam && !g.archived);
      openForAppointment(aptParam, existing);
      searchParams.delete('appointmentId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filterByBranch(store.groomingNotes, branchId)
      .filter((g) => !g.archived)
      .filter((g) => {
        if (!q) return true;
        const pet = store.pets.find((p) => p.id === g.petId);
        const apt = store.appointments.find((a) => a.id === g.appointmentId);
        return (
          g.refId.toLowerCase().includes(q) ||
          (pet?.name ?? '').toLowerCase().includes(q) ||
          (apt?.refId ?? '').toLowerCase().includes(q) ||
          g.beforeNote.toLowerCase().includes(q) ||
          g.afterNote.toLowerCase().includes(q)
        );
      });
  }, [store.groomingNotes, store.pets, store.appointments, branchId, search]);

  const addConsumableRow = () => {
    const prod = store.products.find((p) => p.id === addProdId);
    if (!prod) return;
    if (consumables.some((c) => c.productId === prod.id)) {
      setConsumables((prev) =>
        prev.map((c) => (c.productId === prod.id ? { ...c, qty: c.qty + 1 } : c)),
      );
    } else {
      setConsumables((prev) => [
        ...prev,
        { productId: prod.id, productNameSnapshot: prod.name, qty: 1, unit: prod.unit },
      ]);
    }
  };

  const handleSave = (complete: boolean) => {
    const apt = store.appointments.find((a) => a.id === appointmentId);
    if (!apt) {
      showToast('Select a valid appointment', 'error');
      return;
    }
    const res = store.saveGroomingNote({
      id: editing?.id,
      appointmentId: apt.id,
      petId: apt.petId,
      branchId: apt.branchId,
      assignedStaffId,
      checklist,
      beforeNote: beforeNote.trim(),
      afterNote: afterNote.trim(),
      consumables,
      issueFlag,
      issueSummary: issueFlag ? issueSummary.trim() : undefined,
      complete,
    });
    if (!res.ok) {
      showToast(res.error ?? 'Could not save note', 'error');
      return;
    }
    showToast(
      complete ? `${res.data?.refId} completed & consumables deducted` : `${res.data?.refId} saved as draft`,
      'success',
    );
    setModalOpen(false);
  };

  const canCreate = canAccess(role, 'groomingNotes', 'create');
  const canEdit = canAccess(role, 'groomingNotes', 'edit');

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search note ID, pet, appointment, observations…"
            className={`${inputCls} pl-9 py-1.5`}
          />
        </div>
        {canCreate && (
          <Button size="sm" onClick={() => openForAppointment()}>
            <Plus className="w-4 h-4" /> New Grooming Note
          </Button>
        )}
      </div>

      <p className="text-xs text-ink-muted px-1">
        Observations are non-medical grooming records only. Completing a note automatically deducts listed consumables once from branch inventory.
      </p>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl">
          <EmptyState icon={ClipboardCheck} title="No grooming notes yet" description="Create a completion checklist linked to an appointment." />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((gn) => {
            const pet = store.pets.find((p) => p.id === gn.petId);
            const apt = store.appointments.find((a) => a.id === gn.appointmentId);
            const staff = store.staff.find((s) => s.id === gn.assignedStaffId);
            const doneCount = gn.checklist.filter((c) => c.done).length;
            return (
              <div key={gn.id} className="surface-card rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-lavender-600">{gn.refId}</span>
                      <StatusChip status={gn.status} />
                      {gn.issueFlag && <Badge tone="amber"><AlertCircle className="w-3 h-3" /> Observation Flag</Badge>}
                    </div>
                    <h3 className="font-display font-bold text-base text-ink mt-1">
                      {pet?.name ?? 'Pet'} <span className="text-xs font-normal text-ink-muted">• {apt?.refId}</span>
                    </h3>
                    <div className="text-[11px] text-ink-muted">
                      Assigned: {staff?.name ?? '—'} • {formatDateTimeDisplay(gn.updatedAt)}
                    </div>
                  </div>
                  {canEdit && (
                    <Button size="xs" variant="secondary" onClick={() => openForAppointment(gn.appointmentId, gn)}>
                      {gn.status === 'completed' ? 'View / Edit' : 'Continue'}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="surface-subtle rounded-xl p-2.5">
                    <div className="font-semibold text-ink mb-0.5">Before Groom</div>
                    <p className="text-ink-secondary line-clamp-2">{gn.beforeNote || '—'}</p>
                  </div>
                  <div className="surface-subtle rounded-xl p-2.5">
                    <div className="font-semibold text-ink mb-0.5">After Groom</div>
                    <p className="text-ink-secondary line-clamp-2">{gn.afterNote || '—'}</p>
                  </div>
                </div>

                {gn.issueFlag && gn.issueSummary && (
                  <div className="rounded-xl p-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                    <span className="font-semibold">Flagged observation:</span> {gn.issueSummary}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-xs">
                  <span className="text-ink-secondary font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-mint-500" />
                    Checklist: {doneCount}/{gn.checklist.length} done
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={gn.consumablesDeducted ? 'mint' : 'slate'}>
                      {gn.consumables.length} consumable{gn.consumables.length === 1 ? '' : 's'}
                      {gn.consumablesDeducted ? ' (deducted)' : ''}
                    </Badge>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Note Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Grooming Note — ${editing.refId}` : 'New Grooming Note & Consumables'}
        subtitle="Document observations without medical diagnosis."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="secondary" size="sm" onClick={() => handleSave(false)}>Save Draft</Button>
            {(!editing || editing.status !== 'completed') && (
              <Button variant="mint" size="sm" onClick={() => handleSave(true)}>Complete &amp; Deduct Stock</Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Appointment" required>
              <select value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)} className={selectCls} disabled={Boolean(editing)}>
                <option value="">Select appointment…</option>
                {store.appointments.filter((a) => !a.archived).map((a) => {
                  const pet = store.pets.find((p) => p.id === a.petId);
                  return <option key={a.id} value={a.id}>{a.refId} — {pet?.name} ({a.serviceNameSnapshot})</option>;
                })}
              </select>
            </FormField>
            <FormField label="Assigned Staff">
              <select value={assignedStaffId} onChange={(e) => setAssignedStaffId(e.target.value)} className={selectCls}>
                {store.staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
              </select>
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink-secondary">Completion Checklist</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {checklist.map((item) => (
                <label key={item.id} className="flex items-center gap-2 p-2 rounded-xl border border-line text-xs text-ink cursor-pointer hover:bg-lavender-50/50">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={(e) =>
                      setChecklist((prev) =>
                        prev.map((c) => (c.id === item.id ? { ...c, done: e.target.checked } : c)),
                      )
                    }
                    className="accent-mint-600 rounded"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Before-Groom Observation">
              <textarea rows={2} value={beforeNote} onChange={(e) => setBeforeNote(e.target.value)} className={inputCls} placeholder="Coat condition, tangles, mood…" />
            </FormField>
            <FormField label="After-Groom Observation">
              <textarea rows={2} value={afterNote} onChange={(e) => setAfterNote(e.target.value)} className={inputCls} placeholder="Finishing notes for owner…" />
            </FormField>
          </div>

          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input type="checkbox" checked={issueFlag} onChange={(e) => setIssueFlag(e.target.checked)} className="accent-amber-500 rounded" />
              Flag non-medical observation for owner notice
            </label>
            {issueFlag && (
              <input
                value={issueSummary}
                onChange={(e) => setIssueSummary(e.target.value)}
                className={inputCls}
                placeholder="e.g., Minor dry skin flaking observed — suggested owner monitor."
              />
            )}
          </div>

          {/* Consumables */}
          <div className="space-y-2 pt-2 border-t border-line">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink">Consumables Used</span>
              {editing?.consumablesDeducted && <Badge tone="mint">Already deducted once</Badge>}
            </div>
            <div className="flex gap-2">
              <select value={addProdId} onChange={(e) => setAddProdId(e.target.value)} className={`${selectCls} flex-1 py-1.5`}>
                {consumableProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>
                ))}
              </select>
              <Button size="sm" variant="secondary" onClick={addConsumableRow}>+ Add</Button>
            </div>
            {consumables.length > 0 && (
              <div className="space-y-1.5">
                {consumables.map((c) => (
                  <div key={c.productId} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--bg-subtle)] text-xs">
                    <span className="font-medium text-ink truncate">{c.productNameSnapshot}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="1"
                        disabled={Boolean(editing?.consumablesDeducted)}
                        value={c.qty}
                        onChange={(e) =>
                          setConsumables((prev) =>
                            prev.map((x) => (x.productId === c.productId ? { ...x, qty: Math.max(1, Number(e.target.value)) } : x)),
                          )
                        }
                        className="w-16 rounded-lg border border-line bg-[var(--bg-surface)] px-2 py-1 text-center text-xs"
                      />
                      <span className="text-ink-muted">{c.unit}</span>
                      {!editing?.consumablesDeducted && (
                        <button
                          type="button"
                          onClick={() => setConsumables((prev) => prev.filter((x) => x.productId !== c.productId))}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          aria-label="Remove consumable"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
