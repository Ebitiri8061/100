import React from 'react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HomeView } from './views/HomeView';
import { MemorizeView } from './views/MemorizeView';
import { QuizView } from './views/QuizView';
import { KimarijiView } from './views/KimarijiView';
import { PracticeView } from './views/PracticeView';
import { NpcBattleView } from './views/NpcBattleView';
import { OnlineBattleView } from './views/OnlineBattleView';
import { WeakPoemsView } from './views/WeakPoemsView';
import { RecordsView } from './views/RecordsView';
import { PoemListView } from './views/PoemListView';
import { SettingsView } from './views/SettingsView';

function AppShell() {
  const { activeView, toast } = useApp();

  const renderView = () => {
    switch (activeView) {
      case 'home':
        return <HomeView />;
      case 'memorize':
        return <MemorizeView />;
      case 'quiz':
        return <QuizView />;
      case 'kimariji':
        return <KimarijiView />;
      case 'practice':
        return <PracticeView />;
      case 'npc':
        return <NpcBattleView />;
      case 'online':
      case 'team':
        return <OnlineBattleView />;
      case 'weak':
        return <WeakPoemsView />;
      case 'records':
        return <RecordsView />;
      case 'list':
        return <PoemListView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#121815] text-[#1C2420] dark:text-[#F3EFE6] transition-colors">
      <Header />
      <main>{renderView()}</main>
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
