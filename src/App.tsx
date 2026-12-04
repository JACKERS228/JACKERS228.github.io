import React, { useEffect } from 'react';
import { AppShell } from './components/layout/AppShell';
import { EcosystemRosterView } from './features/ecosystem/EcosystemRosterView';
import { FactionsEventsView } from './features/ecosystem/FactionsEventsView';
import { FreeBattleView } from './features/ecosystem/FreeBattleView';
import { LineageTreeView } from './features/ecosystem/LineageTreeView';
import { MemorialChronicleView } from './features/ecosystem/MemorialChronicleView';
import { WorldBossesView } from './features/ecosystem/WorldBossesView';
import { WorldSettingsView } from './features/settings/WorldSettingsView';
import { CardCreatorView } from './features/studio/CardCreatorView';
import { EquipmentStudioView } from './features/studio/EquipmentStudioView';
import { InstantStudioView } from './features/studio/InstantStudioView';
import { PetStudioView } from './features/studio/PetStudioView';
import { SynergyStudioView } from './features/studio/SynergyStudioView';
import { AuctionHouseView } from './features/tcg/AuctionHouseView';
import { BattleArenaView } from './features/tcg/BattleArenaView';
import { BoxSetDesignerView } from './features/tcg/BoxSetDesignerView';
import { CareerView } from './features/tcg/CareerView';
import { CollectionBinderView } from './features/tcg/CollectionBinderView';
import { DeckBuilderView } from './features/tcg/DeckBuilderView';
import { PackDesignerView } from './features/tcg/PackDesignerView';
import { PackOpenerView } from './features/tcg/PackOpenerView';
import { RulesetEditorView } from './features/tcg/RulesetEditorView';
import { SetTrackerView } from './features/tcg/SetTrackerView';
import { useGameStore } from './store/useGameStore';

export const App: React.FC = () => {
  const { initialized, activeWorld, activeRealm, activeSubTab, init } = useGameStore();

  useEffect(() => {
    void init();
  }, [init]);

  if (!initialized || !activeWorld) {
    return (
      <div className="min-h-screen bg-[#0b0e17] text-slate-200 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-xl bg-amber-500 animate-pulse" />
          <div className="text-sm font-semibold">Loading Card Maker Simulator...</div>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    if (activeRealm === 'settings') {
      return <WorldSettingsView />;
    }

    if (activeRealm === 'studio') {
      if (activeSubTab === 'pets') return <PetStudioView />;
      if (activeSubTab === 'equipment') return <EquipmentStudioView />;
      if (activeSubTab === 'instants') return <InstantStudioView />;
      if (activeSubTab === 'synergies') return <SynergyStudioView />;
      if (activeSubTab === 'box_sets') return <BoxSetDesignerView />;
      return <CardCreatorView />;
    }

    if (activeRealm === 'tcg') {
      if (activeSubTab === 'packs_design') return <PackDesignerView />;
      if (activeSubTab === 'box_sets') return <BoxSetDesignerView />;
      if (activeSubTab === 'packs_open') return <PackOpenerView />;
      if (activeSubTab === 'auction_house') return <AuctionHouseView />;
      if (activeSubTab === 'collection') return <CollectionBinderView />;
      if (activeSubTab === 'sets_tracker') return <SetTrackerView />;
      if (activeSubTab === 'decks') return <DeckBuilderView />;
      if (activeSubTab === 'rulesets') return <RulesetEditorView />;
      if (activeSubTab === 'arena') return <BattleArenaView />;
      if (activeSubTab === 'career') return <CareerView />;
      return <PackOpenerView />;
    }

    if (activeRealm === 'ecosystem') {
      if (activeSubTab === 'free_battle') return <FreeBattleView />;
      if (activeSubTab === 'lineages') return <LineageTreeView />;
      if (activeSubTab === 'bosses') return <WorldBossesView />;
      if (activeSubTab === 'factions') return <FactionsEventsView />;
      if (activeSubTab === 'memorial') return <MemorialChronicleView />;
      return <EcosystemRosterView />;
    }

    return <CardCreatorView />;
  };

  return <AppShell>{renderContent()}</AppShell>;
};

export default App;
