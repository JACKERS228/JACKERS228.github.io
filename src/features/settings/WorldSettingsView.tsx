import React, { useRef, useState } from 'react';
import { Award, ChevronDown, ChevronRight, Clock, Crown, Download, Package, Palette, Plus, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { CardBackRenderer } from '../../components/cards/CardBackRenderer';
import { CARD_BASE_DIMENSIONS, CardRenderer, clampCardScale } from '../../components/cards/CardRenderer';
import { CardStackWrapper } from '../../components/cards/CardStackWrapper';
import { CardTitleCard } from '../../components/cards/CardTitleCard';
import { CollapsibleSection } from '../../components/common/CollapsibleSection';
import { CurrencyIcon } from '../../components/common/CurrencyBadge';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { resolveIconDisplayMode, TaxonomyBadge } from '../../components/common/TaxonomyBadge';
import { makeDropHandlers, ReorderHandle, reorderList } from '../../components/common/ReorderHandle';
import { IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker, ImageRefPicker } from '../../components/media/MediaPicker';
import {
  DEFAULT_APP_PRESENTATION,
  DEFAULT_CARD_APPEARANCE,
  DEFAULT_CARD_BACK,
  DEFAULT_GRADING_CONFIG,
  DEFAULT_GRADING_TIERS,
} from '../../data/defaultWorld';
import { exportWorldToZip, importWorldFromZip } from '../../db/exportImport';
import { getActiveProfile } from '../../engine/profileEconomy';
import { useGameStore } from '../../store/useGameStore';
import type {
  AppFontFamily,
  AppPresentationConfig,
  CardAppearanceConfig,
  CardBackPattern,
  CharacterCard,
  FeatureToggles,
  FoilStyle,
  FrameTreatment,
  GradingConfig,
  GradingTierDef,
  IconDisplayMode,
  StatBattleRole,
  StatDisplayStyle,
  StatOverlayShape,
  StatPlacement,
  StatusBehavior,
  StatusPolarity,
  TraitCategory,
} from '../../types';
import { makeId } from '../../utils/id';

const BOTTOM_STYLE_OPTIONS: Array<{ id: StatDisplayStyle; label: string }> = [
  { id: 'rounded_box', label: 'Rounded Box' },
  { id: 'box', label: 'Sharp Box' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'pill', label: 'Pill' },
  { id: 'diamond', label: 'Gem Frame' },
  { id: 'minimal', label: 'Minimal' },
];

const CARD_BACK_PATTERNS: Array<{ id: CardBackPattern; label: string }> = [
  { id: 'ornate', label: 'Ornate Crest' },
  { id: 'geometric', label: 'Geometric Diamond' },
  { id: 'starfield', label: 'Cosmic Starfield' },
  { id: 'minimal', label: 'Minimal Glow' },
  { id: 'none', label: 'Solid / Image Only' },
];

const IconDisplayModeSelect: React.FC<{
  value?: IconDisplayMode;
  replaceTextWithIcon?: boolean;
  defaultMode?: IconDisplayMode;
  onChange: (mode: IconDisplayMode) => void;
  title?: string;
}> = ({ value, replaceTextWithIcon, defaultMode = 'both', onChange, title }) => (
  <select
    value={resolveIconDisplayMode(value, replaceTextWithIcon, defaultMode)}
    onChange={(e) => onChange(e.target.value as IconDisplayMode)}
    title={title ?? 'Choose whether to show Icon + Label, Icon Only, or Label Only'}
    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px] text-slate-200 shrink-0"
  >
    <option value="both">Icon + Label</option>
    <option value="icon_only">Icon Only</option>
    <option value="label_only">Label Only</option>
  </select>
);

const IconLabelColorPickers: React.FC<{
  baseColor: string;
  iconColor?: string;
  labelColor?: string;
  onChange: (patch: { iconColor?: string; labelColor?: string }) => void;
}> = ({ baseColor, iconColor, labelColor, onChange }) => (
  <div className="inline-flex items-center gap-2 shrink-0 text-[10px] text-slate-400">
    <label className="inline-flex items-center gap-1" title="Custom Icon Color">
      <span>Icon</span>
      <input
        type="color"
        value={iconColor || baseColor}
        onChange={(e) => onChange({ iconColor: e.target.value })}
        className="w-6 h-6 rounded bg-transparent cursor-pointer"
      />
    </label>
    <label className="inline-flex items-center gap-1" title="Custom Label Color">
      <span>Label</span>
      <input
        type="color"
        value={labelColor || baseColor}
        onChange={(e) => onChange({ labelColor: e.target.value })}
        className="w-6 h-6 rounded bg-transparent cursor-pointer"
      />
    </label>
    {(iconColor || labelColor) && (
      <button
        type="button"
        onClick={() => onChange({ iconColor: undefined, labelColor: undefined })}
        title="Reset icon & label colors to base color"
        className="text-[10px] text-slate-400 hover:text-slate-200 px-1 py-0.5 rounded bg-slate-800/80 border border-slate-700"
      >
        Reset
      </button>
    )}
  </div>
);

const APPEARANCE_PRESETS: Array<{ name: string; swatch: string[]; config: Partial<AppPresentationConfig> }> = [
  {
    name: 'Midnight Gold',
    swatch: ['#0b0e17', '#131826', '#f59e0b', '#38bdf8'],
    config: {
      windowBgColor: '#0b0e17',
      surfaceColor: '#131826',
      headerColor: '#101523',
      borderColor: '#1e293b',
      primaryAccentColor: '#f59e0b',
      secondaryAccentColor: '#38bdf8',
      textColor: '#e2e8f0',
    },
  },
  {
    name: 'Obsidian Frost',
    swatch: ['#060d18', '#0e1b2d', '#38bdf8', '#a5f3fc'],
    config: {
      windowBgColor: '#060d18',
      surfaceColor: '#0e1b2d',
      headerColor: '#0a1524',
      borderColor: '#1e3a5f',
      primaryAccentColor: '#38bdf8',
      secondaryAccentColor: '#818cf8',
      textColor: '#f1f5f9',
    },
  },
  {
    name: 'Crimson Forge',
    swatch: ['#13080c', '#201017', '#fb7185', '#f59e0b'],
    config: {
      windowBgColor: '#13080c',
      surfaceColor: '#201017',
      headerColor: '#1a0c12',
      borderColor: '#4c1d2e',
      primaryAccentColor: '#fb7185',
      secondaryAccentColor: '#f59e0b',
      textColor: '#ffe4e6',
    },
  },
  {
    name: 'Emerald Grove',
    swatch: ['#07120e', '#0f211a', '#34d399', '#fbbf24'],
    config: {
      windowBgColor: '#07120e',
      surfaceColor: '#0f211a',
      headerColor: '#0b1a14',
      borderColor: '#1d4032',
      primaryAccentColor: '#34d399',
      secondaryAccentColor: '#fbbf24',
      textColor: '#ecfdf5',
    },
  },
  {
    name: 'Royal Amethyst',
    swatch: ['#0d0917', '#181129', '#c084fc', '#f472b6'],
    config: {
      windowBgColor: '#0d0917',
      surfaceColor: '#181129',
      headerColor: '#130d21',
      borderColor: '#3b2663',
      primaryAccentColor: '#c084fc',
      secondaryAccentColor: '#f472b6',
      textColor: '#f3e8ff',
    },
  },
  {
    name: 'Slate Steel',
    swatch: ['#111318', '#1b1f27', '#60a5fa', '#cbd5e1'],
    config: {
      windowBgColor: '#111318',
      surfaceColor: '#1b1f27',
      headerColor: '#161920',
      borderColor: '#334155',
      primaryAccentColor: '#60a5fa',
      secondaryAccentColor: '#38bdf8',
      textColor: '#f8fafc',
    },
  },
];

const FONT_OPTIONS: Array<{ id: AppFontFamily; label: string }> = [
  { id: 'inter', label: 'Inter / Modern Sans' },
  { id: 'rounded', label: 'Soft Rounded' },
  { id: 'serif', label: 'Classic Serif' },
  { id: 'cinzel', label: 'Fantasy Display Serif' },
  { id: 'mono', label: 'Monospace Terminal' },
  { id: 'system', label: 'System UI' },
];

const TOGGLE_GROUPS: Array<{
  title: string;
  items: Array<{ key: keyof FeatureToggles; label: string; desc: string }>;
}> = [
  {
    title: 'Core Card Systems',
    items: [
      { key: 'rarities', label: 'Rarities', desc: 'Enable rarity tiers, card border colors, foil shaders, and pack drop weights.' },
      { key: 'variations', label: 'Variations / Foils / Alt Art', desc: 'Enable collectible variations with custom art overrides and optional stat bonuses.' },
      { key: 'evolutions', label: 'Evolutions / Upgrade Chains', desc: 'Allow cards to evolve from earlier stages in Studio and Battle.' },
      { key: 'stats', label: 'Custom Stats', desc: 'Show and evaluate custom card stats (HP, ATK, DEF, SPD, or your own).' },
      { key: 'elements', label: 'Elements', desc: 'Assign elemental affinities with custom icons.' },
      { key: 'elementAdvantage', label: 'Elemental Advantage Matrix', desc: 'Apply custom damage multipliers between elements in battles.' },
      { key: 'classes', label: 'Classes', desc: 'Assign classes/archetypes to cards and bosses.' },
      { key: 'races', label: 'Races / Lineages', desc: 'Assign races with optional lifespans.' },
      { key: 'personalityTraits', label: 'Personality Traits', desc: 'Attach customizable traits to cards and characters.' },
      { key: 'abilities', label: 'Battle Abilities', desc: 'Enable no-code trigger/effect abilities on cards, companions, equipment, and bosses.' },
      { key: 'statuses', label: 'Custom Status Effects', desc: 'Enable customizable buffs/debuffs in battle.' },
    ],
  },
  {
    title: 'Companions, Sets & Economy',
    items: [
      { key: 'pets', label: 'Companions System', desc: 'Enable Companions as Ecosystem allies/bonds and/or standalone TCG cards.' },
      { key: 'equipment', label: 'Equipment System', desc: 'Enable Equipment gear for Ecosystem characters and/or standalone TCG cards.' },
      { key: 'instants', label: 'Instants (Spells & Traps)', desc: 'Enable Immediate Spell and Hidden Trap Instant cards across Studio, Packs, Market, and Battles.' },
      { key: 'sets', label: 'Sets / Series', desc: 'Organize cards into collectible Sets and track set completion in TCG Mode.' },
      { key: 'currencies', label: 'Currencies & Pack Shop', desc: 'Enable customizable currencies displayed in TCG Mode to buy Booster Packs and unlock Champion slots.' },
      { key: 'sandboxFreeMode', label: 'Sandbox Free Mode', desc: 'Allow unlimited free Booster Pack opens, free Champion slot unlocks, and Direct Card Adds from Roster.' },
    ],
  },
  {
    title: 'Living Ecosystem Features',
    items: [
      { key: 'characterAge', label: 'Character Ages', desc: 'Display and edit character ages in the Living Ecosystem.' },
      { key: 'ecosystemLevels', label: 'Levels & Experience (XP)', desc: 'Ecosystem characters level up from battles/raids and gain scaled stats.' },
      { key: 'ecosystemLineages', label: 'Family Trees & Offspring', desc: 'Enable manual lineages, marriages, and offspring creation.' },
      { key: 'ecosystemPermadeath', label: 'Permadeath & Memorial Hall', desc: 'Allow characters to fall (when enabled per event or manually) and be resurrected.' },
      { key: 'ecosystemFactions', label: 'Factions & Guilds', desc: 'Enable Factions, diplomacy, and Faction Wars.' },
    ],
  },
  {
    title: 'Combat Visuals & Effects',
    items: [
      { key: 'battlers2D', label: '2D Battlers & Sprite Animations', desc: 'Show animated 2D battler sprites standing above unit stats in combat screens instead of card artwork frames.' },
      { key: 'abilityVisualEffects', label: 'Ability Casting & Attack FX', desc: 'Play custom particle beams/orbs/bolts or animated PNG effects when abilities trigger in combat. Off by default.' },
      { key: 'card3DTilt', label: '3D Cards', desc: 'Rotate and flip cards in 3D perspective. Off by default.' },
      { key: 'objects3D', label: '3D Objects', desc: 'Display Deck Boxes, Packs, and Box Sets as interactive 3D objects. Off by default.' },
    ],
  },
];

