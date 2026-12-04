import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  AbilityConditionKind,
  AbilityDef,
  AbilityDisplayStyle,
  AbilityEffect,
  AbilityParticleStyle,
  AbilityTarget,
  AbilityTrigger,
  AbilityVisualEffectKind,
  CardKind,
  EffectType,
  WorldData,
} from '../../types';
import { IconRefPicker, ImageRefPicker } from '../media/MediaPicker';
import { makeId } from '../../utils/id';

interface AbilityBuilderProps {
  world: WorldData;
  abilities: AbilityDef[];
  onChange: (next: AbilityDef[]) => void;
  context?: 'character' | 'pet' | 'equipment' | 'instant' | 'synergy' | 'boss';
  allowTokenAbilities?: boolean;
}

const TRIGGERS: Array<{ value: AbilityTrigger; label: string }> = [
  { value: 'on_play', label: 'On Play (Summon / Cast)' },
  { value: 'activated', label: 'Activated (Manual / Cost)' },
  { value: 'on_attack', label: 'On Attack' },
  { value: 'on_damaged', label: 'On Damaged' },
  { value: 'on_defeat', label: 'On Defeat' },
  { value: 'turn_start', label: 'Turn Start' },
  { value: 'turn_end', label: 'Turn End' },
  { value: 'on_evolve', label: 'On Evolve' },
  { value: 'on_equip', label: 'On Equip (Equipment)' },
  { value: 'on_synergy_trigger', label: 'On Synergy Trigger' },
  { value: 'on_card_type_played', label: 'On Card Type Played' },
  { value: 'passive', label: 'Passive Aura' },
];

const TRIGGER_SUMMARY_LABELS: Record<AbilityTrigger, string> = {
  on_play: 'On Play',
  activated: 'Activated',
  on_attack: 'On Attack',
  on_damaged: 'On Damaged',
  on_defeat: 'On Defeat',
  turn_start: 'Turn Start',
  turn_end: 'Turn End',
  on_evolve: 'On Evolve',
  on_equip: 'On Equip',
  on_synergy_trigger: 'On Synergy',
  on_card_type_played: 'On Card Played',
  passive: 'Passive',
};

const CARD_KIND_FILTER_OPTIONS: Array<{ value: CardKind | 'any'; label: string }> = [
  { value: 'any', label: 'Any Card Type' },
  { value: 'character', label: 'Character' },
  { value: 'pet', label: 'Companion' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'instant', label: 'Instant' },
];

const TARGETS: Array<{ value: AbilityTarget; label: string }> = [
  { value: 'self', label: 'Self (This Card / Unit)' },
  { value: 'chosen_enemy', label: 'Chosen Enemy Unit (1 Target)' },
  { value: 'random_enemy', label: 'Random Enemy Unit' },
  { value: 'all_enemies', label: 'All Enemy Units (AoE)' },
  { value: 'enemy_player', label: 'Enemy Player (Direct HP / Resources)' },
  { value: 'chosen_ally', label: 'Chosen Friendly Unit (1 Ally)' },
  { value: 'all_allies', label: 'All Friendly Units (Team)' },
  { value: 'friendly_player', label: 'Friendly Player (You)' },
  { value: 'equipped_host', label: 'Equipped Host (Unit Wearing This Gear)' },
];

const EFFECT_TYPES: Array<{ value: EffectType; label: string }> = [
  { value: 'damage', label: 'Deal Damage' },
  { value: 'heal', label: 'Heal HP' },
  { value: 'apply_status', label: 'Apply Custom Status' },
  { value: 'buff_stat', label: 'Buff Custom Stat' },
  { value: 'debuff_stat', label: 'Debuff Custom Stat' },
  { value: 'gain_resource', label: 'Gain Custom Resource' },
  { value: 'drain_resource', label: 'Drain Custom Resource' },
  { value: 'draw_cards', label: 'Draw Cards' },
  { value: 'discard_cards', label: 'Discard Cards' },
  { value: 'summon_token', label: 'Summon Token Unit' },
  { value: 'trigger_evolve', label: 'Trigger Evolution' },
  { value: 'destroy', label: 'Destroy Target' },
  { value: 'revive_from_graveyard', label: 'Revive Card from Graveyard' },
  { value: 'search_deck_discard', label: 'Select Card from Deck to Discard' },
  { value: 'search_deck_play', label: 'Select Card from Deck to Force-Play' },
  { value: 'play_card_from_hand', label: 'Play Card Type from Hand' },
];

