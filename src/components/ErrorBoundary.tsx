import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || '予期しないエラーが発生しました。' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF7F0] dark:bg-[#121815] p-6">
          <div className="max-w-md w-full bg-[#FFFDF8] dark:bg-[#1A241F] border border-[#DDD5C5] dark:border-[#2E3E36] rounded-xl p-8 text-center">
            <h1 className="font-mincho text-2xl font-bold text-[#1B4332] dark:text-[#7BB094] mb-3">
              画面の表示中に問題が発生しました
            </h1>
            <p className="text-sm text-[#55615A] dark:text-[#B4BEB8] mb-6 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#1B4332] text-[#FAF7F0] text-sm font-medium rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
            >
              アプリを再読み込み
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
