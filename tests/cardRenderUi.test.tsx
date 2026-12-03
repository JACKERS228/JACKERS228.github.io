import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { createSampleUniverse } from '../src/data/sampleUniverse';
import { CardBackRenderer, resolveCardBack } from '../src/components/cards/CardBackRenderer';
import { CardRenderer } from '../src/components/cards/CardRenderer';
import { CardStackWrapper } from '../src/components/cards/CardStackWrapper';
import { CurrencyAmount } from '../src/components/common/CurrencyBadge';
import { Box3DObject } from '../src/components/media/Box3DObject';
import type { FoilStyle } from '../src/types';

const ALL_FOILS: FoilStyle[] = [
  'none',
  'shimmer',
  'holo',
  'prismatic',
  'gold',
  'nebula',
  'ember',
  'frost',
  'void',
  'stained_glass',
  'chromatic_pulse',
];

describe('CardRenderer corner badge & foil isolation', () => {
  it('renders quantityBadge outside overflow-hidden .card-foil-layer across all 11 foil styles', () => {
    const world = createSampleUniverse();
    const card = world.studio.cards[0];

    for (const foil of ALL_FOILS) {
      world.settings.rarities[0].foilStyle = foil;
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      act(() => {
        root.render(
          <CardRenderer
            kind="character"
            entity={card}
            world={world}
            size="md"
            quantityBadge={3}
          />
        );
      });

      const rootCardEl = container.firstElementChild as HTMLElement;
      expect(rootCardEl).not.toBeNull();
      expect(rootCardEl.className).toContain('overflow-visible');

      const badge = Array.from(container.querySelectorAll('div')).find(
        (el) => el.textContent === 'x3'
      );
      expect(badge).toBeDefined();
      expect(badge?.className).toContain('z-30');

      // Badge must NOT sit inside .card-foil-layer so it is never clipped
      const foilLayer = container.querySelector('.card-foil-layer');
      if (foil !== 'none') {
        expect(foilLayer).not.toBeNull();
        expect(foilLayer?.contains(badge!)).toBe(false);
      }

      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('supports crisp fill sizing without blur transform downscaling for binder pockets', () => {
    const world = createSampleUniverse();
    const card = world.studio.cards[0];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <CardRenderer
          kind="character"
          entity={card}
          world={world}
          size="fill"
          quantityBadge={1}
        />
      );
    });

    const rootCardEl = container.firstElementChild as HTMLElement;
    expect(rootCardEl.className).toContain('w-full');
    expect(rootCardEl.style.transform).toBe('');

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders full-art variation cards, custom ability colors/styles, and stacked backing cards for count > 1', () => {
    const world = createSampleUniverse();
    const card = {
      ...world.studio.cards[0],
      abilities: [
        {
          ...world.studio.cards[0].abilities[0],
          displayStyle: 'full_box' as const,
          textColor: '#38bdf8',
          accentColor: '#0ea5e9',
          icon: { kind: 'lucide' as const, value: 'Flame' },
        },
      ],
    };

    const fullArtVar = world.settings.variations.find((v) => v.isFullArt) ?? world.settings.variations[0];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <CardStackWrapper count={4} accentColor="#f59e0b">
          <CardRenderer
            kind="character"
            entity={card}
            world={world}
            variationId={fullArtVar.id}
            size="md"
            quantityBadge={4}
          />
        </CardStackWrapper>
      );
    });

    const stackLayers = container.querySelectorAll('[data-stack-layer]');
    expect(stackLayers.length).toBe(3); // capped at 3 backing panes for count 4
    expect(container.textContent).toContain(card.abilities[0].name);
    expect(container.textContent).toContain('x4');

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('auto-adjusts flavor text alongside abilities, centers <4 stats, expands >4 stats, and supports stat placements/styles', () => {
    const world = createSampleUniverse();
    const card = {
      ...world.studio.cards[0],
      lore: 'Forged from dying starlight at the edge of the Obsidian Rift.',
    };

    // Case 1: 2 stats (<4) centered, bubble style, 1 ability + flavor text both visible
    world.settings.stats = world.settings.stats.slice(0, 2);
    world.settings.cardAppearance!.statBottomStyle = 'bubble';
    card.abilities = [world.studio.cards[0].abilities[0]];

    const c1 = document.createElement('div');
    document.body.appendChild(c1);
    const r1 = createRoot(c1);
    act(() => {
      r1.render(<CardRenderer kind="character" entity={card} world={world} size="md" />);
    });

    expect(c1.querySelector('[data-card-lore]')?.textContent).toContain('Forged from dying starlight');
    expect(c1.querySelector('[data-stats-layout="centered"]')).not.toBeNull();
    expect(c1.querySelectorAll('[data-stat-style="bubble"]').length).toBe(2);
    act(() => { r1.unmount(); });
    c1.remove();

    // Case 2: 6 stats (>4), top_header + image_pane + 5 bottom stats (no truncation at 4!)
    const world6 = createSampleUniverse();
    world6.settings.stats.push(
      { id: 'stat_wil', name: 'Will', shortLabel: 'WIL', color: '#c084fc', min: 0, max: 99, defaultValue: 4, battleRole: 'custom', cardPlacement: 'top_header', overlayShape: 'capsule' },
      { id: 'stat_lck', name: 'Luck', shortLabel: 'LCK', color: '#22c55e', min: 0, max: 99, defaultValue: 3, battleRole: 'custom', cardPlacement: 'image_pane', overlayShape: 'box' },
      { id: 'stat_res', name: 'Resolve', shortLabel: 'RES', color: '#38bdf8', min: 0, max: 99, defaultValue: 5, battleRole: 'custom', cardPlacement: 'bottom' },
    );
    world6.settings.cardAppearance!.statBottomStyle = 'box';

    const c2 = document.createElement('div');
    document.body.appendChild(c2);
    const r2 = createRoot(c2);
    act(() => {
      r2.render(<CardRenderer kind="character" entity={world6.studio.cards[0]} world={world6} size="md" />);
    });

    expect(c2.querySelector('[data-top-stat="stat_wil"]')).not.toBeNull();
    expect(c2.querySelector('[data-image-stat="stat_lck"]')).not.toBeNull();
    expect(c2.querySelectorAll('[data-stat-item]').length).toBe(5);
    expect(c2.querySelector('[data-stat-style="box"]')).not.toBeNull();
    act(() => { r2.unmount(); });
    c2.remove();
  });

  it('supports toggling card type icon, taxonomy replaceTextWithIcon, and Set vs Universal card backs', () => {
    const world = createSampleUniverse();
    const card = { ...world.studio.cards[0], showTypeIcon: false };
    world.settings.classes[0].icon = { kind: 'lucide', value: 'Flame' };
    world.settings.classes[0].replaceTextWithIcon = true;
    card.classId = world.settings.classes[0].id;

    const c = document.createElement('div');
    document.body.appendChild(c);
    const r = createRoot(c);
    act(() => {
      r.render(<CardRenderer kind="character" entity={card} world={world} size="md" />);
    });

    expect(c.querySelector('[data-card-type-icon]')).toBeNull();
    // Class text label replaced with icon, aria-label/title preserved
    const clsSpan = c.querySelector(`[aria-label="${world.settings.classes[0].name}"]`);
    expect(clsSpan).not.toBeNull();
    expect(clsSpan?.textContent).toBe('');
    act(() => { r.unmount(); });
    c.remove();

    // Set card back vs universal override
    const setId = world.settings.sets[0].id;
    world.settings.sets[0].cardBack = {
      backgroundColor: '#3b0764',
      accentColor: '#e879f9',
      pattern: 'starfield',
      label: 'SETBACK',
    };
    world.settings.cardAppearance!.universalCardBackOverride = false;
    expect(resolveCardBack(world, setId).label).toBe('SETBACK');

    world.settings.cardAppearance!.universalCardBack = {
      backgroundColor: '#111827',
      accentColor: '#fbbf24',
      pattern: 'ornate',
      label: 'UNIV',
    };
    world.settings.cardAppearance!.universalCardBackOverride = true;
    expect(resolveCardBack(world, setId).label).toBe('UNIV');

    const cbContainer = document.createElement('div');
    document.body.appendChild(cbContainer);
    const rBack = createRoot(cbContainer);
    act(() => {
      rBack.render(<CardBackRenderer world={world} setId={setId} size="sm" />);
    });
    expect(cbContainer.textContent).toContain('UNIV');
    act(() => { rBack.unmount(); });
    cbContainer.remove();
  });

  it('renders side_left_top / side_right_top stat rails, 3D card backs, and 3D Box3DObject glow-pop + collector sides', () => {
    const world = createSampleUniverse();
    world.settings.featureToggles.card3DTilt = true;
    world.settings.cardAppearance!.universalCardBackOverride = true;
    world.settings.cardAppearance!.universalCardBack = {
      backgroundColor: '#1e1b4b',
      accentColor: '#38bdf8',
      pattern: 'geometric',
      label: 'BACK3D',
    };

    if (world.settings.stats.length >= 2) {
      world.settings.stats[0] = {
        ...world.settings.stats[0],
        cardPlacement: 'side_left_top',
        overlayShape: 'rounded_box',
      };
      world.settings.stats[1] = {
        ...world.settings.stats[1],
        cardPlacement: 'side_right_top',
        overlayShape: 'capsule',
      };
    }

    const cardContainer = document.createElement('div');
    document.body.appendChild(cardContainer);
    const cardRoot = createRoot(cardContainer);
    act(() => {
      cardRoot.render(
        <CardRenderer
          kind="character"
          entity={world.studio.cards[0]}
          world={world}
          size="md"
        />
      );
    });

    expect(cardContainer.querySelector('[data-side-stat-rail="left"]')).not.toBeNull();
    expect(cardContainer.querySelector('[data-side-stat-rail="right"]')).not.toBeNull();
    expect(cardContainer.querySelector('[data-side-stat="stat_hp"]')).not.toBeNull();
    expect(cardContainer.textContent).toContain('BACK3D');

    act(() => { cardRoot.unmount(); });
    cardContainer.remove();

    // 3D Collector Box with promo inset, title sides, and glow-pop opening (without box-lid-open)
    const boxContainer = document.createElement('div');
    document.body.appendChild(boxContainer);
    const boxRoot = createRoot(boxContainer);
    act(() => {
      boxRoot.render(
        <Box3DObject
          variant="collector_box"
          title="Mythic Collector Box"
          accentColor="#f59e0b"
          wrap3D={{ pattern: 'metallic', sideDisplayMode: 'title' }}
          promoPreview={<div>FEATURED_PROMO</div>}
          isOpening
        />
      );
    });

    expect(boxContainer.querySelector('.object3d-glow-pop')).not.toBeNull();
    expect(boxContainer.querySelector('.object3d-ring-burst')).not.toBeNull();
    expect(boxContainer.querySelector('.box-lid-open')).toBeNull();
    expect(boxContainer.textContent).toContain('FEATURED_PROMO');
    expect(boxContainer.textContent).toContain('Mythic Collector Box');
    expect(boxContainer.textContent).toContain('Sealed Edition');

    // Verify decoupled pop wrapper & 3D prism preserve orientation and hide backfaces
    const popWrapper = boxContainer.querySelector('.object3d-glow-pop') as HTMLElement;
    expect(popWrapper.style.transformStyle).toBe('preserve-3d');
    const prism = boxContainer.querySelector('[data-box3d-prism="true"]') as HTMLElement;
    expect(prism).not.toBeNull();
    expect(popWrapper.contains(prism)).toBe(true);
    expect(prism.style.transformStyle).toBe('preserve-3d');
    expect(prism.style.transform).toContain('rotateX(');
    expect(prism.style.transform).toContain('rotateY(');

    const faces = Array.from(prism.children) as HTMLElement[];
    expect(faces.length).toBe(6);
    for (const face of faces) {
      expect(face.style.backfaceVisibility).toBe('hidden');
      expect(Number(face.style.opacity)).toBeGreaterThanOrEqual(0.95);
      expect(face.style.backgroundColor).not.toBe('');
    }

    act(() => { boxRoot.unmount(); });
    boxContainer.remove();
  });

  it('places 3D booster counts just above title and shows collector box detailed promo on hover', () => {
    const bpContainer = document.createElement('div');
    document.body.appendChild(bpContainer);
    const bpRoot = createRoot(bpContainer);
    act(() => {
      bpRoot.render(
        <Box3DObject
          variant="booster_pack"
          title="Nova Booster"
          accentColor="#38bdf8"
          topBadge={<div>12 in pool • 5 CARDS</div>}
        />
      );
    });

    const badgeSlot = bpContainer.querySelector('[data-booster-counts-above-title="true"]');
    expect(badgeSlot).not.toBeNull();
    expect(badgeSlot?.textContent).toContain('12 in pool');
    expect(badgeSlot?.nextElementSibling?.textContent).toBe('Nova Booster');
    act(() => { bpRoot.unmount(); });
    bpContainer.remove();

    const cbContainer = document.createElement('div');
    document.body.appendChild(cbContainer);
    const cbRoot = createRoot(cbContainer);
    act(() => {
      cbRoot.render(
        <Box3DObject
          variant="collector_box"
          title="Royal Collector Box"
          accentColor="#f59e0b"
          promoDetailPreview={<div>DETAILED_PROMO_CARD</div>}
        />
      );
    });

    expect(cbContainer.querySelector('[data-promo-hover-detail="true"]')).toBeNull();
    const hitTarget = cbContainer.firstElementChild as HTMLElement;
    act(() => {
      hitTarget.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50, clientY: 50 }));
    });
    const detail = cbContainer.querySelector('[data-promo-hover-detail="true"]');
    expect(detail).not.toBeNull();
    expect(detail?.textContent).toContain('Featured Promo');
    expect(detail?.textContent).toContain('DETAILED_PROMO_CARD');

    act(() => {
      hitTarget.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(cbContainer.querySelector('[data-promo-hover-detail="true"]')).toBeNull();

    act(() => { cbRoot.unmount(); });
    cbContainer.remove();
  });

  it('hides colored outline, inner frame, emblem, and label when custom card back image is defined and restores them when removed', () => {
    const world = createSampleUniverse();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <CardBackRenderer
          world={world}
          size="md"
          backOverride={{
            backgroundColor: '#1e1b4b',
            accentColor: '#f59e0b',
            pattern: 'ornate',
            label: 'CUSTOM_BACK',
            image: { kind: 'url', value: 'https://example.com/custom-back.png' },
          }}
        />
      );
    });

    const elWithImg = container.querySelector('[data-card-back="true"]') as HTMLElement;
    expect(elWithImg).not.toBeNull();
    expect(elWithImg.getAttribute('data-custom-card-back-image')).toBe('true');
    expect(elWithImg.className).not.toContain('border-2');
    expect(elWithImg.style.borderColor).toBe('');
    expect(container.querySelector('[data-card-back-frame="true"]')).toBeNull();
    expect(container.querySelector('[data-card-back-emblem="true"]')).toBeNull();
    expect(container.textContent).not.toContain('CUSTOM_BACK');

    // Removing the custom image restores colored outline, ornate frame, emblem, and label
    act(() => {
      root.render(
        <CardBackRenderer
          world={world}
          size="md"
          backOverride={{
            backgroundColor: '#1e1b4b',
            accentColor: '#f59e0b',
            pattern: 'ornate',
            label: 'CUSTOM_BACK',
            image: undefined,
          }}
        />
      );
    });

    const elRestored = container.querySelector('[data-card-back="true"]') as HTMLElement;
    expect(elRestored.getAttribute('data-custom-card-back-image')).toBeNull();
    expect(elRestored.className).toContain('border-2');
    expect(elRestored.style.borderColor).not.toBe('');
    expect(container.querySelector('[data-card-back-frame="true"]')).not.toBeNull();
    expect(container.querySelector('[data-card-back-emblem="true"]')).not.toBeNull();
    expect(container.textContent).toContain('CUSTOM_BACK');

    act(() => { root.unmount(); });
    container.remove();
  });

  it('supports iconDisplayMode (both, icon_only, label_only) on taxonomies, elements, and currencies', () => {
    const world = createSampleUniverse();
    const card = { ...world.studio.cards[0] };
    world.settings.classes[0].icon = { kind: 'lucide', value: 'Flame' };
    card.classId = world.settings.classes[0].id;
    card.elementId = world.settings.elements[0].id;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // 1. label_only hides icons on class & element and renders their labels
    world.settings.classes[0].iconDisplayMode = 'label_only';
    world.settings.elements[0].iconDisplayMode = 'label_only';
    act(() => {
      root.render(<CardRenderer kind="character" entity={card} world={world} size="md" />);
    });
    const clsLabelOnly = container.querySelector(`[aria-label="${world.settings.classes[0].name}"]`) as HTMLElement;
    expect(clsLabelOnly).not.toBeNull();
    expect(clsLabelOnly.textContent).toContain(world.settings.classes[0].name);
    expect(clsLabelOnly.querySelector('svg')).toBeNull();

    const elemLabelOnly = container.querySelector('[data-element-badge="true"]') as HTMLElement;
    expect(elemLabelOnly).not.toBeNull();
    expect(elemLabelOnly.textContent).toContain(world.settings.elements[0].name);
    expect(elemLabelOnly.querySelector('svg')).toBeNull();

    // 2. both shows icon + label on class & element
    world.settings.classes[0].iconDisplayMode = 'both';
    world.settings.elements[0].iconDisplayMode = 'both';
    act(() => {
      root.render(<CardRenderer kind="character" entity={card} world={world} size="md" />);
    });
    const clsBoth = container.querySelector(`[aria-label="${world.settings.classes[0].name}"]`) as HTMLElement;
    expect(clsBoth.textContent).toContain(world.settings.classes[0].name);
    expect(clsBoth.querySelector('svg')).not.toBeNull();

    const elemBoth = container.querySelector('[data-element-badge="true"]') as HTMLElement;
    expect(elemBoth.textContent).toContain(world.settings.elements[0].name);
    expect(elemBoth.querySelector('svg')).not.toBeNull();

    // 3. icon_only shows icon and hides text
    world.settings.classes[0].iconDisplayMode = 'icon_only';
    world.settings.elements[0].iconDisplayMode = 'icon_only';
    act(() => {
      root.render(<CardRenderer kind="character" entity={card} world={world} size="md" />);
    });
    const clsIconOnly = container.querySelector(`[aria-label="${world.settings.classes[0].name}"]`) as HTMLElement;
    expect(clsIconOnly.textContent).toBe('');
    expect(clsIconOnly.querySelector('svg')).not.toBeNull();

    const elemIconOnly = container.querySelector('[data-element-badge="true"]') as HTMLElement;
    expect(elemIconOnly.textContent).toBe('');
    expect(elemIconOnly.querySelector('svg')).not.toBeNull();

    // 4. CurrencyAmount respects label_only, icon_only, and both
    const baseCur = { ...world.settings.currencies[0] };
    act(() => {
      root.render(<CurrencyAmount currency={{ ...baseCur, iconDisplayMode: 'label_only' }} amount={50} />);
    });
    expect(container.querySelector('svg')).toBeNull();
    expect(container.textContent).toContain(baseCur.name);

    act(() => {
      root.render(<CurrencyAmount currency={{ ...baseCur, iconDisplayMode: 'icon_only' }} amount={50} />);
    });
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).not.toContain(baseCur.name);

    act(() => {
      root.render(<CurrencyAmount currency={{ ...baseCur, iconDisplayMode: 'both' }} amount={50} />);
    });
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).toContain(baseCur.name);

    act(() => { root.unmount(); });
    container.remove();
  });
});