const CONDITIONS: Array<{ value: AbilityConditionKind; label: string }> = [
  { value: 'always', label: 'Always' },
  { value: 'self_hp_below_pct', label: 'Self HP <= %' },
  { value: 'has_element', label: 'Has Element' },
  { value: 'has_class', label: 'Has Class' },
  { value: 'has_race', label: 'Has Race' },
  { value: 'has_trait', label: 'Has Trait' },
  { value: 'board_count_gte', label: 'Friendly Board >= N' },
  { value: 'has_pet_or_equip', label: 'Has Companion or Equipment' },
  { value: 'resource_gte', label: 'Resource >= N' },
];

function summarizeAbility(ab: AbilityDef, world: WorldData): string {
  const baseTrig = TRIGGER_SUMMARY_LABELS[ab.trigger] ?? ab.trigger;
  const trig =
    ab.trigger === 'on_card_type_played' && ab.triggerCardType && ab.triggerCardType !== 'any'
      ? `On ${CARD_KIND_FILTER_OPTIONS.find((o) => o.value === ab.triggerCardType)?.label ?? ab.triggerCardType} Played`
      : baseTrig;
  const allResources = world.tcg.rulesets.flatMap((r) => r.resources);
  const parts = ab.effects.map((eff) => {
    const tgt = TARGETS.find((t) => t.value === eff.target)?.label ?? eff.target;
    switch (eff.type) {
      case 'damage':
        return `Deal ${eff.amount} dmg to ${tgt}`;
      case 'heal':
        return `Heal ${tgt} for ${eff.amount}`;
      case 'apply_status': {
        const sName = world.settings.statuses.find((s) => s.id === eff.statusId)?.name ?? 'Status';
        return `Apply ${sName} (${eff.durationTurns ?? 2}t) to ${tgt}`;
      }
      case 'buff_stat':
      case 'debuff_stat': {
        const st = world.settings.stats.find((s) => s.id === eff.statId)?.shortLabel ?? 'Stat';
        return `${eff.type === 'buff_stat' ? '+' : '-'}${eff.amount} ${st} to ${tgt}`;
      }
      case 'gain_resource':
      case 'drain_resource': {
        const rn = allResources.find((r) => r.id === eff.resourceId)?.name ?? 'Resource';
        return `${eff.type === 'gain_resource' ? 'Gain' : 'Drain'} ${eff.amount} ${rn}`;
      }
      case 'draw_cards':
        return `Draw ${eff.amount} card(s)`;
      case 'discard_cards':
        return `${tgt} discards ${eff.amount}`;
      case 'summon_token': {
        const statText = world.settings.stats
          .slice(0, 3)
          .map((st) => {
            const val =
              eff.tokenStats?.[st.id] ??
              (st.battleRole === 'health'
                ? eff.tokenHp ?? st.defaultValue
                : st.battleRole === 'attack'
                  ? eff.tokenAtk ?? st.defaultValue
                  : st.battleRole === 'defense'
                    ? eff.tokenDef ?? st.defaultValue
                    : st.defaultValue);
            return `${val} ${st.shortLabel}`;
          })
          .join(' / ');
        const abCount = eff.tokenAbilities?.length ?? 0;
        const abText = abCount > 0 ? ` + ${abCount} ability` : '';
        return `Summon ${eff.tokenName || 'Token'}${statText ? ` (${statText})` : ''}${abText}`;
      }
      case 'trigger_evolve':
        return `Evolve ${tgt}`;
      case 'destroy':
        return `Destroy ${tgt}`;
      case 'revive_from_graveyard': {
        const who = eff.deckSource === 'opponent' ? "opponent's" : 'your';
        const dest = eff.reviveDestination === 'hand' ? 'hand' : 'board';
        return `Revive ${Math.max(1, eff.amount || 1)} card(s) from ${who} graveyard to ${dest}`;
      }
      case 'search_deck_discard': {
        const who = eff.deckSource === 'self' ? 'your' : "opponent's";
        return `Select ${Math.max(1, eff.amount || 1)} card(s) from ${who} deck and discard`;
      }
      case 'search_deck_play': {
        const who = eff.deckSource === 'opponent' ? "opponent's" : 'your';
        const sideLbl =
          eff.forcePlaySide === 'caster'
            ? 'your board'
            : eff.forcePlaySide === 'owner'
              ? `${eff.deckSource === 'opponent' ? "opponent's" : 'your'} board`
              : "owner's board";
        return `Select ${Math.max(1, eff.amount || 1)} card(s) from ${who} deck and play onto ${sideLbl}`;
      }
      case 'play_card_from_hand': {
        const who = eff.deckSource === 'opponent' ? "opponent's" : 'your';
        const kindLbl =
          CARD_KIND_FILTER_OPTIONS.find((o) => o.value === (eff.playCardType ?? 'any'))?.label ?? 'card';
        return `Play ${Math.max(1, eff.amount || 1)} ${kindLbl} from ${who} hand`;
      }
      default:
        return eff.type;
    }
  });
  return `${trig}: ${parts.join('; ') || 'No effects configured.'}`;
}

