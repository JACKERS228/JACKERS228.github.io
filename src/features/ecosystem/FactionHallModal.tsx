import React, { useState } from 'react';
import { Award, Crown, Plus, Shield, Skull, Swords, Trash2, Trophy, Users, X } from 'lucide-react';
import { AbilityBuilder } from '../../components/cards/AbilityBuilder';
import { ArtworkDisplay, IconDisplay } from '../../components/media/MediaDisplay';
import { IconRefPicker } from '../../components/media/MediaPicker';
import {
  getEcosystemCharacterDisplayName,
  getEffectiveEcosystemStats,
} from '../../engine/ecosystemCombatEngine';
import type { Faction, FactionRoleDef, WorldData } from '../../types';
import { makeId } from '../../utils/id';

interface FactionHallModalProps {
  world: WorldData;
  faction: Faction;
  onUpdateFaction: (next: Faction) => void;
  onClose: () => void;
}

export const FactionHallModal: React.FC<FactionHallModalProps> = ({
  world,
  faction,
  onUpdateFaction,
  onClose,
}) => {
  const { ecosystem, settings, studio } = world;
  const [tab, setTab] = useState<'stats' | 'hierarchy'>('stats');
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [privInput, setPrivInput] = useState('');

  const members = ecosystem.characters.filter((c) => faction.memberCharacterIds.includes(c.id));
  const livingMembers = members.filter((m) => m.alive);
  const fallenMembers = members.filter((m) => !m.alive);
  const totalWins = members.reduce((s, m) => s + m.record.wins, 0);
  const totalLosses = members.reduce((s, m) => s + m.record.losses, 0);
  const totalBosses = members.reduce((s, m) => s + m.record.bossesSlain, 0);
  const totalTourneys = members.reduce((s, m) => s + m.record.tournamentsWon, 0);
  const avgLevel =
    members.length > 0
      ? (members.reduce((s, m) => s + (m.level ?? 1), 0) / members.length).toFixed(1)
      : '0';

  const combinedPower = livingMembers.reduce((sum, m) => {
    const eff = getEffectiveEcosystemStats(m, world);
    return sum + Object.values(eff).reduce((a, b) => a + b, 0);
  }, 0);

  const roles = [...(faction.roles ?? [])].sort((a, b) => a.rankOrder - b.rankOrder);
  const editingRole = editingRoleId ? roles.find((r) => r.id === editingRoleId) : undefined;
  const memberRoles = faction.memberRoles ?? {};

  const createRole = () => {
    const role: FactionRoleDef = {
      id: makeId('role'),
      name: `Tier ${roles.length + 1} Officer`,
      rankOrder: roles.length + 1,
      color: faction.color,
      icon: { kind: 'lucide', value: 'Shield' },
      description: 'Grants specialized authority and combat bonuses to assigned members.',
      statBonuses: settings.stats[1] ? { [settings.stats[1].id]: 2 } : {},
      abilities: [],
      privileges: ['Faction Banner Access'],
    };
    onUpdateFaction({ ...faction, roles: [...roles, role] });
    setEditingRoleId(role.id);
    setTab('hierarchy');
  };

  const patchRole = (role: FactionRoleDef) => {
    onUpdateFaction({
      ...faction,
      roles: roles.map((r) => (r.id === role.id ? role : r)),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-[#111624] border-2 shadow-2xl overflow-hidden" style={{ borderColor: faction.color }}>
        {/* Immersive Banner Header */}
        <div className="relative h-40 shrink-0 overflow-hidden bg-slate-950">
          {faction.bannerImage ? (
            <ArtworkDisplay
              image={faction.bannerImage}
              name={faction.name}
              accentColor={faction.color}
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle at top center, ${faction.color}55, #0b0e17 85%)`,
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#111624] via-black/45 to-black/30" />
          <div className="relative z-10 h-full px-6 py-4 flex items-end justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center border-2 shadow-xl shrink-0"
                style={{ borderColor: faction.color, backgroundColor: `${faction.color}30` }}
              >
                <IconDisplay icon={faction.emblem} size={32} color={faction.color} />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-white">{faction.name} — Faction Hall</h2>
                <p className="text-xs italic text-slate-300">&ldquo;{faction.motto}&rdquo;</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-black/60 hover:bg-slate-800 text-slate-200 border border-white/15"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-3">
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setTab('stats')}
              className={`px-3.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 ${
                tab === 'stats' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
              }`}
            >
              <Trophy size={13} /> Faction Statistics &amp; Overview
            </button>
            <button
              type="button"
              onClick={() => setTab('hierarchy')}
              className={`px-3.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 ${
                tab === 'hierarchy' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
              }`}
            >
              <Crown size={13} /> Hierarchy &amp; Custom Roles ({roles.length})
            </button>
          </div>
          {tab === 'hierarchy' && (
            <button
              type="button"
              onClick={createRole}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1"
            >
              <Plus size={13} /> Add Hierarchy Role
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'stats' && (
            <>
              {/* KPI Stat Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Living Members', val: livingMembers.length, color: 'text-emerald-300', icon: Users },
                  { label: 'Fallen Legends', val: fallenMembers.length, color: 'text-rose-300', icon: Skull },
                  { label: 'Avg Level', val: `Lv.${avgLevel}`, color: 'text-sky-300', icon: Award },
                  { label: 'Combat Power', val: combinedPower, color: 'text-amber-300', icon: Swords },
                  { label: 'Victories / Losses', val: `${totalWins}W / ${totalLosses}L`, color: 'text-emerald-200', icon: Trophy },
                  { label: 'Bosses & Cups', val: `${totalBosses}B / ${totalTourneys}C`, color: 'text-purple-300', icon: Shield },
                ].map((k, i) => {
                  const Icon = k.icon;
                  return (
                    <div key={i} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Icon size={11} /> {k.label}
                      </div>
                      <div className={`text-lg font-black ${k.color}`}>{k.val}</div>
                    </div>
                  );
                })}
              </div>

              {/* Diplomacy Stances */}
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                <div className="text-xs font-bold text-slate-200">Diplomatic Relations</div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {ecosystem.factions
                    .filter((f) => f.id !== faction.id)
                    .map((other) => {
                      const stance = faction.diplomacy[other.id] ?? 'neutral';
                      return (
                        <div key={other.id} className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center gap-2">
                          <span className="font-semibold" style={{ color: other.color }}>{other.name}:</span>
                          <select
                            value={stance}
                            onChange={(e) =>
                              onUpdateFaction({
                                ...faction,
                                diplomacy: {
                                  ...faction.diplomacy,
                                  [other.id]: e.target.value as 'allied' | 'neutral' | 'war',
                                },
                              })
                            }
                            className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px]"
                          >
                            <option value="allied">Allied</option>
                            <option value="neutral">Neutral</option>
                            <option value="war">At War</option>
                          </select>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Roster Power Leaderboard */}
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                <div className="text-xs font-bold text-slate-200">Member Standings &amp; Assigned Roles</div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {members.map((m) => {
                    const card = studio.cards.find((c) => c.id === m.cardId);
                    const mName = getEcosystemCharacterDisplayName(m, world);
                    const assignedRole = roles.find((r) => r.id === memberRoles[m.id]);
                    return (
                      <div key={m.id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-700 shrink-0">
                          <ArtworkDisplay image={m.customImageOverride ?? card?.image} name={mName} accentColor={assignedRole?.color ?? faction.color} />
                        </div>
                        <div className="min-w-0 flex-1 text-xs">
                          <div className="font-bold text-slate-100 truncate">
                            {mName} {!m.alive && '(Fallen)'}
                          </div>
                          <div className="text-[10px]" style={{ color: assignedRole?.color ?? '#94a3b8' }}>
                            {assignedRole ? assignedRole.name : 'Unranked Member'} • Lv.{m.level ?? 1}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {m.record.wins}W / {m.record.losses}L • {m.record.bossesSlain} Bosses
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'hierarchy' && (
            <div className="space-y-5">
              {/* Visual Tiered Hierarchy Ladder */}
              {roles.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                  No custom Hierarchy Roles defined yet. Click &ldquo;Add Hierarchy Role&rdquo; to create ranks with custom privileges, stat bonuses, and battle abilities!
                </div>
              ) : (
                <div className="space-y-3">
                  {roles.map((role) => {
                    const holders = members.filter((m) => memberRoles[m.id] === role.id);
                    return (
                      <div
                        key={role.id}
                        className="rounded-xl bg-slate-950/75 border-2 p-4 space-y-3"
                        style={{ borderColor: role.color }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/15"
                              style={{ backgroundColor: `${role.color}25` }}
                            >
                              <IconDisplay icon={role.icon} size={16} color={role.color} />
                            </span>
                            <div>
                              <div className="text-sm font-extrabold" style={{ color: role.color }}>
                                Rank #{role.rankOrder}: {role.name}
                              </div>
                              <div className="text-[11px] text-slate-400">{role.description}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setEditingRoleId(editingRoleId === role.id ? null : role.id)}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold"
                            >
                              {editingRoleId === role.id ? 'Close Editor' : 'Edit Bonuses & Abilities'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateFaction({
                                  ...faction,
                                  roles: roles.filter((r) => r.id !== role.id),
                                })
                              }
                              className="p-1.5 rounded bg-rose-950/60 text-rose-300"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Bonuses & Privileges Pills */}
                        <div className="flex flex-wrap gap-1.5 text-[10px]">
                          {Object.entries(role.statBonuses).map(([sid, amt]) => {
                            const st = settings.stats.find((s) => s.id === sid);
                            if (!st || amt === 0) return null;
                            return (
                              <span key={sid} className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-bold">
                                +{amt} {st.shortLabel}
                              </span>
                            );
                          })}
                          {role.abilities.map((ab) => (
                            <span key={ab.id} className="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-200 font-bold">
                              Ability: {ab.name}
                            </span>
                          ))}
                          {role.privileges.map((priv, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200">
                              Privilege: {priv}
                            </span>
                          ))}
                        </div>

                        {/* Holders */}
                        <div className="text-xs flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] text-slate-400">Assigned Members:</span>
                          {holders.length === 0 ? (
                            <span className="text-[11px] text-slate-500 italic">Vacant</span>
                          ) : (
                            holders.map((h) => (
                              <span key={h.id} className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-100 font-semibold">
                                {getEcosystemCharacterDisplayName(h, world)}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Member -> Role Assignment Table */}
              {members.length > 0 && roles.length > 0 && (
                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-sky-300">Assign Hierarchy Roles to Members</div>
                  <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                    {members.map((m) => (
                      <div key={m.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100 truncate">
                          {getEcosystemCharacterDisplayName(m, world)}
                        </span>
                        <select
                          value={memberRoles[m.id] ?? ''}
                          onChange={(e) => {
                            const nextMap = { ...memberRoles };
                            if (!e.target.value) delete nextMap[m.id];
                            else nextMap[m.id] = e.target.value;
                            onUpdateFaction({ ...faction, memberRoles: nextMap });
                          }}
                          className="px-2 py-1 rounded bg-slate-950 border border-slate-700"
                        >
                          <option value="">Unranked Member</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              #{r.rankOrder} {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Role Editor */}
              {editingRole && (
                <div className="rounded-xl bg-slate-900/90 border border-amber-500/40 p-4 space-y-3 text-xs">
                  <div className="font-bold text-amber-300">Editing Role: {editingRole.name}</div>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={editingRole.name}
                      onChange={(e) => patchRole({ ...editingRole, name: e.target.value })}
                      className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                    />
                    <input
                      type="number"
                      min={1}
                      value={editingRole.rankOrder}
                      onChange={(e) => patchRole({ ...editingRole, rankOrder: Math.max(1, Number(e.target.value) || 1) })}
                      className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                      title="Rank Order"
                    />
                    <input
                      type="color"
                      value={editingRole.color}
                      onChange={(e) => patchRole({ ...editingRole, color: e.target.value })}
                      className="w-full h-8 rounded bg-transparent cursor-pointer"
                    />
                  </div>
                  <input
                    type="text"
                    value={editingRole.description}
                    onChange={(e) => patchRole({ ...editingRole, description: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                    placeholder="Role description"
                  />
                  <IconRefPicker
                    worldId={world.id}
                    label="Role Icon"
                    value={editingRole.icon}
                    color={editingRole.color}
                    onChange={(icon) => patchRole({ ...editingRole, icon })}
                  />

                  <div>
                    <div className="font-bold text-emerald-300 mb-1">Stat Bonuses for Role Holders</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {settings.stats.map((st) => (
                        <label key={st.id} className="p-1.5 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-1">
                          <span style={{ color: st.color }} className="font-bold">{st.shortLabel}</span>
                          <input
                            type="number"
                            value={editingRole.statBonuses[st.id] ?? 0}
                            onChange={(e) =>
                              patchRole({
                                ...editingRole,
                                statBonuses: { ...editingRole.statBonuses, [st.id]: Number(e.target.value) || 0 },
                              })
                            }
                            className="w-12 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-right font-bold"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-bold text-amber-200">Custom Role Privileges</div>
                    <div className="flex flex-wrap gap-1.5">
                      {editingRole.privileges.map((pr, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 inline-flex items-center gap-1">
                          {pr}
                          <button
                            type="button"
                            onClick={() =>
                              patchRole({
                                ...editingRole,
                                privileges: editingRole.privileges.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-rose-400"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add custom privilege (e.g. Veto War Declarations)..."
                        value={privInput}
                        onChange={(e) => setPrivInput(e.target.value)}
                        className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!privInput.trim()) return;
                          patchRole({
                            ...editingRole,
                            privileges: [...editingRole.privileges, privInput.trim()],
                          });
                          setPrivInput('');
                        }}
                        className="px-3 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 font-semibold"
                      >
                        Add Privilege
                      </button>
                    </div>
                  </div>

                  <AbilityBuilder
                    world={world}
                    abilities={editingRole.abilities}
                    onChange={(abilities) => patchRole({ ...editingRole, abilities })}
                    context="character"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
