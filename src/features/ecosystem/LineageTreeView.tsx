import React, { useEffect, useState } from 'react';
import { GitBranch, Heart, Link2 } from 'lucide-react';
import { InfoTooltip } from '../../components/common/InfoTooltip';
import { TaxonomyBadge } from '../../components/common/TaxonomyBadge';
import { ArtworkDisplay } from '../../components/media/MediaDisplay';
import { getEcosystemCharacterDisplayName } from '../../engine/ecosystemCombatEngine';
import { useGameStore } from '../../store/useGameStore';

export const LineageTreeView: React.FC = () => {
  const { activeWorld, updateEcosystem } = useGameStore();
  const [focusId, setFocusId] = useState('');
  const [linkChildId, setLinkChildId] = useState('');

  useEffect(() => {
    if (activeWorld && !focusId && activeWorld.ecosystem.characters.length > 0) {
      // Default to someone with parents or children if available
      const withLineage = activeWorld.ecosystem.characters.find(
        (c) => c.parentIds.length > 0 || c.childIds.length > 0
      );
      setFocusId(withLineage?.id ?? activeWorld.ecosystem.characters[0].id);
    }
  }, [activeWorld, focusId]);

  if (!activeWorld) return null;
  const { ecosystem, studio, settings } = activeWorld;
  const focus = ecosystem.characters.find((c) => c.id === focusId) ?? ecosystem.characters[0];

  if (!focus) {
    return (
      <div className="text-center text-sm text-slate-400 p-10">
        No characters in the Living Ecosystem yet.
      </div>
    );
  }

  const parents = focus.parentIds
    .map((id) => ecosystem.characters.find((c) => c.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const spouses = focus.spouseIds
    .map((id) => ecosystem.characters.find((c) => c.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const children = focus.childIds
    .map((id) => ecosystem.characters.find((c) => c.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const grandchildren = children.flatMap((ch) =>
    ch.childIds
      .map((id) => ecosystem.characters.find((c) => c.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
  );

  const renderNode = (char: typeof focus, badge: string, highlight = false) => {
    const base = studio.cards.find((c) => c.id === char.cardId);
    const name = getEcosystemCharacterDisplayName(char, activeWorld);
    return (
      <button
        key={char.id}
        type="button"
        onClick={() => setFocusId(char.id)}
        className={`w-48 p-2.5 rounded-xl border text-left transition flex items-center gap-2.5 ${
          highlight
            ? 'bg-emerald-950/50 border-emerald-400 shadow-lg shadow-emerald-500/15'
            : 'bg-[#131826] border-slate-700 hover:border-slate-500'
        }`}
      >
        <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-950 border border-slate-800 shrink-0">
          <ArtworkDisplay
            image={char.customImageOverride ?? base?.image}
            name={name}
            accentColor={char.alive ? '#34d399' : '#f43f5e'}
          />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">{badge}</div>
          <div className="text-xs font-bold text-slate-100 truncate">{name}</div>
          <div className="text-[10px] text-slate-400">
            {char.alive ? 'Alive' : 'Fallen'}
            {settings.featureToggles.characterAge && char.age !== undefined ? ` • Age ${char.age}` : ''}
          </div>
        </div>
      </button>
    );
  };

  const rels = ecosystem.relationships.filter((r) => r.charAId === focus.id || r.charBId === focus.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <GitBranch size={20} className="text-emerald-400" /> Lineages
            <InfoTooltip text="Inspect multi-generation parents, spouses, children, grandchildren, and relationship links." />
          </h2>
          <p className="text-xs text-slate-400">Click any character node to center the family graph.</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={focus.id}
            onChange={(e) => setFocusId(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold"
          >
            {ecosystem.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {getEcosystemCharacterDisplayName(c, activeWorld)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tree Generations */}
      <div className="rounded-xl bg-[#0e1320] border border-slate-800 p-6 space-y-6">
        {/* Parents */}
        <div className="space-y-2">
          <div className="text-center text-[10px] uppercase tracking-widest text-slate-500 font-bold">Parents</div>
          <div className="flex flex-wrap justify-center gap-4">
            {parents.length > 0 ? (
              parents.map((p) => renderNode(p, 'Parent'))
            ) : (
              <span className="text-xs text-slate-600 italic">No recorded parents</span>
            )}
          </div>
        </div>

        <div className="h-5 w-px bg-slate-700 mx-auto" />

        {/* Focused Character & Spouses */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          {renderNode(focus, 'Focused Character', true)}
          {spouses.map((sp) => (
            <React.Fragment key={sp.id}>
              <Heart size={18} className="text-rose-400 shrink-0" />
              {renderNode(sp, 'Spouse')}
            </React.Fragment>
          ))}
        </div>

        <div className="h-5 w-px bg-slate-700 mx-auto" />

        {/* Children */}
        <div className="space-y-2">
          <div className="text-center text-[10px] uppercase tracking-widest text-slate-500 font-bold">Children</div>
          <div className="flex flex-wrap justify-center gap-4">
            {children.length > 0 ? (
              children.map((ch) => renderNode(ch, 'Child'))
            ) : (
              <span className="text-xs text-slate-600 italic">No children linked</span>
            )}
          </div>
        </div>

        {grandchildren.length > 0 && (
          <>
            <div className="h-5 w-px bg-slate-700 mx-auto" />
            <div className="space-y-2">
              <div className="text-center text-[10px] uppercase tracking-widest text-slate-500 font-bold">Grandchildren</div>
              <div className="flex flex-wrap justify-center gap-4">
                {grandchildren.map((gc) => renderNode(gc, 'Grandchild'))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Quick Link Existing Character as Child + Social Bonds */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-2.5">
          <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
            <Link2 size={14} /> Link Existing Character as Child of {getEcosystemCharacterDisplayName(focus, activeWorld)}
          </div>
          <div className="flex gap-2">
            <select
              value={linkChildId}
              onChange={(e) => setLinkChildId(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs"
            >
              <option value="">Choose character...</option>
              {ecosystem.characters
                .filter((c) => c.id !== focus.id && !focus.childIds.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {getEcosystemCharacterDisplayName(c, activeWorld)}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!linkChildId}
              onClick={() => {
                if (!linkChildId) return;
                updateEcosystem((eco) => ({
                  ...eco,
                  characters: eco.characters.map((c) => {
                    if (c.id === focus.id) return { ...c, childIds: Array.from(new Set([...c.childIds, linkChildId])) };
                    if (c.id === linkChildId) return { ...c, parentIds: Array.from(new Set([...c.parentIds, focus.id])) };
                    return c;
                  }),
                }));
                setLinkChildId('');
              }}
              className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white disabled:opacity-40"
            >
              Link Child
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#131826] border border-slate-800 p-4 space-y-2">
          <div className="text-xs font-bold text-amber-300">Social Connections</div>
          {rels.length === 0 ? (
            <div className="text-xs text-slate-500">No social connections recorded yet.</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {rels.map((r) => {
                const otherId = r.charAId === focus.id ? r.charBId : r.charAId;
                const other = ecosystem.characters.find((c) => c.id === otherId);
                const rType = settings.relationshipTypes.find((rt) => rt.id === r.typeId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => other && setFocusId(other.id)}
                    className="px-2.5 py-1 rounded-full border text-xs inline-flex items-center gap-1.5"
                    style={{
                      borderColor: rType?.color ?? '#38bdf8',
                      backgroundColor: `${rType?.color ?? '#38bdf8'}20`,
                    }}
                  >
                    <strong style={{ color: rType?.labelColor ?? rType?.color ?? '#38bdf8' }}>
                      <TaxonomyBadge
                        icon={rType?.icon}
                        label={rType?.name ?? 'Bond'}
                        iconDisplayMode={rType?.iconDisplayMode}
                        replaceTextWithIcon={rType?.replaceTextWithIcon}
                        color={rType?.color ?? '#38bdf8'}
                        iconColor={rType?.iconColor}
                        labelColor={rType?.labelColor}
                        iconSize={11}
                      />:
                    </strong>
                    <span>{other ? getEcosystemCharacterDisplayName(other, activeWorld) : 'Unknown'}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