export const WorldSettingsView: React.FC = () => {
  const {
    activeWorld,
    activeSubTab,
    worldsList,
    updateSettings,
    renameActiveWorld,
    switchWorld,
    createNewWorld,
    deleteWorld,
    importLoadedWorld,
    adjustProfileCurrency,
    addProfilePacks,
  } = useGameStore();
  const importRef = useRef<HTMLInputElement>(null);
  const [worldNameDraft, setWorldNameDraft] = useState(activeWorld?.name ?? '');
  const [worldDescDraft, setWorldDescDraft] = useState(activeWorld?.description ?? '');
  const [expandedTraitId, setExpandedTraitId] = useState<string | null>(null);
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  const [expandedRaceId, setExpandedRaceId] = useState<string | null>(null);
  const [scalePreviewMode, setScalePreviewMode] = useState<'all' | 'collection' | 'binder' | 'studio' | 'inspector'>('all');

  if (!activeWorld) return null;
  const { settings } = activeWorld;
  const worldId = activeWorld.id;

  const setToggle = (key: keyof FeatureToggles, val: boolean) => {
    updateSettings((s) => ({
      ...s,
      featureToggles: { ...s.featureToggles, [key]: val },
    }));
  };

  if (activeSubTab === 'toggles') {
    return (
      <div className="max-w-5xl space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            Features
            <InfoTooltip text="Toggle any system on or off without deleting your existing world data." />
          </h2>
          <p className="text-xs text-slate-400">
            Turn mechanics on or off anytime. Disabled mechanics hide cleanly while preserving data.
          </p>
        </div>

        <div className="space-y-3">
          {TOGGLE_GROUPS.map((group) => (
            <CollapsibleSection
              key={group.title}
              title={group.title}
              badge={<span className="text-[10px] text-slate-400">({group.items.length})</span>}
            >
              <div className="grid sm:grid-cols-2 gap-3">
                {group.items.map((item) => {
                  const enabled = settings.featureToggles[item.key] ?? true;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start justify-between gap-3 p-3 rounded-lg border cursor-pointer transition ${
                        enabled
                          ? 'bg-slate-900/90 border-slate-700'
                          : 'bg-slate-950/50 border-slate-800/70 opacity-70'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => setToggle(item.key, e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-amber-500"
                      />
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>
          ))}
        </div>
      </div>
    );
  }

  if (activeSubTab === 'appearance') {
    const p = { ...DEFAULT_APP_PRESENTATION, ...(settings.presentation ?? {}) };
    const patchPresentation = (patch: Partial<AppPresentationConfig>) =>
      updateSettings((s) => ({
        ...s,
        presentation: {
          ...DEFAULT_APP_PRESENTATION,
          ...(s.presentation ?? {}),
          ...patch,
        },
      }));

    const colorFields: Array<{
      key: keyof Pick<
        AppPresentationConfig,
        | 'windowBgColor'
        | 'surfaceColor'
        | 'headerColor'
        | 'borderColor'
        | 'primaryAccentColor'
        | 'secondaryAccentColor'
        | 'textColor'
      >;
      label: string;
      tip: string;
    }> = [
      { key: 'windowBgColor', label: 'Window Background', tip: 'Main viewport backdrop color.' },
      { key: 'surfaceColor', label: 'Card / Panel Surface', tip: 'Background color for panels, cards, and modals.' },
      { key: 'headerColor', label: 'Header & Sidebar', tip: 'Top bar and left navigation background color.' },
      { key: 'borderColor', label: 'Borders & Dividers', tip: 'Outline color used around panels and sections.' },
      { key: 'primaryAccentColor', label: 'Primary Accent', tip: 'Brand badge gradient start and primary highlight color.' },
      { key: 'secondaryAccentColor', label: 'Secondary Accent', tip: 'Brand gradient end and secondary highlight color.' },
      { key: 'textColor', label: 'Base Text Color', tip: 'Default body and heading text color.' },
    ];

    return (
      <div className="max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              <Palette size={20} className="text-purple-400" />
              Appearance
              <InfoTooltip text="Customize the app title, icon, window palette, surface colors, and fonts for this world." />
            </h2>
            <p className="text-xs text-slate-400">
              Personalize window colors, accents, fonts, icon, name, and subtitle. Changes apply immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => updateSettings((s) => ({ ...s, presentation: { ...DEFAULT_APP_PRESENTATION } }))}
            title="Restore default colors, fonts, and branding"
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <RotateCcw size={13} /> Reset Defaults
          </button>
        </div>

        {/* Presets */}
        <section className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
            Quick Theme Presets
            <InfoTooltip text="Apply a curated color palette in one click, then fine-tune individual colors below." />
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {APPEARANCE_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => patchPresentation(preset.config)}
                className="rounded-xl p-2.5 border border-slate-700/80 bg-slate-900/70 hover:border-amber-400/70 text-left space-y-2 transition"
              >
                <div className="flex items-center gap-1">
                  {preset.swatch.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3.5 flex-1 rounded-sm border border-white/10"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div className="text-[11px] font-semibold text-slate-200 truncate">{preset.name}</div>
              </button>
            ))}
          </div>
        </section>

        {/* App Branding */}
        <section className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
            App Name, Subtitle &amp; Icon
            <InfoTooltip text="Displayed in the top-left header and browser tab title." />
          </h3>

          <div
            className="rounded-xl p-3 border flex items-center gap-3"
            style={{
              backgroundColor: p.headerColor,
              borderColor: p.borderColor,
              color: p.textColor,
            }}
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shadow overflow-hidden shrink-0"
              style={{
                background: `linear-gradient(135deg, ${p.primaryAccentColor}, ${p.secondaryAccentColor})`,
              }}
            >
              <IconDisplay icon={p.appIcon ?? { kind: 'lucide', value: 'Sparkles' }} size={18} color="#0f172a" />
            </div>
            <div>
              <div className="text-sm font-bold leading-none app-heading">{p.appName || 'Card Maker'}</div>
              <div className="text-[11px] opacity-70 mt-0.5">{p.appSubtitle || 'Custom TCG & Life Sim'}</div>
            </div>
            <span className="ml-auto text-[10px] uppercase tracking-wider opacity-60">Live Preview</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                App Name
                <InfoTooltip text="Main title shown in the top bar and browser window tab." />
              </label>
              <input
                type="text"
                value={p.appName}
                onChange={(e) => patchPresentation({ appName: e.target.value })}
                placeholder="Card Maker"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                App Subtitle
                <InfoTooltip text="Short tagline shown under the App Name." />
              </label>
              <input
                type="text"
                value={p.appSubtitle}
                onChange={(e) => patchPresentation({ appSubtitle: e.target.value })}
                placeholder="Custom TCG & Life Sim"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <IconRefPicker
            worldId={worldId}
            label="App Icon"
            value={p.appIcon}
            onChange={(icon) => patchPresentation({ appIcon: icon })}
          />
        </section>

        {/* Window & Accent Colors */}
        <section className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
            Window, Surface &amp; Accent Colors
            <InfoTooltip text="Customize colors across windows, navigation bars, borders, and accents." />
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {colorFields.map((cf) => (
              <div key={cf.key} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-200 flex items-center gap-1">
                  {cf.label}
                  <InfoTooltip text={cf.tip} />
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={p[cf.key]}
                    onChange={(e) => patchPresentation({ [cf.key]: e.target.value })}
                    className="w-10 h-8 rounded bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={p[cf.key]}
                    onChange={(e) => patchPresentation({ [cf.key]: e.target.value })}
                    className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Fonts */}
        <section className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
            Typography
            <InfoTooltip text="Choose distinct font families for body text and headings." />
          </h3>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                Body Font
                <InfoTooltip text="Used for labels, descriptions, lists, and inputs." />
              </label>
              <select
                value={p.fontFamily}
                onChange={(e) => patchPresentation({ fontFamily: e.target.value as AppFontFamily })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 flex items-center gap-1 mb-1">
                Heading Font
                <InfoTooltip text="Used for section titles, headers, and the App Name." />
              </label>
              <select
                value={p.headingFontFamily}
                onChange={(e) => patchPresentation({ headingFontFamily: e.target.value as AppFontFamily })}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Card Presentation & Custom Card Back */}
        {(() => {
          const cardApp: CardAppearanceConfig = {
            ...DEFAULT_CARD_APPEARANCE,
            ...(settings.cardAppearance ?? {}),
            universalCardBack: {
              ...DEFAULT_CARD_BACK,
              ...(settings.cardAppearance?.universalCardBack ?? {}),
            },
            cardTypeIcons: {
              ...DEFAULT_CARD_APPEARANCE.cardTypeIcons,
              ...(settings.cardAppearance?.cardTypeIcons ?? {}),
            },
          };

          const patchCardApp = (patch: Partial<CardAppearanceConfig>) =>
            updateSettings((s) => ({
              ...s,
              cardAppearance: {
                ...cardApp,
                ...patch,
              },
            }));

          const uBack = cardApp.universalCardBack;
          const activeCardScale = clampCardScale(cardApp.cardScale);
          const scalePct = Math.round(activeCardScale * 100);
          const previewCard: CharacterCard = activeWorld.studio.cards[0] ?? {
            id: 'preview_card_sample',
            name: 'Astral Vanguard Captain',
            subtitle: 'Sample Preview Card',
            lore: 'Displays how cards scale across binders, collection grids, pack openings, arena boards, and editors.',
            rarityId: settings.rarities[Math.min(2, settings.rarities.length - 1)]?.id ?? settings.rarities[0]?.id ?? 'rar_rare',
            elementId: settings.elements[0]?.id,
            classId: settings.classes[0]?.id,
            raceId: settings.races[0]?.id,
            setId: settings.sets[0]?.id,
            traitIds: [],
            stats: Object.fromEntries(settings.stats.map((st) => [st.id, st.defaultValue])),
            playCosts: { [activeWorld.tcg.rulesets[0]?.resources[0]?.id ?? 'res_mana']: 3 },
            variationArtOverrides: {},
            evolutionStage: 1,
            abilities: [
              {
                id: 'ab_preview',
                name: 'Radiant Strike',
                description: 'Deal 4 damage to a target enemy.',
                trigger: 'on_play',
                resourceCosts: {},
                cooldownTurns: 0,
                condition: { kind: 'always', value: '' },
                effects: [],
              },
            ],
            tags: [],
            createdAt: 0,
          };
          const previewRar = settings.rarities.find((r) => r.id === previewCard.rarityId);
          const previewRarColor = previewRar?.color ?? '#38bdf8';

          return (
            <CollapsibleSection
              title="Card Appearance, Scaling & Custom Card Back"
              subtitle="Adjust global card scale with live context previews, style bottom stat tiles, customize type icons, and design your card back."
            >

              {/* Global Card Display Scale & Circumstance Previews */}
              <div className="space-y-4 pb-4 border-b border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      Global Card Display Scale ({scalePct}%)
                      <InfoTooltip text="Scales card dimensions across Collection, Binders, Deck Builder, Pack Opener, Set Tracker, Auction House, Battle Arena, and Studio." />
                    </label>
                    <p className="text-[11px] text-slate-400">
                      Drag the slider to resize cards app-wide and inspect live previews for each display context below.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'Compact 80%', val: 0.8 },
                      { label: 'Default 100%', val: 1.0 },
                      { label: 'Large 115%', val: 1.15 },
                      { label: 'XL 130%', val: 1.3 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => patchCardApp({ cardScale: preset.val })}
                        className={`px-2 py-1 rounded-md border text-[10px] font-bold transition ${
                          Math.abs(activeCardScale - preset.val) < 0.01
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    {activeCardScale !== 1 && (
                      <button
                        type="button"
                        onClick={() => patchCardApp({ cardScale: 1 })}
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-slate-200 inline-flex items-center gap-1"
                        title="Reset card scale to 100%"
                      >
                        <RotateCcw size={10} /> Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-semibold text-slate-400 w-10">70%</span>
                    <input
                      type="range"
                      data-card-scale-slider="true"
                      aria-label="Global Card Display Scale"
                      min={0.7}
                      max={1.4}
                      step={0.05}
                      value={activeCardScale}
                      onChange={(e) => patchCardApp({ cardScale: clampCardScale(Number(e.target.value)) })}
                      className="flex-1 accent-amber-500 cursor-pointer"
                    />
                    <span className="text-[11px] font-semibold text-slate-400 w-10 text-right">140%</span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-xs font-black text-amber-200 min-w-[56px] text-center">
                      {scalePct}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[10px] text-slate-400">
                    <span>
                      Collection / Deck / Arena (sm):{' '}
                      <strong className="text-slate-200">
                        {Math.round(CARD_BASE_DIMENSIONS.sm.widthPx * activeCardScale)}×
                        {Math.round(CARD_BASE_DIMENSIONS.sm.minHeightPx * activeCardScale)}px
                      </strong>
                    </span>
                    <span>
                      Studio / Pack Reveal (md):{' '}
                      <strong className="text-slate-200">
                        {Math.round(CARD_BASE_DIMENSIONS.md.widthPx * activeCardScale)}×
                        {Math.round(CARD_BASE_DIMENSIONS.md.minHeightPx * activeCardScale)}px
                      </strong>
                    </span>
                    <span>
                      Inspector / Editor (lg):{' '}
                      <strong className="text-slate-200">
                        {Math.round(CARD_BASE_DIMENSIONS.lg.widthPx * activeCardScale)}×
                        {Math.round(CARD_BASE_DIMENSIONS.lg.minHeightPx * activeCardScale)}px
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Circumstance Preview Tabs */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Live Circumstance Previews
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'all', label: 'All Side-by-Side' },
                          { id: 'collection', label: 'Collection / Deck / Arena' },
                          { id: 'binder', label: 'Binder Pocket' },
                          { id: 'studio', label: 'Pack Reveal / Studio' },
                          { id: 'inspector', label: 'Inspector / Editor' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setScalePreviewMode(tab.id)}
                          className={`px-2.5 py-1 rounded-md border text-[10px] font-semibold transition ${
                            scalePreviewMode === tab.id
                              ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    data-card-scale-previews="true"
                    className="rounded-xl bg-[#0b101b] border border-slate-800 p-4 overflow-x-auto"
                  >
                    <div className="flex items-start gap-6 min-w-max">
                      {(scalePreviewMode === 'all' || scalePreviewMode === 'collection') && (
                        <div className="flex flex-col items-center gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                            Collection / Deck / Arena (sm)
                          </div>
                          <div className="flex flex-col items-center gap-1.5">
                            <CardStackWrapper count={3} accentColor={previewRarColor}>
                              <CardRenderer
                                world={activeWorld}
                                kind="character"
                                entity={previewCard}
                                quantityBadge={3}
                                size="sm"
                                disable3D
                                showTitleCard={false}
                              />
                            </CardStackWrapper>
                            <CardTitleCard
                              name={previewCard.name}
                              color={previewRarColor}
                              rarityName={previewRar?.name}
                              size="sm"
                              scale={activeCardScale}
                            />
                          </div>
                        </div>
                      )}

                      {(scalePreviewMode === 'all' || scalePreviewMode === 'binder') && (
                        <div className="flex flex-col items-center gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                            Binder 3×3 Pocket (fill)
                          </div>
                          <div className="w-52 rounded-xl bg-slate-900/60 border border-slate-700/80 p-2 flex flex-col items-center gap-1.5">
                            <div
                              className="w-full rounded-xl bg-slate-950/90 border border-slate-700/80 p-2 flex items-stretch justify-center"
                              style={{ minHeight: `${Math.round(275 * activeCardScale)}px` }}
                            >
                              <CardRenderer
                                world={activeWorld}
                                kind="character"
                                entity={previewCard}
                                quantityBadge={2}
                                size="fill"
                                disable3D
                                showTitleCard={false}
                              />
                            </div>
                            <CardTitleCard
                              name={previewCard.name}
                              color={previewRarColor}
                              rarityName={previewRar?.name}
                              size="fill"
                              scale={activeCardScale}
                            />
                          </div>
                        </div>
                      )}

                      {(scalePreviewMode === 'all' || scalePreviewMode === 'studio') && (
                        <div className="flex flex-col items-center gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            Pack Reveal / Studio Gallery (md)
                          </div>
                          <CardRenderer
                            world={activeWorld}
                            kind="character"
                            entity={previewCard}
                            size="md"
                            disable3D
                          />
                        </div>
                      )}

                      {(scalePreviewMode === 'all' || scalePreviewMode === 'inspector') && (
                        <div className="flex flex-col items-center gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Inspector / Card Editor (lg)
                          </div>
                          <CardRenderer
                            world={activeWorld}
                            kind="character"
                            entity={previewCard}
                            size="lg"
                            disable3D
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Stat Style */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  Bottom Stat Display Shape
                  <InfoTooltip text="Controls whether stats at the bottom of cards render as boxes, rounded boxes, bubbles, pills, gem frames, or minimal." />
                </label>
                <div className="flex flex-wrap gap-2">
                  {BOTTOM_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchCardApp({ statBottomStyle: opt.id })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                        cardApp.statBottomStyle === opt.id
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card Type Header Icons */}
              <div className="space-y-2 border-t border-slate-800 pt-4">
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  Card Type Header Icons
                  <InfoTooltip text="Toggle or customize the icon shown beside a card's title (can also be overridden per card)." />
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    [
                      { key: 'character', label: 'Characters' },
                      { key: 'pet', label: 'Companions' },
                      { key: 'equipment', label: 'Equipment' },
                      { key: 'instant', label: 'Instants' },
                      { key: 'boss', label: 'Bosses' },
                    ] as const
                  ).map((row) => {
                    const cfg =
                      cardApp.cardTypeIcons[row.key] ??
                      DEFAULT_CARD_APPEARANCE.cardTypeIcons[row.key] ?? {
                        visible: true,
                        icon: { kind: 'lucide' as const, value: 'Zap' },
                      };
                    return (
                      <div key={row.key} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-200">{row.label}</span>
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cfg.visible}
                              onChange={(e) =>
                                patchCardApp({
                                  cardTypeIcons: {
                                    ...cardApp.cardTypeIcons,
                                    [row.key]: { ...cfg, visible: e.target.checked },
                                  },
                                })
                              }
                            />
                            Show
                          </label>
                        </div>
                        <IconRefPicker
                          worldId={worldId}
                          label=""
                          value={cfg.icon}
                          onChange={(icon) =>
                            patchCardApp({
                              cardTypeIcons: {
                                ...cardApp.cardTypeIcons,
                                [row.key]: { ...cfg, icon },
                              },
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Universal Card Back */}
              <div className="border-t border-slate-800 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      Custom Card Back
                      <InfoTooltip text="Used for face-down packs, decks, and hands. Enable Universal Override to force this back across every Set." />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Set-specific backs can be customized under Settings → Sets &amp; Leveling.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cardApp.universalCardBackOverride}
                      onChange={(e) => patchCardApp({ universalCardBackOverride: e.target.checked })}
                      className="accent-amber-500"
                    />
                    Universal Override (Override All Sets)
                  </label>
                </div>

                <div className="flex flex-col md:flex-row gap-5 items-start">
                  <div className="flex-1 w-full space-y-3 text-xs">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Pattern</span>
                        <select
                          value={uBack.pattern}
                          onChange={(e) =>
                            patchCardApp({
                              universalCardBack: { ...uBack, pattern: e.target.value as CardBackPattern },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                        >
                          {CARD_BACK_PATTERNS.map((pt) => (
                            <option key={pt.id} value={pt.id}>{pt.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Center Label (Optional)</span>
                        <input
                          type="text"
                          value={uBack.label ?? ''}
                          placeholder="e.g. AETHERIA"
                          onChange={(e) =>
                            patchCardApp({
                              universalCardBack: { ...uBack, label: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                        />
                      </label>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3 items-center">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Background Color</span>
                        <input
                          type="color"
                          value={uBack.backgroundColor}
                          onChange={(e) =>
                            patchCardApp({
                              universalCardBack: { ...uBack, backgroundColor: e.target.value },
                            })
                          }
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Accent / Trim Color</span>
                        <input
                          type="color"
                          value={uBack.accentColor}
                          onChange={(e) =>
                            patchCardApp({
                              universalCardBack: { ...uBack, accentColor: e.target.value },
                            })
                          }
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <IconRefPicker
                        worldId={worldId}
                        label="Emblem Icon"
                        value={uBack.centerIcon}
                        color={uBack.accentColor}
                        onChange={(centerIcon) =>
                          patchCardApp({ universalCardBack: { ...uBack, centerIcon } })
                        }
                      />
                    </div>

                    <ImageRefPicker
                      worldId={worldId}
                      label="Card Back Image"
                      value={uBack.image}
                      onChange={(image) =>
                        patchCardApp({ universalCardBack: { ...uBack, image } })
                      }
                      previewName="Card Back"
                      accentColor={uBack.accentColor}
                    />
                  </div>

                  <div className="shrink-0 mx-auto">
                    <div className="text-[10px] text-slate-400 text-center mb-1.5">Live Card Back Preview</div>
                    <CardBackRenderer world={activeWorld} backOverride={uBack} size="sm" />
                  </div>
                </div>
              </div>
            </CollapsibleSection>
          );
        })()}
      </div>
    );
  }

  if (activeSubTab === 'rarities') {
    return (
      <div className="max-w-5xl space-y-6">
        {/* Rarities (collapsible, clean non-crowded 2-row layout) */}
        <CollapsibleSection
          title={`Custom Rarities (${settings.rarities.length})`}
          subtitle="Define card tiers, colors, foil shaders, grading cost multipliers, icons, and booster pack weights."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  rarities: [
                    ...s.rarities,
                    {
                      id: makeId('rar'),
                      name: 'New Rarity',
                      color: '#ec4899',
                      foilStyle: 'shimmer',
                      defaultWeight: 10,
                      statMultiplier: 1.2,
                      gradingCostMultiplier: 1.5,
                      icon: { kind: 'lucide', value: 'Star' },
                      order: s.rarities.length + 1,
                    },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Rarity
            </button>
          }
        >
          <div className="space-y-3">
            {settings.rarities.map((rar, idx) => {
              const moveRarity = (from: number, to: number) =>
                updateSettings((s) => ({
                  ...s,
                  rarities: reorderList(s.rarities, from, to).map((r, i) => ({ ...r, order: i + 1 })),
                }));
              return (
                <div
                  key={rar.id}
                  {...makeDropHandlers('rarities', idx, moveRarity)}
                  className="bg-slate-900/70 p-3 rounded-xl border border-slate-800 space-y-2.5"
                >
                  {/* Row 1: Identity, Foil, Weight, Grading Multiplier & Delete */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ReorderHandle groupKey="rarities" index={idx} total={settings.rarities.length} onMove={moveRarity} />
                    <input
                      type="color"
                      title="Rarity Base Color"
                      value={rar.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.map((r, i) => (i === idx ? { ...r, color: e.target.value } : r)),
                        }))
                      }
                      className="w-8 h-7 rounded bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={rar.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)),
                        }))
                      }
                      className="w-36 sm:w-44 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100"
                    />
                    <select
                      value={rar.foilStyle}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.map((r, i) => (i === idx ? { ...r, foilStyle: e.target.value as FoilStyle } : r)),
                        }))
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
                    >
                      <option value="none">No Foil</option>
                      <option value="shimmer">Shimmer</option>
                      <option value="holo">Holo</option>
                      <option value="prismatic">Prismatic</option>
                      <option value="gold">Gold Sheen</option>
                      <option value="nebula">Cosmic Nebula</option>
                      <option value="ember">Inferno Ember</option>
                      <option value="frost">Glacial Frost</option>
                      <option value="void">Void Rift</option>
                      <option value="stained_glass">Stained Glass</option>
                      <option value="chromatic_pulse">Chromatic Pulse</option>
                    </select>
                    <label className="flex items-center gap-1 text-[11px] text-slate-400">
                      <span>Weight</span>
                      <input
                        type="number"
                        min={0}
                        value={rar.defaultWeight}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            rarities: s.rarities.map((r, i) => (i === idx ? { ...r, defaultWeight: Number(e.target.value) || 0 } : r)),
                          }))
                        }
                        className="w-16 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                      />
                    </label>
                    <label
                      className="flex items-center gap-1 text-[11px] text-slate-400"
                      title="Multiplier applied to Card Grading fees for this rarity"
                    >
                      <span>Grade Fee ×</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.25}
                        max={20}
                        value={rar.gradingCostMultiplier ?? 1}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            rarities: s.rarities.map((r, i) =>
                              i === idx
                                ? { ...r, gradingCostMultiplier: Math.max(0.25, Number(e.target.value) || 1) }
                                : r
                            ),
                          }))
                        }
                        className="w-16 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-amber-200"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={settings.rarities.length <= 1}
                      onClick={() =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.filter((_, i) => i !== idx),
                        }))
                      }
                      className="ml-auto p-1 text-rose-400 hover:text-rose-300 disabled:opacity-30"
                      title="Delete Rarity"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Row 2: Dedicated non-overlapping Icon, Icon/Label Colors, Display Mode & Live Preview */}
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800/80">
                    <div className="min-w-[180px]">
                      <IconRefPicker
                        worldId={worldId}
                        label=""
                        value={rar.icon}
                        color={rar.iconColor ?? rar.color}
                        onChange={(icon) =>
                          updateSettings((s) => ({
                            ...s,
                            rarities: s.rarities.map((r, i) => (i === idx ? { ...r, icon } : r)),
                          }))
                        }
                      />
                    </div>
                    <IconLabelColorPickers
                      baseColor={rar.color}
                      iconColor={rar.iconColor}
                      labelColor={rar.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
                        }))
                      }
                    />
                    <IconDisplayModeSelect
                      value={rar.iconDisplayMode}
                      replaceTextWithIcon={rar.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          rarities: s.rarities.map((r, i) =>
                            i === idx
                              ? { ...r, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : r
                          ),
                        }))
                      }
                      title="Display rarity as Icon + Label, Icon Only, or Label Only"
                    />
                    <span
                      className="ml-auto px-2 py-0.5 rounded text-[10px] font-bold uppercase border border-white/15"
                      style={{ backgroundColor: `${rar.color}99`, color: '#ffffff' }}
                    >
                      <TaxonomyBadge
                        icon={rar.icon}
                        label={rar.name}
                        iconDisplayMode={rar.iconDisplayMode}
                        replaceTextWithIcon={rar.replaceTextWithIcon}
                        color="#ffffff"
                        iconColor={rar.iconColor ?? '#ffffff'}
                        labelColor={rar.labelColor ?? '#ffffff'}
                        iconSize={10}
                      />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Variations */}
        <CollapsibleSection
          title={`Card Variations / Alt Arts (${settings.variations.length})`}
          subtitle="Define Foil, Alt Art, Shadow, Cyber, Relic, or Golden variations with pull odds and stat bonuses."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  variations: [
                    ...s.variations,
                    {
                      id: makeId('var'),
                      name: 'New Variant',
                      badgeText: 'VAR',
                      frameTreatment: 'foil',
                      pullChance: 5,
                      statBonusPct: 0,
                      color: '#38bdf8',
                    },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Variation
            </button>
          }
        >

          <div className="space-y-2">
            {settings.variations.map((v, idx) => {
              const moveVar = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, variations: reorderList(s.variations, from, to) }));
              return (
                <div
                  key={v.id}
                  {...makeDropHandlers('variations', idx, moveVar)}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-900/70 p-2.5 rounded-lg border border-slate-800"
                >
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <ReorderHandle groupKey="variations" index={idx} total={settings.variations.length} onMove={moveVar} />
                    <input
                      type="text"
                      value={v.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          variations: s.variations.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={v.badgeText}
                    placeholder="Badge"
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, badgeText: e.target.value } : x)),
                      }))
                    }
                    className="md:col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                  />
                  <select
                    value={v.frameTreatment}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, frameTreatment: e.target.value as FrameTreatment } : x)),
                      }))
                    }
                    className="md:col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                  >
                    <option value="standard">Standard</option>
                    <option value="foil">Holo Foil</option>
                    <option value="full-art">Prismatic</option>
                    <option value="gold">Gilded Gold</option>
                    <option value="dark">Dark Frame</option>
                    <option value="neon_cyber">Neon Cyber</option>
                    <option value="ancient_relic">Ancient Relic</option>
                    <option value="celestial_halo">Celestial Halo</option>
                    <option value="shadow_rift">Shadow Rift</option>
                    <option value="crystal_prism">Crystal Prism</option>
                  </select>
                <label className="md:col-span-2 flex items-center gap-1 text-[11px] text-slate-400">
                  Pull %
                  <input
                    type="number"
                    min={0}
                    value={v.pullChance}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, pullChance: Number(e.target.value) || 0 } : x)),
                      }))
                    }
                    className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  />
                </label>
                <label className="md:col-span-2 flex items-center gap-1 text-[11px] text-slate-400">
                  +Stat%
                  <input
                    type="number"
                    value={v.statBonusPct}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, statBonusPct: Number(e.target.value) || 0 } : x)),
                      }))
                    }
                    className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  />
                </label>
                <label className="md:col-span-1 flex items-center gap-1 text-[10px] font-semibold text-sky-300 cursor-pointer" title="Toggle Full-Bleed Artwork with auto-contrast readability scrim">
                  <input
                    type="checkbox"
                    checked={Boolean(v.isFullArt ?? v.frameTreatment === 'full-art')}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) =>
                          i === idx ? { ...x, isFullArt: e.target.checked } : x
                        ),
                      }))
                    }
                  />
                  Full Art
                </label>
                <div className="md:col-span-11 flex flex-wrap items-center gap-3 pt-1 border-t border-slate-800/70">
                  <IconRefPicker
                    worldId={worldId}
                    label="Variant Icon"
                    value={v.icon}
                    color={v.iconColor ?? v.color}
                    onChange={(icon) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, icon } : x)),
                      }))
                    }
                  />
                  <IconLabelColorPickers
                    baseColor={v.color}
                    iconColor={v.iconColor}
                    labelColor={v.labelColor}
                    onChange={(patch) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      }))
                    }
                  />
                  <IconDisplayModeSelect
                    value={v.iconDisplayMode}
                    replaceTextWithIcon={v.replaceTextWithIcon}
                    onChange={(iconDisplayMode) =>
                      updateSettings((s) => ({
                        ...s,
                        variations: s.variations.map((x, i) =>
                          i === idx
                            ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                            : x
                        ),
                      }))
                    }
                    title="Display variant badge as Icon + Label, Icon Only, or Label Only"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((s) => ({
                      ...s,
                      variations: s.variations.filter((_, i) => i !== idx),
                    }))
                  }
                  className="md:col-span-1 justify-self-end p-1 text-rose-400 hover:text-rose-300"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>
      </div>
    );
  }

  if (activeSubTab === 'stats') {
    const activeBottomStyle = settings.cardAppearance?.statBottomStyle ?? 'rounded_box';
    return (
      <div className="max-w-5xl space-y-6">
        {/* Custom Stats */}
        <CollapsibleSection
          title={`Custom Stats & Battle Roles (${settings.stats.length})`}
          subtitle="Add any stats, place them at the bottom, top header, or inside the art pane, and assign Battle Roles."
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700">
                <span>Bottom Shape:</span>
                <select
                  value={activeBottomStyle}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      cardAppearance: {
                        ...DEFAULT_CARD_APPEARANCE,
                        ...(s.cardAppearance ?? {}),
                        statBottomStyle: e.target.value as StatDisplayStyle,
                      },
                    }))
                  }
                  className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-xs"
                >
                  {BOTTOM_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSettings((s) => ({
                    ...s,
                    stats: [
                      ...s.stats,
                      {
                        id: makeId('stat'),
                        name: 'Arcana',
                        shortLabel: 'ARC',
                        color: '#a855f7',
                        min: 0,
                        max: 999,
                        defaultValue: 5,
                        battleRole: 'custom',
                      },
                    ],
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1"
              >
                <Plus size={14} /> Add Stat
              </button>
            </div>
          }
        >

          <div className="space-y-2.5">
            {settings.stats.map((st, idx) => {
              const moveStat = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, stats: reorderList(s.stats, from, to) }));
              const placement = st.cardPlacement ?? 'bottom';
              return (
                <div
                  key={st.id}
                  {...makeDropHandlers('stats', idx, moveStat)}
                  className="bg-slate-900/70 p-2.5 rounded-lg border border-slate-800 space-y-2"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <ReorderHandle groupKey="stats" index={idx} total={settings.stats.length} onMove={moveStat} />
                      <input
                        type="text"
                        value={st.name}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            stats: s.stats.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={st.shortLabel}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) => (i === idx ? { ...x, shortLabel: e.target.value } : x)),
                        }))
                      }
                      className="md:col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs uppercase"
                    />
                    <select
                      value={st.battleRole}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) => (i === idx ? { ...x, battleRole: e.target.value as StatBattleRole } : x)),
                        }))
                      }
                      className="md:col-span-3 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    >
                      <option value="health">Battle Role: Health (HP)</option>
                      <option value="attack">Battle Role: Attack (DMG)</option>
                      <option value="defense">Battle Role: Defense (Mitigation)</option>
                      <option value="speed">Battle Role: Speed (Initiative)</option>
                      <option value="custom">Battle Role: Custom / Scaling</option>
                    </select>
                    <label className="md:col-span-2 flex items-center gap-1 text-[11px] text-slate-400">
                      Default
                      <input
                        type="number"
                        value={st.defaultValue}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            stats: s.stats.map((x, i) => (i === idx ? { ...x, defaultValue: Number(e.target.value) || 0 } : x)),
                          }))
                        }
                        className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                      />
                    </label>
                    <input
                      type="color"
                      value={st.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="md:col-span-1 w-8 h-7 rounded bg-transparent cursor-pointer"
                    />
                    <button
                      type="button"
                      disabled={settings.stats.length <= 1}
                      onClick={() =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.filter((_, i) => i !== idx),
                        }))
                      }
                      className="md:col-span-1 justify-self-end p-1 text-rose-400 hover:text-rose-300 disabled:opacity-30"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Placement, Overlay Shape, Custom Icon & Replace Text */}
                  <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-slate-800/70 text-[11px]">
                    <label className="flex items-center gap-1.5 text-slate-300">
                      <span className="text-slate-400">Card Position:</span>
                      <select
                        value={placement}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            stats: s.stats.map((x, i) =>
                              i === idx ? { ...x, cardPlacement: e.target.value as StatPlacement } : x
                            ),
                          }))
                        }
                        className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs"
                      >
                        <option value="bottom">Bottom Grid / Centered</option>
                        <option value="top_header">Top Header Overlay</option>
                        <option value="image_pane">Art Image Pane Overlay</option>
                        <option value="side_left_top">Left Side (Top)</option>
                        <option value="side_right_top">Right Side (Top)</option>
                      </select>
                    </label>

                    {placement !== 'bottom' && (
                      <label className="flex items-center gap-1.5 text-slate-300">
                        <span className="text-slate-400">Overlay Shape:</span>
                        <select
                          value={st.overlayShape ?? 'capsule'}
                          onChange={(e) =>
                            updateSettings((s) => ({
                              ...s,
                              stats: s.stats.map((x, i) =>
                                i === idx ? { ...x, overlayShape: e.target.value as StatOverlayShape } : x
                              ),
                            }))
                          }
                          className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-xs"
                        >
                          <option value="capsule">Capsule</option>
                          <option value="box">Sharp Box</option>
                          <option value="rounded_box">Rounded Box</option>
                        </select>
                      </label>
                    )}

                    <IconRefPicker
                      worldId={worldId}
                      label=""
                      value={st.icon}
                      color={st.iconColor ?? st.color}
                      onChange={(icon) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) => (i === idx ? { ...x, icon } : x)),
                        }))
                      }
                    />

                    <IconLabelColorPickers
                      baseColor={st.color}
                      iconColor={st.iconColor}
                      labelColor={st.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                        }))
                      }
                    />

                    <IconDisplayModeSelect
                      value={st.iconDisplayMode}
                      replaceTextWithIcon={st.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          stats: s.stats.map((x, i) =>
                            i === idx
                              ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : x
                          ),
                        }))
                      }
                      title="Display stat as Icon + Label, Icon Only, or Label Only"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Elements & Advantage Matrix */}
        <CollapsibleSection
          title={`Custom Elements & Effectiveness Chart (${settings.elements.length})`}
          subtitle="Customize elements with Lucide, URL, or uploaded icons and set combat multipliers."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  elements: [
                    ...s.elements,
                    { id: makeId('elem'), name: 'Aether', color: '#38bdf8', icon: { kind: 'lucide', value: 'Sparkles' } },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Element
            </button>
          }
        >

          <div className="grid sm:grid-cols-2 gap-2.5">
            {settings.elements.map((el, idx) => {
              const moveEl = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, elements: reorderList(s.elements, from, to) }));
              return (
                <div
                  key={el.id}
                  {...makeDropHandlers('elements', idx, moveEl)}
                  className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <ReorderHandle groupKey="elements" index={idx} total={settings.elements.length} onMove={moveEl} />
                  <input
                    type="color"
                    value={el.color}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                      }))
                    }
                    className="w-7 h-7 rounded bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={el.name}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1 text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <IconRefPicker
                    worldId={worldId}
                    label=""
                    value={el.icon}
                    color={el.iconColor ?? el.color}
                    onChange={(icon) =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.map((x, i) => (i === idx ? { ...x, icon } : x)),
                      }))
                    }
                  />
                  <IconLabelColorPickers
                    baseColor={el.color}
                    iconColor={el.iconColor}
                    labelColor={el.labelColor}
                    onChange={(patch) =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      }))
                    }
                  />
                  <IconDisplayModeSelect
                    value={el.iconDisplayMode}
                    defaultMode="icon_only"
                    onChange={(iconDisplayMode) =>
                      updateSettings((s) => ({
                        ...s,
                        elements: s.elements.map((x, i) => (i === idx ? { ...x, iconDisplayMode } : x)),
                      }))
                    }
                    title="Display element badge on cards as Icon Only, Icon + Label, or Label Only"
                  />
                </div>
              </div>
              );
            })}
          </div>

          {settings.elements.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <div className="text-xs font-semibold text-slate-300 mb-2">
                Advantage Multiplier Matrix (Row Attacker vs Column Defender)
              </div>
              <table className="text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left text-slate-400">Atk \ Def</th>
                    {settings.elements.map((def) => (
                      <th key={def.id} className="p-1.5 text-center font-semibold" style={{ color: def.color }}>
                        {def.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {settings.elements.map((atk) => (
                    <tr key={atk.id} className="border-t border-slate-800">
                      <td className="p-1.5 font-semibold" style={{ color: atk.color }}>{atk.name}</td>
                      {settings.elements.map((def) => {
                        const val = settings.elementAdvantageMatrix[atk.id]?.[def.id] ?? 1;
                        return (
                          <td key={def.id} className="p-1">
                            <input
                              type="number"
                              step="0.25"
                              min={0.25}
                              max={4}
                              value={val}
                              onChange={(e) => {
                                const num = Number(e.target.value) || 1;
                                updateSettings((s) => ({
                                  ...s,
                                  elementAdvantageMatrix: {
                                    ...s.elementAdvantageMatrix,
                                    [atk.id]: {
                                      ...(s.elementAdvantageMatrix[atk.id] ?? {}),
                                      [def.id]: num,
                                    },
                                  },
                                }));
                              }}
                              className={`w-14 px-1.5 py-1 rounded text-center border text-xs ${
                                val > 1
                                  ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                                  : val < 1
                                    ? 'bg-rose-950/60 border-rose-600 text-rose-300'
                                    : 'bg-slate-950 border-slate-800 text-slate-300'
                              }`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CollapsibleSection>
      </div>
    );
  }

  if (activeSubTab === 'identity') {
    return (
      <div className="max-w-5xl space-y-6">
        {/* Classes */}
        <CollapsibleSection
          title={`Custom Classes (${settings.classes.length})`}
          subtitle="Define character classes, icons, colors, and shared Class Abilities."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  classes: [...s.classes, { id: makeId('cls'), name: 'New Class', color: '#38bdf8', description: '' }],
                }))
              }
              className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Class
            </button>
          }
        >
          <div className="space-y-2.5">
            {settings.classes.map((c, idx) => {
              const moveCls = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, classes: reorderList(s.classes, from, to) }));
              const isExpanded = expandedClassId === c.id;
              const abCount = c.abilities?.length ?? 0;
              return (
                <div
                  key={c.id}
                  {...makeDropHandlers('classes', idx, moveCls)}
                  className="bg-slate-900/70 p-2.5 rounded-lg border border-slate-800 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderHandle groupKey="classes" index={idx} total={settings.classes.length} onMove={moveCls} />
                    <input
                      type="color"
                      value={c.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="w-40 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={c.description}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 min-w-[140px] px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <IconRefPicker
                      worldId={worldId}
                      label=""
                      value={c.icon}
                      color={c.iconColor ?? c.color}
                      onChange={(icon) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) => (i === idx ? { ...x, icon } : x)),
                        }))
                      }
                    />
                    <IconLabelColorPickers
                      baseColor={c.color}
                      iconColor={c.iconColor}
                      labelColor={c.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                        }))
                      }
                    />
                    <IconDisplayModeSelect
                      value={c.iconDisplayMode}
                      replaceTextWithIcon={c.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          classes: s.classes.map((x, i) =>
                            i === idx
                              ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : x
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedClassId(isExpanded ? null : c.id)}
                      className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-[11px] font-semibold text-sky-200 inline-flex items-center gap-1"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <Sparkles size={11} /> Class Abilities ({abCount})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings((s) => ({ ...s, classes: s.classes.filter((_, i) => i !== idx) }))
                      }
                      className="p-1 text-rose-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2">
                      <div className="text-[11px] text-sky-300 font-semibold">
                        Shared Class Abilities (automatically shown on &amp; usable by every {c.name} card)
                      </div>
                      <AbilityBuilder
                        world={activeWorld}
                        abilities={c.abilities ?? []}
                        onChange={(abilities) =>
                          updateSettings((s) => ({
                            ...s,
                            classes: s.classes.map((x, i) => (i === idx ? { ...x, abilities } : x)),
                          }))
                        }
                        context="character"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Races (collapsible, with Race Abilities) */}
        <CollapsibleSection
          title={`Custom Races (${settings.races.length})`}
          subtitle="Define races, icons, colors, and shared Race Abilities granted to all members."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  races: [...s.races, { id: makeId('race'), name: 'New Race', color: '#34d399', description: '', defaultLifespan: 100 }],
                }))
              }
              className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Race
            </button>
          }
        >
          <div className="space-y-2.5">
            {settings.races.map((r, idx) => {
              const moveRace = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, races: reorderList(s.races, from, to) }));
              const isExpanded = expandedRaceId === r.id;
              const abCount = r.abilities?.length ?? 0;
              return (
                <div
                  key={r.id}
                  {...makeDropHandlers('races', idx, moveRace)}
                  className="bg-slate-900/70 p-2.5 rounded-lg border border-slate-800 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderHandle groupKey="races" index={idx} total={settings.races.length} onMove={moveRace} />
                    <input
                      type="color"
                      value={r.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="w-40 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={r.description}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 min-w-[140px] px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <IconRefPicker
                      worldId={worldId}
                      label=""
                      value={r.icon}
                      color={r.iconColor ?? r.color}
                      onChange={(icon) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) => (i === idx ? { ...x, icon } : x)),
                        }))
                      }
                    />
                    <IconLabelColorPickers
                      baseColor={r.color}
                      iconColor={r.iconColor}
                      labelColor={r.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                        }))
                      }
                    />
                    <IconDisplayModeSelect
                      value={r.iconDisplayMode}
                      replaceTextWithIcon={r.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          races: s.races.map((x, i) =>
                            i === idx
                              ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : x
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedRaceId(isExpanded ? null : r.id)}
                      className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <Sparkles size={11} /> Race Abilities ({abCount})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings((s) => ({ ...s, races: s.races.filter((_, i) => i !== idx) }))
                      }
                      className="p-1 text-rose-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-2">
                      <div className="text-[11px] text-emerald-300 font-semibold">
                        Shared Race Abilities (automatically shown on &amp; usable by every {r.name} card)
                      </div>
                      <AbilityBuilder
                        world={activeWorld}
                        abilities={r.abilities ?? []}
                        onChange={(abilities) =>
                          updateSettings((s) => ({
                            ...s,
                            races: s.races.map((x, i) => (i === idx ? { ...x, abilities } : x)),
                          }))
                        }
                        context="character"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Personality Traits */}
        <CollapsibleSection
          title={`Personality Traits (${settings.traits.length})`}
          subtitle="Define personality traits with icons, stat bonuses/penalties, and shared abilities."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  traits: [
                    ...s.traits,
                    { id: makeId('trait'), name: 'New Trait', color: '#a855f7', category: 'custom', description: '' },
                  ],
                }))
              }
              className="px-3 py-1 rounded-lg bg-purple-500/20 border border-purple-500/40 text-xs text-purple-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Trait
            </button>
          }
        >
          <div className="space-y-2.5">
            {settings.traits.map((tr, idx) => {
              const moveTrait = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, traits: reorderList(s.traits, from, to) }));
              const isExpanded = expandedTraitId === tr.id;
              const modCount = Object.values(tr.statModifiers ?? {}).filter((v) => v !== 0).length;
              const abCount = tr.abilities?.length ?? 0;

              return (
                <div
                  key={tr.id}
                  {...makeDropHandlers('traits', idx, moveTrait)}
                  className="bg-slate-900/70 p-2.5 rounded-lg border border-slate-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderHandle groupKey="traits" index={idx} total={settings.traits.length} onMove={moveTrait} />
                    <input
                      type="color"
                      value={tr.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="w-7 h-7 rounded bg-transparent"
                    />
                    <input
                      type="text"
                      value={tr.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="w-36 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <select
                      value={tr.category}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, category: e.target.value as TraitCategory } : x)),
                        }))
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    >
                      <option value="social">Social</option>
                      <option value="combat">Combat</option>
                      <option value="temperament">Temperament</option>
                      <option value="ambition">Ambition</option>
                      <option value="custom">Custom</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Description"
                      value={tr.description}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 min-w-[140px] px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                    <IconRefPicker
                      worldId={worldId}
                      label=""
                      value={tr.icon}
                      color={tr.iconColor ?? tr.color}
                      onChange={(icon) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, icon } : x)),
                        }))
                      }
                    />
                    <IconLabelColorPickers
                      baseColor={tr.color}
                      iconColor={tr.iconColor}
                      labelColor={tr.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                        }))
                      }
                    />
                    <IconDisplayModeSelect
                      value={tr.iconDisplayMode}
                      replaceTextWithIcon={tr.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          traits: s.traits.map((x, i) =>
                            i === idx
                              ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : x
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedTraitId(isExpanded ? null : tr.id)}
                      className="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-[11px] font-semibold text-purple-200 inline-flex items-center gap-1"
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <Sparkles size={11} /> Stats &amp; Abilities ({modCount + abCount})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings((s) => ({ ...s, traits: s.traits.filter((_, i) => i !== idx) }))
                      }
                      className="p-1 text-rose-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-3">
                      <div>
                        <div className="text-[11px] font-bold text-purple-300 mb-1.5">
                          Stat Bonuses &amp; Penalties (applies in Battle &amp; Ecosystem; deleting a stat removes it here automatically)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          {settings.stats.map((st) => (
                            <label key={st.id} className="p-2 rounded bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                              <span style={{ color: st.color }} className="font-bold">{st.shortLabel}</span>
                              <input
                                type="number"
                                value={tr.statModifiers?.[st.id] ?? 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateSettings((s) => ({
                                    ...s,
                                    traits: s.traits.map((x, i) => {
                                      if (i !== idx) return x;
                                      const nextMods = { ...(x.statModifiers ?? {}) };
                                      if (val === 0) delete nextMods[st.id];
                                      else nextMods[st.id] = val;
                                      return { ...x, statModifiers: nextMods };
                                    }),
                                  }));
                                }}
                                className="w-16 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-right font-bold"
                              />
                            </label>
                          ))}
                        </div>
                      </div>

                      <AbilityBuilder
                        world={activeWorld}
                        abilities={tr.abilities ?? []}
                        onChange={(abilities) =>
                          updateSettings((s) => ({
                            ...s,
                            traits: s.traits.map((x, i) => (i === idx ? { ...x, abilities } : x)),
                          }))
                        }
                        context="character"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CollapsibleSection>
      </div>
    );
  }

  if (activeSubTab === 'statuses') {
    const addBehavior = (statusIdx: number, type: StatusBehavior['type']) => {
      let beh: StatusBehavior;
      switch (type) {
        case 'damage_over_time':
          beh = { type: 'damage_over_time', amount: 2, isPercentMaxHp: false };
          break;
        case 'heal_over_time':
          beh = { type: 'heal_over_time', amount: 2, isPercentMaxHp: false };
          break;
        case 'shield_absorb':
          beh = { type: 'shield_absorb', amount: 5 };
          break;
        case 'prevent_action':
          beh = { type: 'prevent_action', blocksAttack: true, blocksAbility: true };
          break;
        case 'force_target':
          beh = { type: 'force_target' };
          break;
        case 'untargetable':
          beh = { type: 'untargetable' };
          break;
        case 'lifesteal_pct':
          beh = { type: 'lifesteal_pct', percent: 50 };
          break;
        case 'stat_modifier':
          beh = { type: 'stat_modifier', statId: settings.stats[0]?.id ?? 'stat_atk', amount: 2, isPercent: false };
          break;
        case 'damage_taken_mult':
          beh = { type: 'damage_taken_mult', multiplier: 1.5 };
          break;
        case 'resource_per_turn':
          beh = { type: 'resource_per_turn', resourceId: activeWorld.tcg.rulesets[0]?.resources[0]?.id ?? 'res_mana', amount: 1 };
          break;
      }
      updateSettings((s) => ({
        ...s,
        statuses: s.statuses.map((st, i) => (i === statusIdx ? { ...st, behaviors: [...st.behaviors, beh] } : st)),
      }));
    };

    return (
      <div className="max-w-5xl space-y-5">
        <CollapsibleSection
          title={`Custom Status Effects (${settings.statuses.length})`}
          subtitle="Design any status (Burn, Poison, Frostbite, Inspiration, etc.) with custom Lucide/URL/uploaded icons and real mechanical behaviors."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  statuses: [
                    ...s.statuses,
                    {
                      id: makeId('sts'),
                      name: 'New Status',
                      description: 'Custom battle status effect.',
                      color: '#38bdf8',
                      icon: { kind: 'lucide', value: 'Sparkles' },
                      polarity: 'buff',
                      stackable: false,
                      defaultDuration: 2,
                      behaviors: [{ type: 'stat_modifier', statId: s.stats[1]?.id ?? 'stat_atk', amount: 2, isPercent: false }],
                    },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Custom Status
            </button>
          }
        >
        <div className="space-y-4">
          {settings.statuses.map((st, sIdx) => {
            const moveStatus = (from: number, to: number) =>
              updateSettings((s) => ({ ...s, statuses: reorderList(s.statuses, from, to) }));
            return (
              <div
                key={st.id}
                {...makeDropHandlers('statuses', sIdx, moveStatus)}
                className="rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 flex items-center gap-2">
                    <ReorderHandle groupKey="statuses" index={sIdx} total={settings.statuses.length} onMove={moveStatus} />
                    <input
                      type="color"
                      title="Base Pill / Tint Color"
                      value={st.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={st.name}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold"
                    />
                  </div>

                  <select
                    value={st.polarity}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, polarity: e.target.value as StatusPolarity } : x)),
                      }))
                    }
                    className="md:col-span-2 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                  >
                    <option value="buff">Buff</option>
                    <option value="debuff">Debuff</option>
                    <option value="neutral">Neutral</option>
                  </select>

                  <label className="md:col-span-2 flex items-center gap-1 text-[11px] text-slate-300">
                    Duration
                    <input
                      type="number"
                      min={1}
                      value={st.defaultDuration}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, defaultDuration: Math.max(1, Number(e.target.value) || 1) } : x)),
                        }))
                      }
                      className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                  </label>

                  <label className="md:col-span-2 flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={st.stackable}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, stackable: e.target.checked } : x)),
                        }))
                      }
                    />
                    Stackable
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      updateSettings((s) => ({ ...s, statuses: s.statuses.filter((_, i) => i !== sIdx) }))
                    }
                    className="md:col-span-1 justify-self-end p-1 text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Dedicated non-overlapping row for Status Icon, Colors, Display Mode & Live Preview */}
                <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-slate-800/80">
                  <IconRefPicker
                    worldId={worldId}
                    label="Status Icon"
                    value={st.icon}
                    color={st.iconColor ?? st.color}
                    onChange={(icon) =>
                      updateSettings((s) => ({
                        ...s,
                        statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, icon } : x)),
                      }))
                    }
                  />
                  <IconLabelColorPickers
                    baseColor={st.color}
                    iconColor={st.iconColor}
                    labelColor={st.labelColor}
                    onChange={(patch) =>
                      updateSettings((s) => ({
                        ...s,
                        statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, ...patch } : x)),
                      }))
                    }
                  />
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span>Display:</span>
                    <IconDisplayModeSelect
                      value={st.iconDisplayMode}
                      replaceTextWithIcon={st.replaceTextWithIcon}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          statuses: s.statuses.map((x, i) =>
                            i === sIdx
                              ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                              : x
                          ),
                        }))
                      }
                      title="Display status in combat as Icon + Label, Icon Only, or Label Only"
                    />
                  </label>
                  <span
                    className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-semibold border border-white/15"
                    style={{ backgroundColor: `${st.color}25` }}
                    title="Live Combat Status Pill Preview"
                  >
                    <TaxonomyBadge
                      icon={st.icon}
                      label={st.name}
                      iconDisplayMode={st.iconDisplayMode}
                      replaceTextWithIcon={st.replaceTextWithIcon}
                      color={st.color}
                      iconColor={st.iconColor}
                      labelColor={st.labelColor}
                      iconSize={11}
                    />
                  </span>
                </div>

              <input
                type="text"
                placeholder="Description"
                value={st.description}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    statuses: s.statuses.map((x, i) => (i === sIdx ? { ...x, description: e.target.value } : x)),
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-xs text-slate-300"
              />

              {/* Behaviors */}
              <div className="space-y-1.5 pl-2 border-l-2 border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400">Mechanical Behaviors</span>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) addBehavior(sIdx, e.target.value as StatusBehavior['type']);
                    }}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-amber-300"
                  >
                    <option value="">+ Add Behavior...</option>
                    <option value="damage_over_time">Damage Over Time</option>
                    <option value="heal_over_time">Heal Over Time</option>
                    <option value="shield_absorb">Shield Absorb</option>
                    <option value="stat_modifier">Stat Modifier (+/-)</option>
                    <option value="prevent_action">Prevent Action (Stun)</option>
                    <option value="force_target">Force Target (Taunt)</option>
                    <option value="untargetable">Untargetable (Stealth)</option>
                    <option value="lifesteal_pct">Lifesteal %</option>
                    <option value="damage_taken_mult">Damage Taken Multiplier</option>
                    <option value="resource_per_turn">Resource Per Turn</option>
                  </select>
                </div>

                {st.behaviors.map((beh, bIdx) => {
                  const updateBeh = (nextBeh: StatusBehavior) =>
                    updateSettings((s) => ({
                      ...s,
                      statuses: s.statuses.map((x, i) =>
                        i === sIdx ? { ...x, behaviors: x.behaviors.map((b, j) => (j === bIdx ? nextBeh : b)) } : x
                      ),
                    }));

                  return (
                    <div key={bIdx} className="flex flex-wrap items-center gap-2 bg-slate-950/70 p-2 rounded border border-slate-800 text-xs">
                      <span className="font-semibold text-sky-300 uppercase text-[10px]">{beh.type.replace(/_/g, ' ')}</span>
                      {(beh.type === 'damage_over_time' || beh.type === 'heal_over_time') && (
                        <>
                          <input
                            type="number"
                            value={beh.amount}
                            onChange={(e) => updateBeh({ ...beh, amount: Number(e.target.value) || 0 })}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <input
                              type="checkbox"
                              checked={beh.isPercentMaxHp}
                              onChange={(e) => updateBeh({ ...beh, isPercentMaxHp: e.target.checked })}
                            />
                            % Max HP
                          </label>
                        </>
                      )}
                      {beh.type === 'shield_absorb' && (
                        <input
                          type="number"
                          value={beh.amount}
                          onChange={(e) => updateBeh({ ...beh, amount: Number(e.target.value) || 0 })}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                        />
                      )}
                      {beh.type === 'lifesteal_pct' && (
                        <label className="inline-flex items-center gap-1 text-[11px]">
                          <input
                            type="number"
                            value={beh.percent}
                            onChange={(e) => updateBeh({ ...beh, percent: Number(e.target.value) || 0 })}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                          />%
                        </label>
                      )}
                      {beh.type === 'damage_taken_mult' && (
                        <input
                          type="number"
                          step="0.1"
                          value={beh.multiplier}
                          onChange={(e) => updateBeh({ ...beh, multiplier: Number(e.target.value) || 1 })}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                        />
                      )}
                      {beh.type === 'stat_modifier' && (
                        <>
                          <select
                            value={beh.statId}
                            onChange={(e) => updateBeh({ ...beh, statId: e.target.value })}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                          >
                            {settings.stats.map((stat) => (
                              <option key={stat.id} value={stat.id}>{stat.name}</option>
                            ))}
                          </select>
                          <input
                            type="number"
                            value={beh.amount}
                            onChange={(e) => updateBeh({ ...beh, amount: Number(e.target.value) || 0 })}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <input
                              type="checkbox"
                              checked={beh.isPercent}
                              onChange={(e) => updateBeh({ ...beh, isPercent: e.target.checked })}
                            />
                            %
                          </label>
                        </>
                      )}
                      {beh.type === 'prevent_action' && (
                        <>
                          <label className="inline-flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={beh.blocksAttack}
                              onChange={(e) => updateBeh({ ...beh, blocksAttack: e.target.checked })}
                            />
                            Blocks Attack
                          </label>
                          <label className="inline-flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={beh.blocksAbility}
                              onChange={(e) => updateBeh({ ...beh, blocksAbility: e.target.checked })}
                            />
                            Blocks Abilities
                          </label>
                        </>
                      )}
                      {beh.type === 'resource_per_turn' && (
                        <input
                          type="number"
                          value={beh.amount}
                          onChange={(e) => updateBeh({ ...beh, amount: Number(e.target.value) || 0 })}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          updateSettings((s) => ({
                            ...s,
                            statuses: s.statuses.map((x, i) =>
                              i === sIdx ? { ...x, behaviors: x.behaviors.filter((_, j) => j !== bIdx) } : x
                            ),
                          }))
                        }
                        className="ml-auto text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })}
        </div>
        </CollapsibleSection>
      </div>
    );
  }

  if (activeSubTab === 'world_taxonomies') {
    return (
      <div className="max-w-5xl space-y-6">
        {/* Equipment Slots */}
        <CollapsibleSection
          title={`Equipment Slots (${settings.equipmentSlots.length})`}
          subtitle="Define equipment slots, max equipped limits, icons, and custom icon/label colors."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  equipmentSlots: [...s.equipmentSlots, { id: makeId('slot'), name: 'Accessory', maxEquipped: 1 }],
                }))
              }
              className="px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Slot
            </button>
          }
        >
          <div className="space-y-2">
            {settings.equipmentSlots.map((sl, idx) => {
              const moveSlot = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, equipmentSlots: reorderList(s.equipmentSlots, from, to) }));
              return (
                <div
                  key={sl.id}
                  {...makeDropHandlers('eq_slots', idx, moveSlot)}
                  className="flex flex-wrap items-center gap-2.5 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800"
                >
                  <ReorderHandle groupKey="eq_slots" index={idx} total={settings.equipmentSlots.length} onMove={moveSlot} />
                  <input
                    type="color"
                    title="Slot Base Color"
                    value={sl.color ?? '#fcd34d'}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        equipmentSlots: s.equipmentSlots.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                      }))
                    }
                    className="w-7 h-7 rounded bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={sl.name}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        equipmentSlots: s.equipmentSlots.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className="flex-1 min-w-[140px] px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                  />
                  <label className="text-xs text-slate-400 flex items-center gap-1">
                    Max Equipped
                    <input
                      type="number"
                      min={1}
                      value={sl.maxEquipped}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          equipmentSlots: s.equipmentSlots.map((x, i) => (i === idx ? { ...x, maxEquipped: Math.max(1, Number(e.target.value) || 1) } : x)),
                        }))
                      }
                      className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                    />
                  </label>
                  <IconRefPicker
                    worldId={worldId}
                    label=""
                    value={sl.icon}
                    color={sl.iconColor ?? sl.color ?? '#fcd34d'}
                    onChange={(icon) =>
                      updateSettings((s) => ({
                        ...s,
                        equipmentSlots: s.equipmentSlots.map((x, i) => (i === idx ? { ...x, icon } : x)),
                      }))
                    }
                  />
                  <IconLabelColorPickers
                    baseColor={sl.color ?? '#fcd34d'}
                    iconColor={sl.iconColor}
                    labelColor={sl.labelColor}
                    onChange={(patch) =>
                      updateSettings((s) => ({
                        ...s,
                        equipmentSlots: s.equipmentSlots.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      }))
                    }
                  />
                  <IconDisplayModeSelect
                    value={sl.iconDisplayMode}
                    replaceTextWithIcon={sl.replaceTextWithIcon}
                    onChange={(iconDisplayMode) =>
                      updateSettings((s) => ({
                        ...s,
                        equipmentSlots: s.equipmentSlots.map((x, i) =>
                          i === idx
                            ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                            : x
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    disabled={settings.equipmentSlots.length <= 1}
                    onClick={() =>
                      updateSettings((s) => ({ ...s, equipmentSlots: s.equipmentSlots.filter((_, i) => i !== idx) }))
                    }
                    className="p-1 text-rose-400 disabled:opacity-30"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Pet Categories */}
        <CollapsibleSection
          title={`Companion Categories (${settings.petCategories.length})`}
          subtitle="Define companion taxonomy categories, icons, and colors."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  petCategories: [...s.petCategories, { id: makeId('petcat'), name: 'Mythic Beast', color: '#f59e0b' }],
                }))
              }
              className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Category
            </button>
          }
        >
          <div className="space-y-2">
            {settings.petCategories.map((pc, idx) => {
              const moveCat = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, petCategories: reorderList(s.petCategories, from, to) }));
              return (
                <div
                  key={pc.id}
                  {...makeDropHandlers('pet_cats', idx, moveCat)}
                  className="flex items-center gap-2 bg-slate-900/70 p-2 rounded-lg border border-slate-800"
                >
                  <ReorderHandle groupKey="pet_cats" index={idx} total={settings.petCategories.length} onMove={moveCat} />
                <input
                  type="color"
                  value={pc.color}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      petCategories: s.petCategories.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                    }))
                  }
                  className="w-7 h-7 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={pc.name}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      petCategories: s.petCategories.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    }))
                  }
                  className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                />
                <IconRefPicker
                  worldId={worldId}
                  label=""
                  value={pc.icon}
                  color={pc.iconColor ?? pc.color}
                  onChange={(icon) =>
                    updateSettings((s) => ({
                      ...s,
                      petCategories: s.petCategories.map((x, i) => (i === idx ? { ...x, icon } : x)),
                    }))
                  }
                />
                <IconLabelColorPickers
                  baseColor={pc.color}
                  iconColor={pc.iconColor}
                  labelColor={pc.labelColor}
                  onChange={(patch) =>
                    updateSettings((s) => ({
                      ...s,
                      petCategories: s.petCategories.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    }))
                  }
                />
                <IconDisplayModeSelect
                  value={pc.iconDisplayMode}
                  replaceTextWithIcon={pc.replaceTextWithIcon}
                  onChange={(iconDisplayMode) =>
                    updateSettings((s) => ({
                      ...s,
                      petCategories: s.petCategories.map((x, i) =>
                        i === idx
                          ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                          : x
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((s) => ({ ...s, petCategories: s.petCategories.filter((_, i) => i !== idx) }))
                  }
                  className="p-1 text-rose-400"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* World Boss Tiers / Rarities */}
        <CollapsibleSection
          title={`World Boss Tiers / Rarities (${settings.bossTiers.length})`}
          subtitle="Define world boss difficulty tiers, badges, icons, and colors."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  bossTiers: [
                    ...s.bossTiers,
                    { id: makeId('btier'), name: 'World Ender', color: '#ef4444', badgeText: 'OMEGA', order: s.bossTiers.length + 1 },
                  ],
                }))
              }
              className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs text-rose-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Boss Tier
            </button>
          }
        >
          <div className="space-y-2">
            {settings.bossTiers.map((bt, idx) => {
              const moveTier = (from: number, to: number) =>
                updateSettings((s) => ({
                  ...s,
                  bossTiers: reorderList(s.bossTiers, from, to).map((t, i) => ({ ...t, order: i + 1 })),
                }));
              return (
                <div
                  key={bt.id}
                  {...makeDropHandlers('boss_tiers', idx, moveTier)}
                  className="flex flex-wrap items-center gap-2 bg-slate-900/70 p-2 rounded-lg border border-slate-800"
                >
                  <ReorderHandle groupKey="boss_tiers" index={idx} total={settings.bossTiers.length} onMove={moveTier} />
                <input
                  type="color"
                  value={bt.color}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                    }))
                  }
                  className="w-7 h-7 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={bt.name}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    }))
                  }
                  className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                />
                <input
                  type="text"
                  value={bt.badgeText}
                  placeholder="Badge"
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) => (i === idx ? { ...x, badgeText: e.target.value } : x)),
                    }))
                  }
                  className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs uppercase"
                />
                <IconRefPicker
                  worldId={worldId}
                  label=""
                  value={bt.icon}
                  color={bt.iconColor ?? bt.color}
                  onChange={(icon) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) => (i === idx ? { ...x, icon } : x)),
                    }))
                  }
                />
                <IconLabelColorPickers
                  baseColor={bt.color}
                  iconColor={bt.iconColor}
                  labelColor={bt.labelColor}
                  onChange={(patch) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    }))
                  }
                />
                <IconDisplayModeSelect
                  value={bt.iconDisplayMode}
                  replaceTextWithIcon={bt.replaceTextWithIcon}
                  onChange={(iconDisplayMode) =>
                    updateSettings((s) => ({
                      ...s,
                      bossTiers: s.bossTiers.map((x, i) =>
                        i === idx
                          ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                          : x
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  disabled={settings.bossTiers.length <= 1}
                  onClick={() =>
                    updateSettings((s) => ({ ...s, bossTiers: s.bossTiers.filter((_, i) => i !== idx) }))
                  }
                  className="p-1 text-rose-400 disabled:opacity-30"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Relationship Types */}
        <CollapsibleSection
          title={`Ecosystem Relationship Types (${settings.relationshipTypes.length})`}
          subtitle="Define relationship categories, marriage/hostile flags, icons, and colors."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  relationshipTypes: [...s.relationshipTypes, { id: makeId('reltype'), name: 'Mentor', color: '#38bdf8' }],
                }))
              }
              className="px-3 py-1 rounded-lg bg-sky-500/20 border border-sky-500/40 text-xs text-sky-200 inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Relationship Type
            </button>
          }
        >
          <div className="space-y-2">
            {settings.relationshipTypes.map((rt, idx) => {
              const moveRel = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, relationshipTypes: reorderList(s.relationshipTypes, from, to) }));
              return (
                <div
                  key={rt.id}
                  {...makeDropHandlers('rel_types', idx, moveRel)}
                  className="flex flex-wrap items-center gap-2 bg-slate-900/70 p-2 rounded-lg border border-slate-800"
                >
                  <ReorderHandle groupKey="rel_types" index={idx} total={settings.relationshipTypes.length} onMove={moveRel} />
                <input
                  type="color"
                  value={rt.color}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                    }))
                  }
                  className="w-7 h-7 rounded bg-transparent"
                />
                <input
                  type="text"
                  value={rt.name}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    }))
                  }
                  className="flex-1 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs"
                />
                <label className="text-[11px] text-slate-300 inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={Boolean(rt.isMarriage)}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, isMarriage: e.target.checked } : x)),
                      }))
                    }
                  />
                  Marriage
                </label>
                <label className="text-[11px] text-slate-300 inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={Boolean(rt.isHostile)}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, isHostile: e.target.checked } : x)),
                      }))
                    }
                  />
                  Hostile
                </label>
                <IconRefPicker
                  worldId={worldId}
                  label=""
                  value={rt.icon}
                  color={rt.iconColor ?? rt.color}
                  onChange={(icon) =>
                    updateSettings((s) => ({
                      ...s,
                      relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, icon } : x)),
                    }))
                  }
                />
                <IconLabelColorPickers
                  baseColor={rt.color}
                  iconColor={rt.iconColor}
                  labelColor={rt.labelColor}
                  onChange={(patch) =>
                    updateSettings((s) => ({
                      ...s,
                      relationshipTypes: s.relationshipTypes.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    }))
                  }
                />
                <IconDisplayModeSelect
                  value={rt.iconDisplayMode}
                  replaceTextWithIcon={rt.replaceTextWithIcon}
                  onChange={(iconDisplayMode) =>
                    updateSettings((s) => ({
                      ...s,
                      relationshipTypes: s.relationshipTypes.map((x, i) =>
                        i === idx
                          ? { ...x, iconDisplayMode, replaceTextWithIcon: iconDisplayMode === 'icon_only' }
                          : x
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  onClick={() =>
                    updateSettings((s) => ({ ...s, relationshipTypes: s.relationshipTypes.filter((_, i) => i !== idx) }))
                  }
                  className="p-1 text-rose-400"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>
      </div>
    );
  }

  if (activeSubTab === 'sets_leveling') {
    const lv = settings.levelingConfig;
    return (
      <div className="max-w-5xl space-y-6">
        {/* Card Sets / Series */}
        <CollapsibleSection
          title={`Card Sets & Series (${settings.sets.length})`}
          subtitle="Group Characters, Companions, Instants, and Equipment into sets with custom release years and card backs."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  sets: [
                    ...s.sets,
                    {
                      id: makeId('set'),
                      name: 'New Expansion Set',
                      code: `SET${s.sets.length + 1}`,
                      description: 'A new collectible series.',
                      color: '#38bdf8',
                      icon: { kind: 'lucide', value: 'Sparkles' },
                      releaseOrder: s.sets.length + 1,
                      year: new Date().getFullYear(),
                    },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Set / Series
            </button>
          }
        >

          <div className="space-y-3">
            {settings.sets.map((st, idx) => {
              const moveSet = (from: number, to: number) =>
                updateSettings((s) => ({
                  ...s,
                  sets: reorderList(s.sets, from, to).map((x, i) => ({ ...x, releaseOrder: i + 1 })),
                }));
              return (
                <div
                  key={st.id}
                  {...makeDropHandlers('sets', idx, moveSet)}
                  className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderHandle groupKey="sets" index={idx} total={settings.sets.length} onMove={moveSet} />
                  <input
                    type="color"
                    value={st.color}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        sets: s.sets.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)),
                      }))
                    }
                    className="w-8 h-8 rounded bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={st.name}
                    placeholder="Set Name"
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        sets: s.sets.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={st.code}
                    placeholder="CODE"
                    maxLength={8}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        sets: s.sets.map((x, i) => (i === idx ? { ...x, code: e.target.value.toUpperCase() } : x)),
                      }))
                    }
                    className="w-24 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-bold uppercase"
                  />
                  <label className="flex items-center gap-1 text-[11px] text-slate-400">
                    <span>Year</span>
                    <input
                      type="number"
                      min={1900}
                      max={9999}
                      placeholder="2026"
                      value={st.year ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const parsed = raw ? Number(raw) : undefined;
                        updateSettings((s) => ({
                          ...s,
                          sets: s.sets.map((x, i) =>
                            i === idx ? { ...x, year: parsed && !Number.isNaN(parsed) ? parsed : undefined } : x
                          ),
                        }));
                      }}
                      className="w-20 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs font-bold text-amber-200"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings((s) => ({ ...s, sets: s.sets.filter((_, i) => i !== idx) }))
                    }
                    className="p-1.5 text-rose-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Set description..."
                  value={st.description}
                  onChange={(e) =>
                    updateSettings((s) => ({
                      ...s,
                      sets: s.sets.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 text-xs"
                />
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <IconRefPicker
                      worldId={worldId}
                      label="Set Icon"
                      value={st.icon}
                      color={st.iconColor ?? st.color}
                      onChange={(icon) =>
                        updateSettings((s) => ({
                          ...s,
                          sets: s.sets.map((x, i) => (i === idx ? { ...x, icon } : x)),
                        }))
                      }
                    />
                    <IconLabelColorPickers
                      baseColor={st.color}
                      iconColor={st.iconColor}
                      labelColor={st.labelColor}
                      onChange={(patch) =>
                        updateSettings((s) => ({
                          ...s,
                          sets: s.sets.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                        }))
                      }
                    />
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <span>Badge Display:</span>
                      <IconDisplayModeSelect
                        value={st.iconDisplayMode}
                        onChange={(iconDisplayMode) =>
                          updateSettings((s) => ({
                            ...s,
                            sets: s.sets.map((x, i) => (i === idx ? { ...x, iconDisplayMode } : x)),
                          }))
                        }
                      />
                    </div>
                  </div>
                  <ImageRefPicker
                    worldId={worldId}
                    label="Set Banner Image (Optional)"
                    value={st.bannerImage}
                    onChange={(bannerImage) =>
                      updateSettings((s) => ({
                        ...s,
                        sets: s.sets.map((x, i) => (i === idx ? { ...x, bannerImage } : x)),
                      }))
                    }
                    previewName={st.name}
                    accentColor={st.color}
                  />
                </div>

                {/* Custom Set Card Back */}
                <div className="pt-2 border-t border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      Custom Set Card Back
                      <InfoTooltip text="Displayed on face-down cards from this Set unless Universal Override is enabled in Appearance." />
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(st.cardBack)}
                        onChange={(e) =>
                          updateSettings((s) => ({
                            ...s,
                            sets: s.sets.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    cardBack: e.target.checked
                                      ? { ...DEFAULT_CARD_BACK, accentColor: x.color, label: x.code }
                                      : undefined,
                                  }
                                : x
                            ),
                          }))
                        }
                      />
                      Enable Set Card Back
                    </label>
                  </div>

                  {settings.cardAppearance?.universalCardBackOverride && st.cardBack && (
                    <div className="text-[10px] text-amber-300/80">
                      Note: Universal Card Back Override is currently active in Settings → Appearance.
                    </div>
                  )}

                  {st.cardBack && (
                    <div className="flex flex-col sm:flex-row gap-4 items-start bg-slate-950/60 p-3 rounded-lg border border-slate-800/80">
                      <div className="flex-1 w-full space-y-2 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={st.cardBack.pattern}
                            onChange={(e) =>
                              updateSettings((s) => ({
                                ...s,
                                sets: s.sets.map((x, i) =>
                                  i === idx && x.cardBack
                                    ? { ...x, cardBack: { ...x.cardBack, pattern: e.target.value as CardBackPattern } }
                                    : x
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-700"
                          >
                            {CARD_BACK_PATTERNS.map((pt) => (
                              <option key={pt.id} value={pt.id}>{pt.label}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Back Label (e.g. CORE)"
                            value={st.cardBack.label ?? ''}
                            onChange={(e) =>
                              updateSettings((s) => ({
                                ...s,
                                sets: s.sets.map((x, i) =>
                                  i === idx && x.cardBack
                                    ? { ...x, cardBack: { ...x.cardBack, label: e.target.value } }
                                    : x
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded bg-slate-900 border border-slate-700"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2 items-center">
                          <label className="text-[10px] text-slate-400">
                            BG
                            <input
                              type="color"
                              value={st.cardBack.backgroundColor}
                              onChange={(e) =>
                                updateSettings((s) => ({
                                  ...s,
                                  sets: s.sets.map((x, i) =>
                                    i === idx && x.cardBack
                                      ? { ...x, cardBack: { ...x.cardBack, backgroundColor: e.target.value } }
                                      : x
                                  ),
                                }))
                              }
                              className="w-full h-7 rounded bg-transparent cursor-pointer"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Accent
                            <input
                              type="color"
                              value={st.cardBack.accentColor}
                              onChange={(e) =>
                                updateSettings((s) => ({
                                  ...s,
                                  sets: s.sets.map((x, i) =>
                                    i === idx && x.cardBack
                                      ? { ...x, cardBack: { ...x.cardBack, accentColor: e.target.value } }
                                      : x
                                  ),
                                }))
                              }
                              className="w-full h-7 rounded bg-transparent cursor-pointer"
                            />
                          </label>
                          <IconRefPicker
                            worldId={worldId}
                            label="Icon"
                            value={st.cardBack.centerIcon}
                            color={st.cardBack.accentColor}
                            onChange={(centerIcon) =>
                              updateSettings((s) => ({
                                ...s,
                                sets: s.sets.map((x, i) =>
                                  i === idx && x.cardBack
                                    ? { ...x, cardBack: { ...x.cardBack, centerIcon } }
                                    : x
                                ),
                              }))
                            }
                          />
                        </div>
                        <ImageRefPicker
                          worldId={worldId}
                          label="Set Card Back Image (Optional)"
                          value={st.cardBack.image}
                          onChange={(image) =>
                            updateSettings((s) => ({
                              ...s,
                              sets: s.sets.map((x, i) =>
                                i === idx && x.cardBack
                                  ? { ...x, cardBack: { ...x.cardBack, image } }
                                  : x
                              ),
                            }))
                          }
                          previewName={`${st.name} Back`}
                          accentColor={st.cardBack.accentColor}
                        />
                      </div>
                      <CardBackRenderer world={activeWorld} backOverride={st.cardBack} size="xs" />
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Living Ecosystem Leveling Config */}
        <CollapsibleSection
          title="Living Ecosystem Leveling & XP Rules"
          subtitle="Control max level, XP curve, stat growth per level, and XP rewards for raids, tournaments, and free battles."
        >

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">Max Level</span>
              <input
                type="number"
                min={2}
                value={lv.maxLevel}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, maxLevel: Math.max(2, Number(e.target.value) || 2) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">Base XP (Lv.1 &rarr; 2)</span>
              <input
                type="number"
                min={10}
                value={lv.baseXpToNext}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, baseXpToNext: Math.max(10, Number(e.target.value) || 10) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">XP Curve Multiplier</span>
              <input
                type="number"
                step="0.05"
                min={1}
                value={lv.xpGrowthMultiplier}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, xpGrowthMultiplier: Math.max(1, Number(e.target.value) || 1) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">+Stat % Per Level</span>
              <input
                type="number"
                min={0}
                value={lv.statGrowthPctPerLevel}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, statGrowthPctPerLevel: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">XP per Win</span>
              <input
                type="number"
                min={0}
                value={lv.xpPerWin}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, xpPerWin: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">XP per Loss</span>
              <input
                type="number"
                min={0}
                value={lv.xpPerLoss}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, xpPerLoss: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
            <label className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
              <span className="text-slate-400 block">XP per Boss Slain</span>
              <input
                type="number"
                min={0}
                value={lv.xpPerBossSlain}
                onChange={(e) =>
                  updateSettings((s) => ({
                    ...s,
                    levelingConfig: { ...s.levelingConfig, xpPerBossSlain: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 font-bold"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-emerald-300">Flat Bonus Per Level (per Stat)</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {settings.stats.map((st) => (
                <label key={st.id} className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800">
                  <span style={{ color: st.color }} className="font-bold">{st.shortLabel}</span>
                  <input
                    type="number"
                    min={0}
                    value={lv.flatGrowthPerLevel[st.id] ?? 0}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        levelingConfig: {
                          ...s.levelingConfig,
                          flatGrowthPerLevel: {
                            ...s.levelingConfig.flatGrowthPerLevel,
                            [st.id]: Math.max(0, Number(e.target.value) || 0),
                          },
                        },
                      }))
                    }
                    className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-right font-bold"
                  />
                </label>
              ))}
            </div>
          </div>
        </CollapsibleSection>
      </div>
    );
  }

  // Economy, Currencies & Champion Slots tab
  if (activeSubTab === 'economy') {
    const currencies = settings.currencies;
    const champCfg = settings.championConfig;
    const activeProfile = getActiveProfile(activeWorld);

    return (
      <div className="max-w-4xl space-y-6">
        {/* Currencies CRUD */}
        <CollapsibleSection
          title={`Currencies (${currencies.length})`}
          icon={<CurrencyIcon currency={currencies[0]} size={15} />}
          subtitle="Displayed at the top of TCG Mode. Used to buy Booster Packs, grade cards, and unlock Champion slots."
          headerRight={
            <button
              type="button"
              onClick={() =>
                updateSettings((s) => ({
                  ...s,
                  currencies: [
                    ...s.currencies,
                    {
                      id: makeId('cur'),
                      name: 'Star Coins',
                      shortLabel: 'COIN',
                      icon: { kind: 'lucide', value: 'Coins' },
                      color: '#38bdf8',
                      startingAmount: 100,
                    },
                  ],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 inline-flex items-center gap-1"
            >
              <Plus size={14} /> Add Currency
            </button>
          }
        >

          <div className="space-y-3">
            {currencies.map((cur, idx) => {
              const moveCur = (from: number, to: number) =>
                updateSettings((s) => ({ ...s, currencies: reorderList(s.currencies, from, to) }));
              return (
                <div
                  key={cur.id}
                  {...makeDropHandlers('currencies', idx, moveCur)}
                  className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 space-y-2.5"
                >
                  <div className="grid sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-3 flex items-end gap-1.5">
                      <ReorderHandle groupKey="currencies" index={idx} total={currencies.length} onMove={moveCur} />
                      <div
                        className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 mb-0.5"
                        style={{ borderColor: `${cur.color}55` }}
                        title={`${cur.name} icon preview`}
                      >
                        <CurrencyIcon currency={cur} size={14} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className="text-[10px] text-slate-400 block mb-0.5">Name</label>
                        <input
                          type="text"
                          value={cur.name}
                          onChange={(e) =>
                            updateSettings((s) => ({
                              ...s,
                              currencies: s.currencies.map((c) =>
                                c.id === cur.id ? { ...c, name: e.target.value } : c
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                        />
                      </div>
                    </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block mb-0.5">Code</label>
                    <input
                      type="text"
                      value={cur.shortLabel}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          currencies: s.currencies.map((c) =>
                            c.id === cur.id ? { ...c, shortLabel: e.target.value.toUpperCase() } : c
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block mb-0.5">Starting Amount</label>
                    <input
                      type="number"
                      min={0}
                      value={cur.startingAmount}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          currencies: s.currencies.map((c) =>
                            c.id === cur.id
                              ? { ...c, startingAmount: Math.max(0, Number(e.target.value) || 0) }
                              : c
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[10px] text-slate-400 block mb-0.5">Color</label>
                    <input
                      type="color"
                      value={cur.color}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          currencies: s.currencies.map((c) =>
                            c.id === cur.id ? { ...c, color: e.target.value } : c
                          ),
                        }))
                      }
                      className="w-full h-8 rounded bg-transparent cursor-pointer"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end justify-end gap-1.5 pt-3">
                    {currencies.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings((s) => ({
                            ...s,
                            currencies: s.currencies.filter((c) => c.id !== cur.id),
                          }))
                        }
                        className="px-2.5 py-1.5 rounded bg-rose-950/60 text-rose-300 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <IconRefPicker
                    worldId={worldId}
                    label="Currency Icon"
                    value={cur.icon}
                    color={cur.iconColor ?? cur.color}
                    onChange={(icon) =>
                      updateSettings((s) => ({
                        ...s,
                        currencies: s.currencies.map((c) => (c.id === cur.id ? { ...c, icon } : c)),
                      }))
                    }
                  />
                  <IconLabelColorPickers
                    baseColor={cur.color}
                    iconColor={cur.iconColor}
                    labelColor={cur.labelColor}
                    onChange={(patch) =>
                      updateSettings((s) => ({
                        ...s,
                        currencies: s.currencies.map((c) => (c.id === cur.id ? { ...c, ...patch } : c)),
                      }))
                    }
                  />
                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span>Display:</span>
                    <IconDisplayModeSelect
                      value={cur.iconDisplayMode}
                      onChange={(iconDisplayMode) =>
                        updateSettings((s) => ({
                          ...s,
                          currencies: s.currencies.map((c) =>
                            c.id === cur.id ? { ...c, iconDisplayMode } : c
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Champion Slot Costs */}
        <CollapsibleSection
          title="Champion Slot Unlock Costs (Max 3 Slots)"
          icon={<Crown size={15} className="text-amber-400" />}
          subtitle="Slot 1 is free for every Player Profile. Customize the currency & cost needed to unlock Slots 2 and 3."
        >
          <div className="grid sm:grid-cols-2 gap-4">
            {(['slot2Cost', 'slot3Cost'] as const).map((slotKey, idx) => {
              const costObj = champCfg[slotKey];
              return (
                <div
                  key={slotKey}
                  className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 space-y-2 text-xs"
                >
                  <div className="font-bold text-slate-200 flex items-center gap-1.5">
                    <CurrencyIcon currency={currencies.find((c) => c.id === costObj.currencyId)} size={13} />
                    Slot {idx + 2} Cost
                    <InfoTooltip text={`Currency and amount required to unlock Champion Slot ${idx + 2} on each profile.`} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={costObj.currencyId}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          championConfig: {
                            ...s.championConfig,
                            [slotKey]: { ...s.championConfig[slotKey], currencyId: e.target.value },
                          },
                        }))
                      }
                      className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                    >
                      {currencies.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={costObj.amount}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          championConfig: {
                            ...s.championConfig,
                            [slotKey]: {
                              ...s.championConfig[slotKey],
                              amount: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                        }))
                      }
                      className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleSection>

        {/* Market & Auction House Cooldowns */}
        {(() => {
          const mCfg = settings.marketConfig ?? {
            cooldownEnabled: true,
            refreshCooldownSeconds: 30,
            advanceCooldownSeconds: 15,
          };
          return (
            <CollapsibleSection
              title="Market & Auction House Cooldowns"
              icon={<Clock size={15} className="text-sky-400" />}
              subtitle="Configure or disable timed cooldowns on Refresh Market and Advance Auction Round buttons."
              headerRight={
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mCfg.cooldownEnabled}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        marketConfig: { ...mCfg, cooldownEnabled: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-sky-500"
                  />
                  Enable Timed Cooldowns
                </label>
              }
            >

              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <label className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 space-y-1.5">
                  <span className="font-bold text-slate-200 block">Refresh Market Cooldown (seconds)</span>
                  <input
                    type="number"
                    min={0}
                    disabled={!mCfg.cooldownEnabled}
                    value={mCfg.refreshCooldownSeconds}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        marketConfig: {
                          ...mCfg,
                          refreshCooldownSeconds: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 disabled:opacity-50"
                  />
                </label>
                <label className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 space-y-1.5">
                  <span className="font-bold text-slate-200 block">Advance Auction Round Cooldown (seconds)</span>
                  <input
                    type="number"
                    min={0}
                    disabled={!mCfg.cooldownEnabled}
                    value={mCfg.advanceCooldownSeconds}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        marketConfig: {
                          ...mCfg,
                          advanceCooldownSeconds: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 disabled:opacity-50"
                  />
                </label>
              </div>
            </CollapsibleSection>
          );
        })()}

        {/* Card Grading Scale & Rules (PSA 1-10 customizable) */}
        {(() => {
          const gCfg: GradingConfig = settings.gradingConfig ?? {
            ...DEFAULT_GRADING_CONFIG,
            currencyId: currencies[0]?.id ?? 'cur_gold',
            tiers: DEFAULT_GRADING_TIERS.map((t) => ({ ...t })),
          };
          const patchGrading = (patchObj: Partial<GradingConfig>) =>
            updateSettings((s) => ({
              ...s,
              gradingConfig: { ...gCfg, ...patchObj },
            }));
          const updateTier = (tIdx: number, patchTier: Partial<GradingTierDef>) =>
            patchGrading({
              tiers: gCfg.tiers.map((tier, i) => (i === tIdx ? { ...tier, ...patchTier } : tier)),
            });

          return (
            <CollapsibleSection
              title="Card Grading Scale & Rules"
              icon={<Award size={15} className="text-amber-400" />}
              subtitle="Customize PSA-style grading tiers, grading fees, rarity multipliers, and ungraded age deterioration."
              badge={
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                  {gCfg.enabled ? `${gCfg.tiers.length} Tiers` : 'Disabled'}
                </span>
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gCfg.enabled}
                    onChange={(e) => patchGrading({ enabled: e.target.checked })}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Enable Card Grading in TCG Mode
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      patchGrading({
                        tiers: DEFAULT_GRADING_TIERS.map((t) => ({ ...t })),
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1"
                  >
                    <RotateCcw size={12} /> Reset to PSA 1–10 Scale
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchGrading({
                        tiers: [
                          ...gCfg.tiers,
                          {
                            id: makeId('grade'),
                            gradeNumber: (gCfg.tiers[gCfg.tiers.length - 1]?.gradeNumber ?? 10) + 1,
                            label: 'Pristine Black Label',
                            shortLabel: 'PRST',
                            weight: 1,
                            valueMultiplier: 8.0,
                            color: '#f43f5e',
                          },
                        ],
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[11px] font-semibold text-amber-200 inline-flex items-center gap-1"
                  >
                    <Plus size={12} /> Add Grade Tier
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <label className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                  <span className="text-slate-400 block">Grading Currency</span>
                  <select
                    value={gCfg.currencyId ?? currencies[0]?.id ?? 'cur_gold'}
                    onChange={(e) => patchGrading({ currencyId: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  >
                    {currencies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                  <span className="text-slate-400 block">Base Grading Fee</span>
                  <input
                    type="number"
                    min={0}
                    value={gCfg.baseFee}
                    onChange={(e) => patchGrading({ baseFee: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-bold"
                  />
                </label>
                <label className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                  <span className="text-slate-400 block">% of Market Value Fee</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={gCfg.marketValueFeePct}
                    onChange={(e) => patchGrading({ marketValueFeePct: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-bold"
                  />
                </label>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gCfg.deteriorationEnabled}
                    onChange={(e) => patchGrading({ deteriorationEnabled: e.target.checked })}
                    className="h-4 w-4 accent-amber-500"
                  />
                  Enable Time-Based Grade Deterioration (ungraded cards held longer lose grade steps)
                </label>
                {gCfg.deteriorationEnabled && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <label className="flex items-center justify-between gap-2 bg-slate-950 px-2.5 py-1.5 rounded border border-slate-800">
                      <span className="text-slate-400">Hours per -1 Grade Step</span>
                      <input
                        type="number"
                        min={1}
                        value={gCfg.deteriorationIntervalHours}
                        onChange={(e) =>
                          patchGrading({
                            deteriorationIntervalHours: Math.max(1, Number(e.target.value) || 24),
                          })
                        }
                        className="w-20 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-right font-bold"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 bg-slate-950 px-2.5 py-1.5 rounded border border-slate-800">
                      <span className="text-slate-400">Max Deterioration Steps</span>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={gCfg.maxDeteriorationSteps}
                        onChange={(e) =>
                          patchGrading({
                            maxDeteriorationSteps: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-right font-bold"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300">
                  Grading Scale Tiers (Rarity Fee Multipliers are set under Settings &rarr; Rarities)
                </div>
                {gCfg.tiers.map((tier, tIdx) => (
                  <div
                    key={tier.id}
                    className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800 text-xs"
                  >
                    <input
                      type="color"
                      value={tier.color}
                      onChange={(e) => updateTier(tIdx, { color: e.target.value })}
                      className="w-7 h-7 rounded bg-transparent cursor-pointer shrink-0"
                    />
                    <label className="flex items-center gap-1 text-[10px] text-slate-400">
                      #
                      <input
                        type="number"
                        step="0.5"
                        value={tier.gradeNumber}
                        onChange={(e) => updateTier(tIdx, { gradeNumber: Number(e.target.value) || 1 })}
                        className="w-12 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100"
                      />
                    </label>
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) => updateTier(tIdx, { label: e.target.value })}
                      placeholder="Label"
                      className="w-32 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={tier.shortLabel}
                      onChange={(e) => updateTier(tIdx, { shortLabel: e.target.value.toUpperCase() })}
                      placeholder="CODE"
                      maxLength={8}
                      className="w-20 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs uppercase font-bold"
                    />
                    <label className="flex items-center gap-1 text-[10px] text-slate-400">
                      Weight
                      <input
                        type="number"
                        min={0}
                        value={tier.weight}
                        onChange={(e) => updateTier(tIdx, { weight: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-14 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[10px] text-slate-400">
                      Value ×
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        value={tier.valueMultiplier}
                        onChange={(e) =>
                          updateTier(tIdx, { valueMultiplier: Math.max(0.1, Number(e.target.value) || 1) })
                        }
                        className="w-16 px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-amber-200 font-bold"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={gCfg.tiers.length <= 1}
                      onClick={() => patchGrading({ tiers: gCfg.tiers.filter((_, i) => i !== tIdx) })}
                      className="ml-auto p-1 text-rose-400 hover:text-rose-300 disabled:opacity-30"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          );
        })()}

        {/* Active Profile Quick Grant Tools */}
        <section className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
            Quick Grants ({activeProfile.name})
            <InfoTooltip text="Test or top up balances on the currently active Player Profile." />
          </h3>
          <div className="flex flex-wrap gap-2">
            {currencies.map((cur) => (
              <button
                key={cur.id}
                type="button"
                title={`Grant +500 ${cur.name} to ${activeProfile.name}`}
                onClick={() => adjustProfileCurrency(activeProfile.id, cur.id, 500)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                style={{ color: cur.color }}
              >
                <CurrencyIcon currency={cur} size={13} /> +500 {cur.name}
              </button>
            ))}
            {activeWorld.tcg.boosterPacks.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProfilePacks(activeProfile.id, p.id, 3)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-sky-300 inline-flex items-center gap-1.5"
              >
                <Package size={12} /> +3 {p.name}
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // Worlds & ZIP Backup tab
  return (
    <div className="max-w-4xl space-y-6">
      <div className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-100">Universe Details</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">World Name</label>
            <input
              type="text"
              value={worldNameDraft}
              onChange={(e) => setWorldNameDraft(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Description</label>
            <input
              type="text"
              value={worldDescDraft}
              onChange={(e) => setWorldDescDraft(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => renameActiveWorld(worldNameDraft.trim() || activeWorld.name, worldDescDraft)}
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950"
          >
            Save Details
          </button>
          <button
            type="button"
            onClick={async () => {
              const blob = await exportWorldToZip(activeWorld);
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${activeWorld.name.replace(/[^a-z0-9-_]+/gi, '_')}.zip`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Download size={14} /> Export Complete ZIP (World + Uploaded Images)
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const imported = await importWorldFromZip(f);
              await importLoadedWorld(imported);
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <Upload size={14} /> Import ZIP Backup
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-[#131826] border border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100">Saved Universes ({worldsList.length})</h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void createNewWorld('Blank Custom World', false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium"
            >
              + Blank World
            </button>
            <button
              type="button"
              onClick={() => void createNewWorld('Aetheria Sample Copy', true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-medium text-amber-200"
            >
              + Sample World
            </button>
          </div>
        </div>
        <div className="space-y-2">
          {worldsList.map((w) => (
            <div
              key={w.id}
              className={`flex items-center justify-between p-3 rounded-lg border ${
                w.id === activeWorld.id
                  ? 'bg-slate-900 border-amber-500/60'
                  : 'bg-slate-950/60 border-slate-800'
              }`}
            >
              <div>
                <div className="text-sm font-semibold text-slate-100">{w.name}</div>
                <div className="text-[11px] text-slate-400">
                  Last saved {new Date(w.updatedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {w.id !== activeWorld.id && (
                  <button
                    type="button"
                    onClick={() => void switchWorld(w.id)}
                    className="px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
                  >
                    Switch
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void deleteWorld(w.id)}
                  className="p-1.5 rounded bg-rose-950/50 hover:bg-rose-900/60 text-rose-300"
                  title="Delete world"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
