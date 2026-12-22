import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { POEMS } from '../data/poems';

const MODE_LABELS: Record<string, string> = {
  practice: '札取り練習',
  'npc-solo': 'NPC個人戦',
  'npc-team': 'NPCチーム戦',
  'online-solo': 'オンライン個人戦',
  'online-team': 'オンラインチーム戦',
};

export function RecordsView() {
  const { memorizedCount, progress, matches, studyLogs } = useApp();

  const stats = useMemo(() => {
    const values = Object.values(progress);
    const totalCorrect = values.reduce((a, p) => a + (p.correctCount || 0), 0);
    const totalWrong = values.reduce((a, p) => a + (p.wrongCount || 0), 0);
    const quizAccuracy =
      totalCorrect + totalWrong > 0
        ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100)
        : 0;

    const npcMatches = matches.filter((m) => m.mode === 'npc-solo' || m.mode === 'npc-team');
    const npcWins = npcMatches.filter((m) => m.won).length;
    const npcWinRate = npcMatches.length ? Math.round((npcWins / npcMatches.length) * 100) : 0;

    const onlineSolo = matches.filter((m) => m.mode === 'online-solo');
    const onlineSoloWinRate = onlineSolo.length
      ? Math.round((onlineSolo.filter((m) => m.won).length / onlineSolo.length) * 100)
      : 0;

    const onlineTeam = matches.filter((m) => m.mode === 'online-team');
    const onlineTeamWinRate = onlineTeam.length
      ? Math.round((onlineTeam.filter((m) => m.won).length / onlineTeam.length) * 100)
      : 0;

    const teamWins = matches.filter(
      (m) => (m.mode === 'npc-team' || m.mode === 'online-team') && m.won,
    ).length;

    const totalBattles = matches.filter((m) => m.mode !== 'practice').length;
    const totalWins = matches.filter((m) => m.mode !== 'practice' && m.won).length;
    const bestStreak = matches.reduce((mx, m) => Math.max(mx, m.maxStreak || 0), 0);

    return {
      quizAccuracy,
      npcWinRate,
      onlineSoloWinRate,
      onlineTeamWinRate,
      teamWins,
      totalBattles,
      totalWins,
      bestStreak,
    };
  }, [matches, progress]);

  const weeklyChartData = useMemo(() => {
    const out: { label: string; studied: number; quiz: number }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const log = studyLogs[key];
      out.push({
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        studied: log?.studiedCount || 0,
        quiz: log?.quizCount || 0,
      });
    }
    return out;
  }, [studyLogs]);

  const kimarijiBreakdown = useMemo(() => {
    return ([1, 2, 3, 4, 5, 6] as const).map((len) => {
      const group = POEMS.filter((p) => p.kimarijiLength === len);
      const mem = group.filter((p) => progress[p.id]?.memorized).length;
      return {
        label: `${len}字`,
        暗記済: mem,
        未暗記: group.length - mem,
      };
    });
  }, [progress]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-8">
      <div>
        <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
          学習記録・対戦記録
        </h1>
        <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
          暗記率、クイズ正答率、個人戦・チーム戦それぞれの勝率をまとめて確認できます。
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">暗記率</p>
          <p className="font-mono-num text-3xl font-bold text-[#1B4332] dark:text-[#8CC6A7] mt-1">
            {memorizedCount}%
          </p>
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mt-1">{memorizedCount} / 100首</p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">クイズ正答率</p>
          <p className="font-mono-num text-3xl font-bold text-[#B08D3A] dark:text-[#E5C97B] mt-1">
            {stats.quizAccuracy}%
          </p>
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mt-1">最高連続 {stats.bestStreak}</p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">総対戦 / 総勝利</p>
          <p className="font-mono-num text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6] mt-1">
            {stats.totalBattles}
            <span className="text-base font-normal text-[#6B6355] dark:text-[#9CA8A0]">
              {' '}
              / {stats.totalWins}勝
            </span>
          </p>
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mt-1">NPC勝率 {stats.npcWinRate}%</p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">オンライン勝率</p>
          <p className="font-mono-num text-xl font-bold text-[#9B2C2C] dark:text-[#E58A8A] mt-2">
            個人 {stats.onlineSoloWinRate}% · チーム {stats.onlineTeamWinRate}%
          </p>
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mt-1">チーム戦勝利 {stats.teamWins}回</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-5 space-y-4">
          <h2 className="font-mincho text-lg font-bold">直近7日間の学習量</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="studied" name="学習回数" fill="#1B4332" radius={[4, 4, 0, 0]} />
                <Bar dataKey="quiz" name="クイズ解答" fill="#B08D3A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-5 space-y-4">
          <h2 className="font-mincho text-lg font-bold">決まり字別 暗記状況</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={kimarijiBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="暗記済" stackId="a" fill="#1B4332" />
                <Bar dataKey="未暗記" stackId="a" fill="#DDD5C5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Match history */}
      <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAE2D3] dark:border-[#2A3830]">
          <h2 className="font-mincho text-lg font-bold">対戦履歴</h2>
        </div>
        {matches.length === 0 ? (
          <p className="p-6 text-sm text-[#5E6862] dark:text-[#A4B0A9]">
            まだ対戦履歴がありません。
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4EFE4] dark:bg-[#141D18] text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                <tr>
                  <th className="py-3 px-4">結果</th>
                  <th className="py-3 px-3">種別</th>
                  <th className="py-3 px-3">形式</th>
                  <th className="py-3 px-3">得点</th>
                  <th className="py-3 px-3">取得</th>
                  <th className="py-3 px-4">日時</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830]">
                {matches.map((m) => (
                  <tr key={m.id}>
                    <td
                      className={[
                        'py-3 px-4 font-semibold whitespace-nowrap',
                        m.isDraw
                          ? 'text-[#B08D3A]'
                          : m.won
                            ? 'text-[#1B4332] dark:text-[#8CC6A7]'
                            : 'text-[#9B2C2C] dark:text-[#E58A8A]',
                      ].join(' ')}
                    >
                      {m.isDraw ? '引分' : m.won ? '勝利' : '敗北'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{MODE_LABELS[m.mode] || m.mode}</td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                      {m.ruleSet === 'competitive' ? '本格競技' : 'ゲームモード'}
                    </td>
                    <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                      {typeof m.teamScore === 'number' && typeof m.opponentScore === 'number'
                        ? `${m.teamScore} - ${m.opponentScore} (個人${m.playerScore})`
                        : m.playerScore}
                    </td>
                    <td className="py-3 px-3 font-mono-num whitespace-nowrap">{m.cardsTaken}枚</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-[#6B6355] dark:text-[#9CA8A0] whitespace-nowrap">
                      {new Date(m.playedAt).toLocaleString('ja-JP', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
