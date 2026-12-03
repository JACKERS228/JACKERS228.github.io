import { describe, expect, it } from 'vitest';
import { createBlankWorld } from '../src/data/defaultWorld';
import { normalizeWorldData } from '../src/data/normalizeWorld';

describe('createBlankWorld & normalizeWorldData isolation', () => {
  it('creates an empty taxonomy blank world keeping only relationships and currencies, preserved across normalization', () => {
    const blank = createBlankWorld('True Blank');

    expect(blank.settings.rarities).toHaveLength(0);
    expect(blank.settings.stats).toHaveLength(0);
    expect(blank.settings.variations).toHaveLength(0);
    expect(blank.settings.elements).toHaveLength(0);
    expect(blank.settings.classes).toHaveLength(0);
    expect(blank.settings.races).toHaveLength(0);
    expect(blank.settings.traits).toHaveLength(0);
    expect(blank.settings.statuses).toHaveLength(0);
    expect(blank.settings.petCategories).toHaveLength(0);
    expect(blank.settings.equipmentSlots).toHaveLength(0);
    expect(blank.settings.bossTiers).toHaveLength(0);
    expect(blank.settings.sets).toHaveLength(0);

    // Keeps relationships and currencies
    expect(blank.settings.relationshipTypes.length).toBeGreaterThan(0);
    expect(blank.settings.currencies.length).toBeGreaterThan(0);

    // 3D card & object toggles default OFF
    expect(blank.settings.featureToggles.card3DTilt).toBe(false);
    expect(blank.settings.featureToggles.objects3D).toBe(false);

    // Re-normalizing (as happens on IndexedDB reload) must NOT refill deleted/blank arrays
    const reloaded = normalizeWorldData(blank);
    expect(reloaded.settings.rarities).toHaveLength(0);
    expect(reloaded.settings.stats).toHaveLength(0);
    expect(reloaded.settings.variations).toHaveLength(0);
    expect(reloaded.settings.sets).toHaveLength(0);
    expect(reloaded.settings.relationshipTypes.length).toBeGreaterThan(0);
    expect(reloaded.settings.currencies.length).toBeGreaterThan(0);
  });

  it('initializes and preserves custom app presentation settings across normalization', () => {
    const blank = createBlankWorld('Themed Blank');
    expect(blank.settings.presentation?.appName).toBe('Card Maker');
    expect(blank.settings.presentation?.windowBgColor).toBe('#0b0e17');
    expect(blank.settings.presentation?.fontFamily).toBe('inter');

    blank.settings.presentation = {
      ...blank.settings.presentation!,
      appName: 'Astral Vault',
      appSubtitle: 'Guild Archive',
      windowBgColor: '#13080c',
      primaryAccentColor: '#fb7185',
      fontFamily: 'serif',
      headingFontFamily: 'cinzel',
    };
    blank.settings.cardAppearance = {
      ...blank.settings.cardAppearance!,
      statBottomStyle: 'bubble',
      universalCardBackOverride: true,
    };

    const normalized = normalizeWorldData(blank);
    expect(normalized.settings.presentation?.appName).toBe('Astral Vault');
    expect(normalized.settings.presentation?.appSubtitle).toBe('Guild Archive');
    expect(normalized.settings.presentation?.windowBgColor).toBe('#13080c');
    expect(normalized.settings.presentation?.primaryAccentColor).toBe('#fb7185');
    expect(normalized.settings.presentation?.fontFamily).toBe('serif');
    expect(normalized.settings.presentation?.headingFontFamily).toBe('cinzel');
    expect(normalized.settings.cardAppearance?.statBottomStyle).toBe('bubble');
    expect(normalized.settings.cardAppearance?.universalCardBackOverride).toBe(true);
    expect(normalized.settings.cardAppearance?.cardTypeIcons.character.visible).toBe(true);
  });
});
