import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, Mail, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { mapAuthErrorMessage, sendPasswordReset } from '@/src/services/auth/authService';
import type { DefaultSimulationMode } from '@/src/types';

export function SettingsPage() {
  const { user, profile, refreshDisplayName, logout } = useAuth();
  const { settings, updateSettings, pushToast } = useGhostGrid();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [defaultMode, setDefaultMode] = useState<DefaultSimulationMode>('Interactive');
  const [autoAnalyze, setAutoAnalyze] = useState(false);
  const [verboseCommands, setVerboseCommands] = useState(true);
  const [notifyHighRisk, setNotifyHighRisk] = useState(true);
  const [notifySessions, setNotifySessions] = useState(true);
  const [notifyReports, setNotifyReports] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (!settings) return;
    setDefaultMode(settings.defaultSimulationMode);
    setAutoAnalyze(settings.autoAnalyzeHighRisk);
    setVerboseCommands(settings.recordVerboseCommands);
    setNotifyHighRisk(settings.notifyHighRisk);
    setNotifySessions(settings.notifySessions);
    setNotifyReports(settings.notifyReports);
  }, [settings]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    if (!displayName.trim()) {
      pushToast({ kind: 'warning', title: 'Display name cannot be empty' });
      return;
    }
    setSavingProfile(true);
    try {
      await refreshDisplayName(displayName.trim());
      pushToast({ kind: 'success', title: 'Profile updated' });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      await updateSettings({
        defaultSimulationMode: defaultMode,
        autoAnalyzeHighRisk: autoAnalyze,
        recordVerboseCommands: verboseCommands,
        notifyHighRisk,
        notifySessions,
        notifyReports,
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email || sendingReset) return;
    setSendingReset(true);
    try {
      await sendPasswordReset(user.email);
      pushToast({
        kind: 'success',
        title: 'Password reset sent',
        description: `Check ${user.email} for reset instructions.`,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Reset failed',
        description: mapAuthErrorMessage(err),
      });
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-[#E7EDF5]">Settings</h1>
        <p className="text-xs text-[#8996A8] mt-0.5">
          Manage your analyst profile, simulation preferences, notification alerts, and account security.
        </p>
      </div>

      {/* Profile Section */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#E7EDF5]">Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="set-name" className="block text-xs text-[#8996A8]">
              Display name
            </label>
            <input
              id="set-name"
              type="text"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5] focus:outline-none focus:border-[#20C997]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-[#8996A8]">Account email</label>
            <input
              type="email"
              readOnly
              value={profile?.email || user?.email || ''}
              className="w-full px-3 py-2 text-sm bg-[#0B0F16]/60 border border-[#263345] rounded-md text-[#657386] cursor-not-allowed"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#20C997] hover:bg-[#1bb587] disabled:opacity-50 text-[#0B0F16] rounded-md cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          {savingProfile ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      {/* Simulation & Notification Preferences */}
      <form
        onSubmit={handleSavePreferences}
        className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-5"
      >
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Simulation Preferences</h2>
          <div className="max-w-xs space-y-1.5">
            <label htmlFor="set-mode" className="block text-xs text-[#8996A8]">
              Default session mode
            </label>
            <select
              id="set-mode"
              value={defaultMode}
              onChange={(e) => setDefaultMode(e.target.value as DefaultSimulationMode)}
              className="w-full px-3 py-2 text-xs bg-[#0B0F16] border border-[#263345] rounded-md text-[#E7EDF5]"
            >
              <option value="Interactive">Interactive</option>
              <option value="Guided Demo">Guided Demo</option>
              <option value="Automated">Automated</option>
            </select>
          </div>
          <div className="space-y-2.5 pt-1">
            {[
              {
                label: 'Record verbose low-severity commands (ls, pwd, help)',
                checked: verboseCommands,
                set: setVerboseCommands,
              },
              {
                label: 'Prefer automatic threat analysis after high-risk sessions',
                checked: autoAnalyze,
                set: setAutoAnalyze,
              },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-3 text-xs text-[#E7EDF5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="rounded border-[#263345] bg-[#0B0F16] accent-[#20C997]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-[#263345] pt-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Notification Preferences</h2>
          <div className="space-y-2.5">
            {[
              { label: 'High-risk & critical event alerts', checked: notifyHighRisk, set: setNotifyHighRisk },
              { label: 'New session & containment alerts', checked: notifySessions, set: setNotifySessions },
              { label: 'Completed analysis report alerts', checked: notifyReports, set: setNotifyReports },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-3 text-xs text-[#E7EDF5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="rounded border-[#263345] bg-[#0B0F16] accent-[#20C997]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPrefs}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#3B82F6] hover:bg-[#2563eb] disabled:opacity-50 text-white rounded-md cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          {savingPrefs ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      {/* Account Controls */}
      <div className="bg-[#151E2B] border border-[#263345] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#20C997]" />
          <h2 className="text-sm font-semibold text-[#E7EDF5]">Account</h2>
        </div>
        <p className="text-xs text-[#8996A8]">
          Workspace ID: <span className="font-mono text-[#E7EDF5]">{user?.uid}</span> · Role:{' '}
          <span className="text-[#E7EDF5]">Analyst</span>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={sendingReset}
            onClick={() => void handlePasswordReset()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1B2635] hover:bg-[#263345] border border-[#263345] text-[#E7EDF5] rounded-md cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            {sendingReset ? 'Sending...' : 'Send Password Reset Email'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#EF6464]/10 hover:bg-[#EF6464]/20 border border-[#EF6464]/35 text-[#EF6464] rounded-md cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
