import { useState } from 'react';
import {
  Building2,
  ShieldCheck,
  Download,
  Upload,
  RotateCcw,
  History,
  Save,
  Sliders,
} from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { PERMISSIONS_MATRIX, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/permissions';
import { formatDateTimeDisplay } from '@/lib/utils';
import type { ModuleKey, UserRole } from '@/types';
import {
  Badge,
  Button,
  ConfirmDialog,
  FormField,
  inputCls,
  selectCls,
} from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

export function SettingsPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'data' | 'activity'>('profile');
  const [resetOpen, setResetOpen] = useState(false);

  const [profile, setProfile] = useState({ ...store.settings });

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    store.updateSettings(profile);
    showToast('Business settings saved', 'success', 'Printouts and calculations will use the updated profile.');
  };

  const handleBackupDownload = () => {
    const json = store.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leo-petcare-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup exported', 'info');
  };

  const handleRestoreUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = store.importBackupJson(String(reader.result ?? ''));
      if (!res.ok) {
        showToast(res.error ?? 'Restore failed', 'error');
        return;
      }
      setProfile({ ...usePetCareStore.getState().settings });
      showToast('Backup restored successfully', 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const modules: ModuleKey[] = [
    'dashboard',
    'customers',
    'appointments',
    'packages',
    'inventory',
    'billing',
    'groomingNotes',
    'reports',
    'settings',
  ];

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-1.5">
        {[
          { key: 'profile', label: 'Business Profile', icon: Sliders },
          { key: 'branches', label: 'Branches & Staff', icon: Building2 },
          { key: 'roles', label: 'Roles Matrix (Demo)', icon: ShieldCheck },
          { key: 'data', label: 'Backup & Reset', icon: Download },
          { key: 'activity', label: 'Activity Log', icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                active ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary hover:bg-lavender-50 dark:hover:bg-lavender-900/25'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form onSubmit={saveProfile} className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 className="font-display font-bold text-base text-ink">Business Profile &amp; Policies</h2>
              <p className="text-xs text-ink-muted">Changes affect printable invoices, alerts, and default tax calculations (demo config only).</p>
            </div>
            <Button size="sm" type="submit"><Save className="w-4 h-4" /> Save Changes</Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <FormField label="Product Name">
              <input value={profile.productName} onChange={(e) => setProfile({ ...profile, productName: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Company">
              <input value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Demo GSTIN">
              <input value={profile.gstinDemo} onChange={(e) => setProfile({ ...profile, gstinDemo: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Phone">
              <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Email">
              <input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Default GST %">
              <input type="number" min="0" max="28" value={profile.defaultTaxPercent} onChange={(e) => setProfile({ ...profile, defaultTaxPercent: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Expiry Alert Window (days)">
              <input type="number" min="1" value={profile.expiryAlertDays} onChange={(e) => setProfile({ ...profile, expiryAlertDays: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Overdue Pickup Grace (min)">
              <input type="number" min="0" value={profile.overdueGraceMinutes} onChange={(e) => setProfile({ ...profile, overdueGraceMinutes: Number(e.target.value) })} className={inputCls} />
            </FormField>
            <FormField label="Date Format">
              <select value={profile.dateFormat} onChange={(e) => setProfile({ ...profile, dateFormat: e.target.value as typeof profile.dateFormat })} className={selectCls}>
                <option value="dd MMM yyyy">dd MMM yyyy</option>
                <option value="dd/MM/yyyy">dd/MM/yyyy</option>
                <option value="yyyy-MM-dd">yyyy-MM-dd</option>
              </select>
            </FormField>
          </div>
          <FormField label="Registered Address">
            <input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} className={inputCls} />
          </FormField>
        </form>
      )}

      {tab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-ink">Branches</h3>
            {store.branches.map((b) => (
              <div key={b.id} className="surface-subtle rounded-xl p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">{b.name}</span>
                  <Badge tone={b.isMain ? 'lavender' : 'mint'}>{b.code}</Badge>
                </div>
                <div className="text-ink-secondary">{b.address}</div>
                <div className="text-ink-muted">{b.phone}</div>
              </div>
            ))}
          </div>
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-ink">Staff Directory</h3>
            <div className="divide-y divide-[var(--border-subtle)]">
              {store.staff.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-ink">{s.name}</div>
                    <div className="text-ink-muted">{s.code} • {s.specialty}</div>
                  </div>
                  <Badge tone="lavender">{ROLE_LABELS[s.role]}</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200">
            <strong>Demo Notice:</strong> Role-based permissions below are simulated frontend visibility &amp; action controls only — not production-grade security.
          </div>
          <div className="overflow-x-auto border border-line rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-subtle)] text-ink-muted border-b border-line">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Module</th>
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                    <th key={r} className="px-3.5 py-2.5 font-semibold">{ROLE_LABELS[r]}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {modules.map((mod) => (
                  <tr key={mod}>
                    <td className="px-3.5 py-2.5 font-semibold text-ink capitalize">{mod}</td>
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => {
                      const perms = PERMISSIONS_MATRIX[r][mod];
                      return (
                        <td key={r} className="px-3.5 py-2.5 text-ink-secondary">
                          {perms.length === 0 ? <span className="text-ink-muted">No access</span> : perms.join(', ')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <div key={r} className="surface-subtle rounded-xl p-3 text-xs">
                <div className="font-bold text-ink">{ROLE_LABELS[r]}</div>
                <p className="text-ink-muted mt-1 leading-snug">{ROLE_DESCRIPTIONS[r]}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-ink">Backup &amp; Restore (JSON)</h3>
            <p className="text-xs text-ink-secondary">
              Export the full browser database (schema v{store.schemaVersion}) or restore from a previously saved backup file.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" onClick={handleBackupDownload}>
                <Download className="w-4 h-4" /> Export JSON Backup
              </Button>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-line surface-card hover:bg-lavender-50 text-sm font-medium text-ink cursor-pointer">
                <Upload className="w-4 h-4" /> Restore Backup
                <input type="file" accept="application/json" onChange={handleRestoreUpload} className="sr-only" />
              </label>
            </div>
          </div>
          <div className="surface-card rounded-2xl p-5 space-y-3 border-rose-200 dark:border-rose-900/50">
            <h3 className="font-display font-bold text-base text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-ink-secondary">
              Restores the original fictional Tamil Nadu seed dataset and wipes any local edits made in this browser.
            </p>
            <div className="pt-2">
              <Button size="sm" variant="danger" onClick={() => setResetOpen(true)}>
                <RotateCcw className="w-4 h-4" /> Reset Demo Data
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Module</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {store.activityLog.slice(0, 60).map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 text-ink-muted whitespace-nowrap">{formatDateTimeDisplay(a.timestamp)}</td>
                    <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">{a.actor}</td>
                    <td className="px-4 py-2.5"><Badge tone="lavender">{a.module}</Badge></td>
                    <td className="px-4 py-2.5 text-ink-secondary">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        message="This will replace your current browser records with the original LEO PetCare fictional seed dataset. This action cannot be undone unless you downloaded a JSON backup first."
        confirmLabel="Yes, Reset Demo Data"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          store.resetDemoData();
          setProfile({ ...usePetCareStore.getState().settings });
          setResetOpen(false);
          showToast('Demo dataset restored', 'success');
        }}
      />
    </div>
  );
}
