import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Crown,
  Download,
  FolderPlus,
  Gavel,
  GitBranch,
  Heart,
  Layers,
  Package,
  Palette,
  PawPrint,
  Pencil,
  ScrollText,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  Wand2,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { DEFAULT_APP_PRESENTATION } from '../../data/defaultWorld';
import { exportWorldToZip, importWorldFromZip } from '../../db/exportImport';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore, type ActiveRealm } from '../../store/useGameStore';
import type { AppFontFamily } from '../../types';
import { CurrencyIcon } from '../common/CurrencyBadge';
import { IconDisplay } from '../media/MediaDisplay';

const FONT_STACK_MAP: Record<AppFontFamily, string> = {
  inter: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  cinzel: '"Palatino Linotype", "Book Antiqua", Georgia, serif',
  mono: 'ui-monospace, "Cascadia Code", "Fira Code", Consolas, monospace',
  rounded: '"Trebuchet MS", "Segoe UI", ui-rounded, system-ui, sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  hidden?: boolean;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    worldsList,
    activeWorld,
    activeRealm,
    activeSubTab,
    setRealm,
    setSubTab,
    switchWorld,
    createNewWorld,
    importLoadedWorld,
    switchProfile,
    createProfile,
    updateProfileMeta,
    deleteProfile,
  } = useGameStore();

  const importRef = useRef<HTMLInputElement>(null);
  const [newWorldModal, setNewWorldModal] = useState(false);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldSample, setNewWorldSample] = useState(false);

  const [profileModal, setProfileModal] = useState<'none' | 'create' | 'manage'>('none');
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileColor, setNewProfileColor] = useState('#a855f7');
  const [cloneEcoOnCreate, setCloneEcoOnCreate] = useState(true);

  const presentation = {
    ...DEFAULT_APP_PRESENTATION,
    ...(activeWorld?.settings.presentation ?? {}),
  };

  useEffect(() => {
    if (!activeWorld) return;
    const root = document.documentElement;
    root.style.setProperty('--app-bg', presentation.windowBgColor);
    root.style.setProperty('--app-surface', presentation.surfaceColor);
    root.style.setProperty('--app-header', presentation.headerColor);
    root.style.setProperty('--app-border', presentation.borderColor);
    root.style.setProperty('--app-text', presentation.textColor);
    root.style.setProperty('--app-accent', presentation.primaryAccentColor);
    root.style.setProperty('--app-accent-2', presentation.secondaryAccentColor);
    root.style.setProperty('--app-font', FONT_STACK_MAP[presentation.fontFamily] ?? FONT_STACK_MAP.inter);
    root.style.setProperty(
      '--app-heading-font',
      FONT_STACK_MAP[presentation.headingFontFamily] ?? FONT_STACK_MAP.inter,
    );
    document.title = presentation.appName || 'Card Maker';
  }, [
    activeWorld,
    presentation.windowBgColor,
    presentation.surfaceColor,
    presentation.headerColor,
    presentation.borderColor,
    presentation.textColor,
    presentation.primaryAccentColor,
    presentation.secondaryAccentColor,
    presentation.fontFamily,
    presentation.headingFontFamily,
    presentation.appName,
  ]);

  if (!activeWorld) return null;
  const t = activeWorld.settings.featureToggles;
  const activeProfile = getActiveProfile(activeWorld);
  const totalUnopenedPacks = Object.values(activeProfile.packInventory).reduce((s, q) => s + q, 0);

  const realmTabs: Array<{ id: ActiveRealm; label: string; tip: string; accent: string; icon: LucideIcon }> = [
    {
      id: 'studio',
      label: 'Studio',
      tip: 'Design cards, companions, equipment, and box sets',
      accent: 'text-amber-300 border-amber-400 bg-amber-500/15',
      icon: Wand2,
    },
    {
      id: 'tcg',
      label: 'TCG Mode',
      tip: 'Open packs, trade, collect binders, build decks, and battle',
      accent: 'text-sky-300 border-sky-400 bg-sky-500/15',
      icon: Swords,
    },
    {
      id: 'ecosystem',
      label: 'Life Mode',
      tip: 'Manage characters, lineages, bosses, factions, and tournaments',
      accent: 'text-emerald-300 border-emerald-400 bg-emerald-500/15',
      icon: Users,
    },
    {
      id: 'settings',
      label: 'Settings',
      tip: 'Configure features, rules, economy, appearance, and backups',
      accent: 'text-purple-300 border-purple-400 bg-purple-500/15',
      icon: Settings,
    },
  ];

  const navByRealm: Record<ActiveRealm, NavItem[]> = {
    studio: [
      { id: 'cards', label: 'Cards', icon: Layers },
      { id: 'pets', label: 'Companions', icon: PawPrint, hidden: !t.pets },
      { id: 'equipment', label: 'Equipment', icon: Shield, hidden: !t.equipment },
      { id: 'instants', label: 'Instants', icon: Zap, hidden: t.instants === false },
      { id: 'synergies', label: 'Synergies', icon: Sparkles },
      { id: 'box_sets', label: 'Box Sets', icon: Box },
    ],
    tcg: [
      { id: 'packs_design', label: 'Packs', icon: Package },
      { id: 'box_sets', label: 'Box Sets', icon: Box },
      { id: 'packs_open', label: 'Open', icon: Sparkles },
      { id: 'auction_house', label: 'Market', icon: Gavel },
      { id: 'collection', label: 'Binders', icon: BookOpen },
      { id: 'sets_tracker', label: 'Sets', icon: Trophy, hidden: !t.sets },
      { id: 'decks', label: 'Decks', icon: Layers },
      { id: 'rulesets', label: 'Rulesets', icon: ScrollText },
      { id: 'arena', label: 'Arena', icon: Swords },
      { id: 'career', label: 'Career', icon: Trophy },
    ],
    ecosystem: [
      { id: 'roster', label: 'Roster', icon: Heart },
      { id: 'free_battle', label: 'Free Battle', icon: Swords },
      { id: 'lineages', label: 'Lineages', icon: GitBranch, hidden: !t.ecosystemLineages },
      { id: 'bosses', label: 'Bosses', icon: Skull },
      { id: 'factions', label: 'Factions & Events', icon: Trophy },
      { id: 'memorial', label: 'Memorial', icon: ScrollText },
    ],
    settings: [
      { id: 'toggles', label: 'Features', icon: Settings },
      { id: 'rarities', label: 'Rarities', icon: Sparkles },
      { id: 'stats', label: 'Stats & Elements', icon: Swords },
      { id: 'identity', label: 'Classes & Traits', icon: Users },
      { id: 'statuses', label: 'Statuses', icon: Wand2 },
      { id: 'sets_leveling', label: 'Sets & Leveling', icon: Trophy },
      { id: 'economy', label: 'Economy', icon: Shield },
      { id: 'world_taxonomies', label: 'Slots & Tiers', icon: Layers },
      { id: 'appearance', label: 'Appearance', icon: Palette },
      { id: 'worlds', label: 'Worlds & Backup', icon: Download },
    ],
  };

  const handleExport = async () => {
    const blob = await exportWorldToZip(activeWorld);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeWorld.name.replace(/[^a-z0-9-_]+/gi, '_')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await importWorldFromZip(file);
      await importLoadedWorld(imported);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to import ZIP archive.');
    }
  };

  const sidebarItems = navByRealm[activeRealm].filter((i) => !i.hidden);

  return (
    <div data-app-shell="true" className="min-h-screen flex flex-col bg-[#0b0e17] text-slate-100">
      {/* Top Global Header */}
      <header className="border-b border-slate-800/90 bg-[#101523]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + World Switcher */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-950 font-black shadow-md overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${presentation.primaryAccentColor}, ${presentation.secondaryAccentColor})`,
                }}
              >
                <IconDisplay
                  icon={presentation.appIcon ?? { kind: 'lucide', value: 'Sparkles' }}
                  size={17}
                  color="#0f172a"
                />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight leading-none app-heading">
                  {presentation.appName || 'Card Maker'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {presentation.appSubtitle || 'Custom TCG & Life Sim'}
                </div>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-800 mx-1 hidden sm:block" />

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Active World"
                value={activeWorld.id}
                onChange={(e) => void switchWorld(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-100 max-w-[220px]"
              >
                {worldsList.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setNewWorldName('');
                  setNewWorldModal(true);
                }}
                title="Create New World"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                <FolderPlus size={15} />
              </button>

              <button
                type="button"
                onClick={() => void handleExport()}
                title="Export World & Images (.zip)"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                <Download size={15} />
              </button>

              <input
                ref={importRef}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => void handleImport(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                title="Import World (.zip)"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                <Upload size={15} />
              </button>
            </div>

            <div className="h-6 w-px bg-slate-800 mx-0.5 hidden sm:block" />

            {/* Player Profile Switcher */}
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                style={{ backgroundColor: activeProfile.avatarColor }}
              />
              <select
                aria-label="Active Player Profile"
                value={activeProfile.id}
                onChange={(e) => switchProfile(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 max-w-[150px]"
              >
                {activeWorld.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setNewProfileName(`Player ${activeWorld.profiles.length + 1}`);
                  setProfileModal('create');
                }}
                title="Create Player Profile (for 2P or Solo Account)"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300"
              >
                <UserPlus size={14} />
              </button>
              <button
                type="button"
                onClick={() => setProfileModal('manage')}
                title="Manage Player Profiles"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
              >
                <Pencil size={13} />
              </button>
            </div>
          </div>

          {/* 4 Realm Switcher Tabs */}
          <nav className="flex items-center gap-1.5 flex-wrap">
            {realmTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeRealm === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  title={tab.tip}
                  onClick={() => setRealm(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition inline-flex items-center gap-1.5 ${
                    isActive
                      ? tab.accent
                      : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <Icon size={14} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Persistent TCG Mode Currency, Packs & Champions Strip */}
        {activeRealm === 'tcg' && (
          <div className="px-4 py-1.5 border-t border-slate-800/80 bg-[#0d1220] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: activeProfile.avatarColor }}
                />
                {activeProfile.name}:
              </span>

              {t.currencies &&
                activeWorld.settings.currencies.map((cur) => {
                  const bal = activeProfile.currencies[cur.id] ?? 0;
                  return (
                    <div
                      key={cur.id}
                      className="px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700/80 inline-flex items-center gap-1.5 font-semibold"
                      style={{ borderColor: `${cur.color}55` }}
                      title={cur.name}
                    >
                      <CurrencyIcon currency={cur} size={12} />
                      <span style={{ color: cur.color }}>{bal}</span>
                      {cur.iconDisplayMode !== 'icon_only' && (
                        <span className="text-[10px] text-slate-400">{cur.name}</span>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5">
                <Package size={12} />
                {t.sandboxFreeMode ? 'Sandbox Unlimited Packs' : `${totalUnopenedPacks} Unopened Packs`}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-900 border border-amber-500/30 text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1.5">
                <Crown size={12} />
                {activeProfile.championCharacterIds.length}/{activeProfile.unlockedChampionSlots} Champions
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Main Workspace: Sidebar + View Content */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-slate-800/80 bg-[#0f1422] p-3 flex md:flex-col gap-1 overflow-x-auto">
          <div className="hidden md:block px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {activeRealm === 'studio'
              ? 'Studio'
              : activeRealm === 'tcg'
                ? 'TCG Mode'
                : activeRealm === 'ecosystem'
                  ? 'Life Mode'
                  : 'Settings'}
          </div>
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 whitespace-nowrap transition ${
                  active
                    ? 'bg-slate-800 text-white border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/70'
                }`}
              >
                <Icon size={15} className={active ? 'text-amber-400' : 'text-slate-500'} />
                {item.label}
              </button>
            );
          })}

          {/* Realm Isolation Reminder Pill */}
          <div className="hidden md:block mt-auto pt-4 border-t border-slate-800/80 px-2 text-[11px] text-slate-500 leading-relaxed">
            {activeRealm === 'ecosystem' && (
              <span>
                <strong className="text-emerald-400">Life Mode:</strong> Full manual control. Life events never alter your TCG collection.
              </span>
            )}
            {activeRealm === 'tcg' && (
              <span>
                <strong className="text-sky-400">TCG Mode:</strong> Earn currencies, packs, and cards from battles or Champions, then build decks &amp; binders.
              </span>
            )}
            {activeRealm === 'studio' && (
              <span>
                <strong className="text-amber-400">Studio:</strong> Cards, Companions, Equipment, and Box Sets feed both modes.
              </span>
            )}
            {activeRealm === 'settings' && (
              <span>
                <strong className="text-purple-400">Settings:</strong> Customize mechanics, stats, economy, appearance, and backups.
              </span>
            )}
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto">{children}</main>
      </div>

      {/* Create New World Modal */}
      {newWorldModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">Create New Universe</h3>
            <div className="space-y-2">
              <label className="text-xs text-slate-300 block">Universe Name</label>
              <input
                type="text"
                placeholder="e.g. Astral Kingdoms"
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newWorldSample}
                onChange={(e) => setNewWorldSample(e.target.checked)}
              />
              Seed with Sample Universe content (cards, packs, rulesets &amp; lineages)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewWorldModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await createNewWorld(newWorldName.trim() || 'Custom Universe', newWorldSample);
                  setNewWorldModal(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950"
              >
                Create World
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Player Profile Modal */}
      {profileModal === 'create' && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-100">Create Player Profile</h3>
            <p className="text-xs text-slate-400">
              Each profile stores its own Currencies, Booster Pack Inventory, Collection Binders, Decks, Champions, and Living Ecosystem simulation — ideal for solo accounts or 2-Player Hotseat duels.
            </p>
            <div className="space-y-2">
              <label className="text-xs text-slate-300 block">Profile Name</label>
              <input
                type="text"
                placeholder="e.g. Player 2"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100"
              />
            </div>
            <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
              <span className="text-slate-300">Profile Badge Color</span>
              <input
                type="color"
                value={newProfileColor}
                onChange={(e) => setNewProfileColor(e.target.value)}
                className="w-8 h-7 rounded bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cloneEcoOnCreate}
                onChange={(e) => setCloneEcoOnCreate(e.target.checked)}
              />
              Copy current Living Ecosystem cast into this profile&apos;s starting world
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProfileModal('none')}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = createProfile(newProfileName.trim() || `Player ${activeWorld.profiles.length + 1}`, {
                    avatarColor: newProfileColor,
                    cloneEcosystem: cloneEcoOnCreate,
                  });
                  if (id) switchProfile(id);
                  setProfileModal('none');
                }}
                className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-bold text-slate-950"
              >
                Create &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Profiles Modal */}
      {profileModal === 'manage' && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg rounded-xl bg-[#131826] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-base font-bold text-slate-100">
                Player Profiles ({activeWorld.profiles.length})
              </h3>
              <button
                type="button"
                onClick={() => setProfileModal('none')}
                className="px-3 py-1 rounded bg-slate-800 text-xs text-slate-200"
              >
                Done
              </button>
            </div>
            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {activeWorld.profiles.map((prof) => {
                const isActive = prof.id === activeProfile.id;
                return (
                  <div
                    key={prof.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      isActive ? 'bg-sky-950/30 border-sky-500/50' : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                      <input
                        type="color"
                        value={prof.avatarColor}
                        onChange={(e) => updateProfileMeta(prof.id, { avatarColor: e.target.value })}
                        className="w-7 h-7 rounded bg-transparent cursor-pointer shrink-0"
                        title="Profile Color"
                      />
                      <input
                        type="text"
                        value={prof.name}
                        onChange={(e) => updateProfileMeta(prof.id, { name: e.target.value })}
                        className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">
                        {prof.decks.length} deck(s) • {prof.collection.length} unique
                      </span>
                      {!isActive ? (
                        <button
                          type="button"
                          onClick={() => switchProfile(prof.id)}
                          className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                        >
                          Switch
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                          Active
                        </span>
                      )}
                      {activeWorld.profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteProfile(prof.id)}
                          className="p-1.5 rounded bg-rose-950/60 text-rose-300 hover:bg-rose-900/70"
                          title="Delete Profile"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