export const AbilityBuilder: React.FC<AbilityBuilderProps> = ({
  world,
  abilities,
  onChange,
  context = 'character',
  allowTokenAbilities = true,
}) => {
  const [expandedTokenIds, setExpandedTokenIds] = useState<Record<string, boolean>>({});
  const allResources = Array.from(
    new Map(world.tcg.rulesets.flatMap((r) => r.resources).map((r) => [r.id, r])).values()
  );

  const addAbility = () => {
    const defaultTrigger: AbilityTrigger =
      context === 'equipment'
        ? 'on_equip'
        : context === 'synergy'
          ? 'on_synergy_trigger'
          : 'on_play';
    const next: AbilityDef = {
      id: makeId('ab'),
      name: 'New Ability',
      description: '',
      trigger: defaultTrigger,
      resourceCosts: {},
      cooldownTurns: 0,
      condition: { kind: 'always', value: '' },
      effects: [
        {
          id: makeId('eff'),
          type: 'damage',
          target: 'chosen_enemy',
          amount: 3,
        },
      ],
    };
    next.description = summarizeAbility(next, world);
    onChange([...abilities, next]);
  };

  const updateAbility = (idx: number, patch: Partial<AbilityDef>) => {
    const next = abilities.map((ab, i) => {
      if (i !== idx) return ab;
      const updated = { ...ab, ...patch };
      if (!updated.manualDescription) {
        updated.description = summarizeAbility(updated, world);
      }
      return updated;
    });
    onChange(next);
  };

  const updateEffect = (abIdx: number, effIdx: number, patch: Partial<AbilityEffect>) => {
    const ab = abilities[abIdx];
    const nextEffects = ab.effects.map((e, i) => (i === effIdx ? { ...e, ...patch } : e));
    updateAbility(abIdx, { effects: nextEffects });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Sparkles size={14} className="text-amber-400" /> Custom Abilities ({abilities.length})
        </h4>
        <button
          type="button"
          onClick={addAbility}
          className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-medium text-amber-200 inline-flex items-center gap-1"
        >
          <Plus size={13} /> Add Ability
        </button>
      </div>

      {abilities.length === 0 && (
        <div className="text-xs text-slate-400 border border-dashed border-slate-700 rounded-lg p-3 text-center">
          No abilities yet. Click &ldquo;Add Ability&rdquo; to create one.
        </div>
      )}

      {abilities.map((ab, abIdx) => (
        <div key={ab.id} className="rounded-lg bg-slate-900/80 border border-slate-700/80 p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={ab.name}
              onChange={(e) => updateAbility(abIdx, { name: e.target.value })}
              placeholder="Ability Name"
              className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100"
            />
            <select
              value={ab.trigger}
              onChange={(e) => updateAbility(abIdx, { trigger: e.target.value as AbilityTrigger })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
            >
              {TRIGGERS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            {ab.trigger === 'on_card_type_played' && (
              <select
                value={ab.triggerCardType ?? 'any'}
                onChange={(e) =>
                  updateAbility(abIdx, { triggerCardType: e.target.value as CardKind | 'any' })
                }
                className="px-2 py-1 rounded bg-slate-950 border border-amber-500/40 text-xs text-amber-200"
                title="Trigger Card Type Filter"
              >
                {CARD_KIND_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => onChange(abilities.filter((_, i) => i !== abIdx))}
              className="p-1 text-rose-400 hover:text-rose-300"
              title="Delete ability"
            >
              <Trash2 size={14} />
            </button>
          </div>

          {/* Activated Costs & Cooldown */}
          {ab.trigger === 'activated' && (
            <div className="flex flex-wrap items-center gap-2 bg-slate-950/60 p-2 rounded border border-slate-800">
              <span className="text-[11px] text-slate-400">Activation Costs:</span>
              {allResources.map((res) => (
                <label key={res.id} className="flex items-center gap-1 text-[11px] text-slate-300">
                  <span style={{ color: res.color }}>{res.name}</span>
                  <input
                    type="number"
                    min={0}
                    value={ab.resourceCosts[res.id] ?? 0}
                    onChange={(e) =>
                      updateAbility(abIdx, {
                        resourceCosts: { ...ab.resourceCosts, [res.id]: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-12 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs"
                  />
                </label>
              ))}
              <label className="flex items-center gap-1 text-[11px] text-slate-300 ml-auto">
                Cooldown (turns)
                <input
                  type="number"
                  min={0}
                  value={ab.cooldownTurns}
                  onChange={(e) => updateAbility(abIdx, { cooldownTurns: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-12 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs"
                />
              </label>
            </div>
          )}

          {/* Condition */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400">Condition:</span>
            <select
              value={ab.condition.kind}
              onChange={(e) =>
                updateAbility(abIdx, {
                  condition: { kind: e.target.value as AbilityConditionKind, value: '' },
                })
              }
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
            >
              {CONDITIONS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            {ab.condition.kind !== 'always' && ab.condition.kind !== 'has_pet_or_equip' && (
              <input
                type="text"
                placeholder="Value / ID"
                value={String(ab.condition.value)}
                onChange={(e) =>
                  updateAbility(abIdx, {
                    condition: { ...ab.condition, value: e.target.value },
                  })
                }
                className="w-32 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
              />
            )}
          </div>

          {/* Effects Chain */}
          <div className="space-y-1.5">
            {ab.effects.map((eff, effIdx) => (
              <div
                key={eff.id}
                className="flex flex-wrap items-center gap-1.5 bg-slate-950/70 p-2 rounded border border-slate-800"
              >
                <select
                  value={eff.type}
                  onChange={(e) => updateEffect(abIdx, effIdx, { type: e.target.value as EffectType })}
                  className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                >
                  {EFFECT_TYPES.map((et) => (
                    <option key={et.value} value={et.value}>{et.label}</option>
                  ))}
                </select>

                {eff.type !== 'revive_from_graveyard' &&
                  eff.type !== 'search_deck_discard' &&
                  eff.type !== 'search_deck_play' &&
                  eff.type !== 'play_card_from_hand' && (
                    <select
                      value={eff.target}
                      onChange={(e) => updateEffect(abIdx, effIdx, { target: e.target.value as AbilityTarget })}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      {TARGETS.filter(
                        (tg) => tg.value !== 'equipped_host' || context === 'equipment' || eff.target === 'equipped_host'
                      ).map((tg) => (
                        <option key={tg.value} value={tg.value}>{tg.label}</option>
                      ))}
                    </select>
                  )}

                {(eff.type === 'revive_from_graveyard' ||
                  eff.type === 'search_deck_discard' ||
                  eff.type === 'search_deck_play' ||
                  eff.type === 'play_card_from_hand') && (
                  <>
                    <select
                      value={
                        eff.deckSource ??
                        (eff.type === 'search_deck_discard' ? 'opponent' : 'self')
                      }
                      onChange={(e) =>
                        updateEffect(abIdx, effIdx, {
                          deckSource: e.target.value as 'self' | 'opponent',
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      <option value="self">
                        {eff.type === 'revive_from_graveyard'
                          ? 'Your Graveyard'
                          : eff.type === 'play_card_from_hand'
                            ? 'Your Hand'
                            : 'Your Deck'}
                      </option>
                      <option value="opponent">
                        {eff.type === 'revive_from_graveyard'
                          ? "Opponent's Graveyard"
                          : eff.type === 'play_card_from_hand'
                            ? "Opponent's Hand"
                            : "Opponent's Deck"}
                      </option>
                    </select>
                    {eff.type === 'play_card_from_hand' && (
                      <select
                        value={eff.playCardType ?? 'any'}
                        onChange={(e) =>
                          updateEffect(abIdx, effIdx, {
                            playCardType: e.target.value as CardKind | 'any',
                          })
                        }
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                      >
                        {CARD_KIND_FILTER_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    )}
                    {eff.type === 'revive_from_graveyard' && (
                      <select
                        value={eff.reviveDestination ?? 'board'}
                        onChange={(e) =>
                          updateEffect(abIdx, effIdx, {
                            reviveDestination: e.target.value as 'board' | 'hand',
                          })
                        }
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="board">To Board</option>
                        <option value="hand">To Hand</option>
                      </select>
                    )}
                    {(eff.type === 'search_deck_play' || eff.type === 'play_card_from_hand') && (
                      <select
                        value={eff.forcePlaySide ?? (eff.type === 'play_card_from_hand' ? 'caster' : 'owner')}
                        onChange={(e) =>
                          updateEffect(abIdx, effIdx, {
                            forcePlaySide: e.target.value as 'caster' | 'owner',
                          })
                        }
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="caster">Play for Caster</option>
                        <option value="owner">Play for Card Owner</option>
                      </select>
                    )}
                  </>
                )}

                {eff.type !== 'destroy' &&
                  eff.type !== 'trigger_evolve' &&
                  eff.type !== 'apply_status' &&
                  eff.type !== 'summon_token' && (
                  <label className="flex items-center gap-1 text-[11px] text-slate-400">
                    Amt
                    <input
                      type="number"
                      value={eff.amount}
                      onChange={(e) => updateEffect(abIdx, effIdx, { amount: Number(e.target.value) || 0 })}
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
                    />
                  </label>
                )}

                {eff.type === 'apply_status' && (
                  <>
                    <select
                      value={eff.statusId ?? world.settings.statuses[0]?.id ?? ''}
                      onChange={(e) => updateEffect(abIdx, effIdx, { statusId: e.target.value })}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                    >
                      {world.settings.statuses.map((st) => (
                        <option key={st.id} value={st.id}>{st.name}</option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1 text-[11px] text-slate-400">
                      Turns
                      <input
                        type="number"
                        min={1}
                        value={eff.durationTurns ?? 2}
                        onChange={(e) =>
                          updateEffect(abIdx, effIdx, { durationTurns: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-12 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100"
                      />
                    </label>
                  </>
                )}

                {(eff.type === 'buff_stat' || eff.type === 'debuff_stat') && (
                  <select
                    value={eff.statId ?? world.settings.stats[0]?.id ?? ''}
                    onChange={(e) => updateEffect(abIdx, effIdx, { statId: e.target.value })}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  >
                    {world.settings.stats.map((st) => (
                      <option key={st.id} value={st.id}>{st.name}</option>
                    ))}
                  </select>
                )}

                {(eff.type === 'gain_resource' || eff.type === 'drain_resource') && (
                  <select
                    value={eff.resourceId ?? allResources[0]?.id ?? ''}
                    onChange={(e) => updateEffect(abIdx, effIdx, { resourceId: e.target.value })}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                  >
                    {allResources.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                )}

                {eff.type === 'summon_token' && (
                  <div className="w-full mt-1.5 rounded-lg bg-slate-900/90 border border-sky-500/30 p-2.5 space-y-2.5 order-last">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex-1 min-w-[140px] space-y-0.5">
                        <span className="text-[10px] text-slate-400 block">Token Name</span>
                        <input
                          type="text"
                          placeholder="Token Name"
                          value={eff.tokenName ?? 'Spirit Token'}
                          onChange={(e) => updateEffect(abIdx, effIdx, { tokenName: e.target.value })}
                          className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-slate-400 block">Chip Color</span>
                        <input
                          type="color"
                          value={eff.tokenColor ?? '#38bdf8'}
                          onChange={(e) => updateEffect(abIdx, effIdx, { tokenColor: e.target.value })}
                          className="w-9 h-7 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>

                    {/* Defined Stats Only */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-semibold text-slate-300 block">
                        Token Stats (Defined World Stats Only)
                      </span>
                      {world.settings.stats.length === 0 ? (
                        <div className="text-[10px] text-slate-500 italic">
                          No stats defined in Settings.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {world.settings.stats.map((st) => {
                            const val =
                              eff.tokenStats?.[st.id] ??
                              (st.battleRole === 'health'
                                ? eff.tokenHp ?? st.defaultValue
                                : st.battleRole === 'attack'
                                  ? eff.tokenAtk ?? st.defaultValue
                                  : st.battleRole === 'defense'
                                    ? eff.tokenDef ?? st.defaultValue
                                    : st.defaultValue);
                            return (
                              <label
                                key={st.id}
                                className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[10px]"
                              >
                                <span style={{ color: st.color }} className="font-bold truncate">
                                  {st.shortLabel}
                                </span>
                                <input
                                  type="number"
                                  min={st.battleRole === 'health' ? 1 : 0}
                                  value={val}
                                  onChange={(e) => {
                                    const num = Math.max(
                                      st.battleRole === 'health' ? 1 : 0,
                                      Number(e.target.value) || 0
                                    );
                                    const nextStats = { ...(eff.tokenStats ?? {}), [st.id]: num };
                                    const patchObj: Partial<AbilityEffect> = { tokenStats: nextStats };
                                    if (st.battleRole === 'health') patchObj.tokenHp = num;
                                    if (st.battleRole === 'attack') patchObj.tokenAtk = num;
                                    if (st.battleRole === 'defense') patchObj.tokenDef = num;
                                    updateEffect(abIdx, effIdx, patchObj);
                                  }}
                                  className="w-12 px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-100 text-right"
                                />
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Token Visuals */}
                    <div className="grid sm:grid-cols-2 gap-2">
                      <IconRefPicker
                        worldId={world.id}
                        label="Token Chip Icon"
                        value={eff.tokenIcon}
                        color={eff.tokenColor ?? '#38bdf8'}
                        onChange={(tokenIcon) => updateEffect(abIdx, effIdx, { tokenIcon })}
                      />
                      <ImageRefPicker
                        worldId={world.id}
                        label="Token Chip Image"
                        value={eff.tokenImage}
                        onChange={(tokenImage) => updateEffect(abIdx, effIdx, { tokenImage })}
                        previewName={eff.tokenName || 'Token'}
                        accentColor={eff.tokenColor ?? '#38bdf8'}
                      />
                    </div>

                    {/* Token Custom Abilities */}
                    {allowTokenAbilities && (
                      <div className="border-t border-slate-800 pt-2 space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTokenIds((prev) => ({
                              ...prev,
                              [eff.id]: !prev[eff.id],
                            }))
                          }
                          className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1"
                        >
                          {expandedTokenIds[eff.id] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          Token Abilities ({eff.tokenAbilities?.length ?? 0})
                        </button>
                        {expandedTokenIds[eff.id] && (
                          <div className="pl-2 border-l-2 border-sky-500/30">
                            <AbilityBuilder
                              world={world}
                              abilities={eff.tokenAbilities ?? []}
                              onChange={(next) => updateEffect(abIdx, effIdx, { tokenAbilities: next })}
                              context="character"
                              allowTokenAbilities={false}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    updateAbility(abIdx, {
                      effects: ab.effects.filter((_, i) => i !== effIdx),
                    })
                  }
                  className="ml-auto text-slate-400 hover:text-rose-400"
                  title="Remove effect"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                updateAbility(abIdx, {
                  effects: [
                    ...ab.effects,
                    { id: makeId('eff'), type: 'damage', target: 'chosen_enemy', amount: 2 },
                  ],
                })
              }
              className="text-[11px] text-sky-400 hover:text-sky-300 inline-flex items-center gap-1"
            >
              <Plus size={12} /> Add Effect
            </button>
          </div>

          {/* Card Ability Appearance & Icon */}
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 space-y-2">
            <div className="text-[11px] font-semibold text-amber-300">
              Card Display Style &amp; Custom Icon
            </div>
            <div className="grid sm:grid-cols-3 gap-2 items-center text-[11px]">
              <label className="text-slate-300 space-y-0.5">
                <span className="text-[10px] text-slate-400 block">Display Layout</span>
                <select
                  value={ab.displayStyle ?? 'short_box'}
                  onChange={(e) =>
                    updateAbility(abIdx, { displayStyle: e.target.value as AbilityDisplayStyle })
                  }
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                >
                  <option value="short_box">Short Box (Compact)</option>
                  <option value="full_box">Full Box (Expanded Text)</option>
                  <option value="banner">Ribbon Banner</option>
                  <option value="pill">Compact Pill Badge</option>
                  <option value="minimal">Minimal Text + Icon</option>
                </select>
              </label>
              <label className="text-slate-300 space-y-0.5">
                <span className="text-[10px] text-slate-400 block">Text Color</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={ab.textColor ?? '#fcd34d'}
                    onChange={(e) => updateAbility(abIdx, { textColor: e.target.value })}
                    className="flex-1 h-7 rounded bg-transparent cursor-pointer"
                  />
                  {ab.textColor && (
                    <button
                      type="button"
                      onClick={() => updateAbility(abIdx, { textColor: undefined })}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </label>
              <label className="text-slate-300 space-y-0.5">
                <span className="text-[10px] text-slate-400 block">Box / Border Tint</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={ab.accentColor ?? '#334155'}
                    onChange={(e) => updateAbility(abIdx, { accentColor: e.target.value })}
                    className="flex-1 h-7 rounded bg-transparent cursor-pointer"
                  />
                  {ab.accentColor && (
                    <button
                      type="button"
                      onClick={() => updateAbility(abIdx, { accentColor: undefined })}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </label>
            </div>
            <IconRefPicker
              worldId={world.id}
              label="Ability Icon / Image (Lucide, URL, or Upload)"
              value={ab.icon}
              color={ab.textColor ?? '#fcd34d'}
              onChange={(icon) => updateAbility(abIdx, { icon })}
            />
          </div>

          {/* Casting / Attack Visual FX */}
          <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-purple-300 inline-flex items-center gap-1">
                <Sparkles size={12} /> Casting / Attack Visual FX
              </span>
              <select
                value={ab.visualEffect?.kind ?? 'none'}
                onChange={(e) => {
                  const kind = e.target.value as AbilityVisualEffectKind;
                  updateAbility(abIdx, {
                    visualEffect:
                      kind === 'none'
                        ? { kind: 'none' }
                        : {
                            particleStyle: 'orb',
                            color: '#38bdf8',
                            secondaryColor: '#ffffff',
                            ...(ab.visualEffect ?? {}),
                            kind,
                          },
                  });
                }}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                <option value="none">None (Default)</option>
                <option value="particle">Particle Effect (Beam / Orb / Bolt)</option>
                <option value="animated_image">Animated PNG / GIF Overlay</option>
              </select>
            </div>

            {!world.settings.featureToggles.abilityVisualEffects && (
              <div className="text-[10px] text-slate-500">
                Note: Ability Visual FX are currently OFF in World Settings &rarr; Feature Toggles (default).
              </div>
            )}

            {ab.visualEffect?.kind === 'particle' && (
              <div className="grid sm:grid-cols-3 gap-2 items-center pt-1">
                <label className="text-[11px] text-slate-300 space-y-0.5">
                  <span className="text-[10px] text-slate-400 block">Particle Shape</span>
                  <select
                    value={ab.visualEffect.particleStyle ?? 'orb'}
                    onChange={(e) =>
                      updateAbility(abIdx, {
                        visualEffect: {
                          ...ab.visualEffect!,
                          kind: 'particle',
                          particleStyle: e.target.value as AbilityParticleStyle,
                        },
                      })
                    }
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs"
                  >
                    <option value="beam">Radiant Beam</option>
                    <option value="orb">Energy Orb</option>
                    <option value="bolt">Lightning Bolt</option>
                  </select>
                </label>
                <label className="text-[11px] text-slate-300 space-y-0.5">
                  <span className="text-[10px] text-slate-400 block">Core Color</span>
                  <input
                    type="color"
                    value={ab.visualEffect.color ?? '#38bdf8'}
                    onChange={(e) =>
                      updateAbility(abIdx, {
                        visualEffect: {
                          ...ab.visualEffect!,
                          kind: 'particle',
                          color: e.target.value,
                        },
                      })
                    }
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="text-[11px] text-slate-300 space-y-0.5">
                  <span className="text-[10px] text-slate-400 block">Highlight Color</span>
                  <input
                    type="color"
                    value={ab.visualEffect.secondaryColor ?? '#ffffff'}
                    onChange={(e) =>
                      updateAbility(abIdx, {
                        visualEffect: {
                          ...ab.visualEffect!,
                          kind: 'particle',
                          secondaryColor: e.target.value,
                        },
                      })
                    }
                    className="w-full h-7 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            )}

            {ab.visualEffect?.kind === 'animated_image' && (
              <ImageRefPicker
                worldId={world.id}
                label="Animated Effect Image"
                value={ab.visualEffect.image}
                onChange={(image) =>
                  updateAbility(abIdx, {
                    visualEffect: {
                      ...ab.visualEffect!,
                      kind: 'animated_image',
                      image,
                    },
                  })
                }
                previewName={`${ab.name} FX`}
              />
            )}
          </div>

          {/* Summary Text */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-400">Card Rules Text</span>
              <label className="text-[10px] text-slate-400 inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(ab.manualDescription)}
                  onChange={(e) => updateAbility(abIdx, { manualDescription: e.target.checked })}
                />
                Manual Override
              </label>
            </div>
            <input
              type="text"
              value={ab.description}
              readOnly={!ab.manualDescription}
              onChange={(e) => updateAbility(abIdx, { description: e.target.value })}
              className={`w-full px-2 py-1 rounded text-xs border ${
                ab.manualDescription
                  ? 'bg-slate-950 border-slate-600 text-slate-100'
                  : 'bg-slate-950/50 border-slate-800 text-slate-300'
              }`}
            />
          </div>
        </div>
      ))}
    </div>
  );
};
