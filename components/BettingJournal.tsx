import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Save, TrendingUp, DollarSign, Activity, Filter, Download, Edit2, Table } from 'lucide-react';
import { Bet, BetResult, ConfidenceLevel } from '../types';
import { getBets, saveBet, deleteBet, getStartingBankroll, saveStartingBankroll } from '../services/journalService';
import { calculateStats, generateBankrollChartData } from '../utils/analytics';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

const BettingJournal: React.FC = () => {
  const [bets, setBets] = useState<Bet[]>([]);
  const [view, setView] = useState<'LIST' | 'ANALYTICS'>('LIST');
  const [showForm, setShowForm] = useState(false);
  const [initialBankroll, setInitialBankroll] = useState(10000);
  
  // Bankroll Edit State
  const [isEditingBankroll, setIsEditingBankroll] = useState(false);
  const [editBankrollValue, setEditBankrollValue] = useState('');

  // Form State
  const emptyBet: Bet = {
    id: '',
    date: new Date().toISOString().split('T')[0],
    sport: 'Football',
    league: '',
    match: '',
    selection: '',
    odds: 2.00,
    stake: 100,
    result: BetResult.PENDING,
    bookmaker: '',
    confidence: ConfidenceLevel.MEDIUM,
    marketType: 'Match Winner',
    emotionalState: 'Calm',
    notes: ''
  };
  const [formData, setFormData] = useState<Bet>(emptyBet);

  useEffect(() => {
    setBets(getBets());
    setInitialBankroll(getStartingBankroll());
  }, []);

  const stats = calculateStats(bets, initialBankroll);
  const chartData = generateBankrollChartData(bets, initialBankroll);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const betToSave = { ...formData, id: formData.id || crypto.randomUUID() };
    const updatedBets = saveBet(betToSave);
    setBets(updatedBets);
    setShowForm(false);
    setFormData(emptyBet);
  };

  const handleDelete = (id: string) => {
    if (confirm('Delete this bet record?')) {
        const updated = deleteBet(id);
        setBets(updated);
    }
  };

  const handleEdit = (bet: Bet) => {
    setFormData({
        ...emptyBet, // ensure new fields exist if editing old records
        ...bet
    });
    setShowForm(true);
  };

  const handleSaveBankroll = () => {
    const val = parseFloat(editBankrollValue);
    if (!isNaN(val) && val >= 0) {
      saveStartingBankroll(val);
      setInitialBankroll(val);
      setIsEditingBankroll(false);
    }
  };

  const exportData = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(bets));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "betting_journal.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  // Helper for Pivot Tables
  const calculateSegmentStats = (segmentBets: Bet[]) => {
    const settled = segmentBets.filter(b => b.result !== BetResult.PENDING);
    if (settled.length === 0) return { bets: 0, wins: 0, winRate: 0, profit: 0, avgOdds: 0 };
    
    let profit = 0;
    let wins = 0;
    let totalOdds = 0;

    settled.forEach(b => {
        totalOdds += b.odds;
        if (b.result === BetResult.WIN) {
            profit += (b.stake * b.odds) - b.stake;
            wins++;
        } else if (b.result === BetResult.LOSS) {
            profit -= b.stake;
        } else if (b.result === BetResult.HALF_WIN) {
            profit += ((b.stake * b.odds) - b.stake) / 2;
            wins += 0.5;
        } else if (b.result === BetResult.HALF_LOSS) {
            profit -= b.stake / 2;
        }
    });

    return {
        bets: settled.length,
        wins: wins,
        winRate: (wins / settled.length) * 100,
        profit: profit,
        avgOdds: totalOdds / settled.length
    };
  };

  const renderPivotTable = (title: string, data: any[], columns: { label: string, key: string, format?: (v: any) => React.ReactNode }[]) => (
    <div className="bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
        <div className="bg-slate-900/50 px-4 py-2 border-b border-slate-700 font-bold text-yellow-500 text-sm uppercase tracking-wider">
            {title}
        </div>
        <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-slate-500 font-medium border-b border-slate-700">
                    <tr>
                        {columns.map((col, i) => (
                            <th key={i} className={`px-3 py-2 ${i > 0 ? 'text-right' : ''}`}>{col.label}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                    {data.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-700/20">
                            {columns.map((col, j) => (
                                <td key={j} className={`px-3 py-2 text-slate-300 ${j > 0 ? 'text-right' : ''}`}>
                                    {col.format ? col.format(row[col.key]) : row[col.key]}
                                </td>
                            ))}
                        </tr>
                    ))}
                    {data.length === 0 && <tr><td colSpan={columns.length} className="px-3 py-4 text-center text-slate-600">No Data</td></tr>}
                </tbody>
            </table>
        </div>
    </div>
  );

  // Group Data for Pivots
  const getGroupedData = (key: keyof Bet | 'oddsRange') => {
    const groups: Record<string, Bet[]> = {};
    
    bets.forEach(bet => {
        let groupKey = '';
        if (key === 'oddsRange') {
            const o = bet.odds;
            if (o < 1.50) groupKey = '1.01 - 1.49';
            else if (o < 2.00) groupKey = '1.50 - 1.99';
            else if (o < 2.50) groupKey = '2.00 - 2.49';
            else if (o < 3.00) groupKey = '2.50 - 2.99';
            else if (o < 4.00) groupKey = '3.00 - 3.99';
            else groupKey = '4.00+';
        } else {
            groupKey = (bet[key] as string) || 'Unknown';
        }

        if (!groups[groupKey]) groups[groupKey] = [];
        groups[groupKey].push(bet);
    });

    return Object.keys(groups).map(g => {
        const s = calculateSegmentStats(groups[g]);
        return { label: g, ...s };
    }).sort((a, b) => b.bets - a.bets); // Sort by volume
  };

  return (
    <div className="space-y-6 animate-fade-in relative">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <h2 className="text-2xl font-bold text-slate-100">Professional Betting Journal</h2>
            <p className="text-slate-400 text-sm">Track, analyze, and optimize your betting performance.</p>
        </div>
        <div className="flex gap-2">
            <button onClick={() => setView('LIST')} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${view === 'LIST' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>Log</button>
            <button onClick={() => setView('ANALYTICS')} className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${view === 'ANALYTICS' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>Analytics</button>
            <button onClick={exportData} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-md text-slate-300 transition-colors"><Download size={18} /></button>
            <button onClick={() => { setFormData(emptyBet); setShowForm(true); }} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium flex items-center gap-2 transition-colors">
                <Plus size={16} /> New Bet
            </button>
        </div>
      </div>

      {/* Stats Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 relative group">
            <div className="flex justify-between items-center mb-1">
                <div className="text-xs text-slate-400 uppercase">Bankroll</div>
                <button 
                    onClick={() => {
                        setEditBankrollValue(initialBankroll.toString());
                        setIsEditingBankroll(true);
                    }}
                    className="p-1 hover:bg-slate-700 rounded text-slate-500 hover:text-blue-400 transition-colors"
                    title="Edit Starting Bankroll"
                >
                    <Edit2 size={14} />
                </button>
            </div>
            <div className="text-xl font-bold font-mono text-white">${stats.currentBankroll.toFixed(2)}</div>
            <div className="text-[10px] text-slate-500 mt-1">Start: ${initialBankroll.toFixed(0)}</div>
        </div>
        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
            <div className="text-xs text-slate-400 uppercase">Profit</div>
            <div className={`text-xl font-bold font-mono ${stats.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {stats.profit >= 0 ? '+' : ''}{stats.profit.toFixed(2)}
            </div>
        </div>
        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
            <div className="text-xs text-slate-400 uppercase">ROI</div>
            <div className={`text-xl font-bold font-mono ${stats.roi >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                {stats.roi.toFixed(2)}%
            </div>
        </div>
        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
            <div className="text-xs text-slate-400 uppercase">Win Rate</div>
            <div className="text-xl font-bold font-mono text-yellow-400">{stats.winRate.toFixed(1)}%</div>
        </div>
        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
            <div className="text-xs text-slate-400 uppercase">Max Drawdown</div>
            <div className="text-xl font-bold font-mono text-rose-400">-{stats.maxDrawdown.toFixed(2)}%</div>
        </div>
      </div>

      {/* Edit Bankroll Modal */}
      {isEditingBankroll && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-sm shadow-2xl">
                <h3 className="text-lg font-bold text-white mb-4">Set Starting Bankroll</h3>
                <p className="text-sm text-slate-400 mb-4">Enter your initial capital. All profits and losses will be calculated relative to this amount.</p>
                <input 
                    type="number" 
                    value={editBankrollValue} 
                    onChange={(e) => setEditBankrollValue(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white font-mono mb-4 focus:ring-2 focus:ring-blue-500 outline-none"
                    autoFocus
                    placeholder="e.g. 10000"
                />
                <div className="flex justify-end gap-2">
                    <button 
                        onClick={() => setIsEditingBankroll(false)}
                        className="px-3 py-1.5 rounded text-slate-400 hover:text-white text-sm"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleSaveBankroll}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm font-bold"
                    >
                        Update Bankroll
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* Bet Entry Modal/Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
                <div className="p-6 border-b border-slate-800 flex justify-between items-center">
                    <h3 className="text-lg font-bold text-white">{formData.id ? 'Edit Bet' : 'New Bet Entry'}</h3>
                    <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-white">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Date</label>
                            <input required type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Sport</label>
                            <input required list="sports" value={formData.sport} onChange={e => setFormData({...formData, sport: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                            <datalist id="sports"><option value="Football" /><option value="Tennis" /><option value="Basketball" /><option value="MMA" /></datalist>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">League</label>
                            <input type="text" value={formData.league} onChange={e => setFormData({...formData, league: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Bookmaker</label>
                            <input type="text" value={formData.bookmaker} onChange={e => setFormData({...formData, bookmaker: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                        </div>
                    </div>
                     <div>
                        <label className="block text-xs font-bold text-slate-400 mb-1">Match / Event</label>
                        <input required type="text" placeholder="e.g. Arsenal vs Liverpool" value={formData.match} onChange={e => setFormData({...formData, match: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                         <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Selection</label>
                            <input required type="text" placeholder="e.g. Home Win" value={formData.selection} onChange={e => setFormData({...formData, selection: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                        </div>
                         <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Market Type</label>
                            <select value={formData.marketType} onChange={e => setFormData({...formData, marketType: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white">
                                <option value="Match Winner">Match Winner (1X2)</option>
                                <option value="Over/Under">Over/Under</option>
                                <option value="Handicap">Handicap</option>
                                <option value="BTTS">Both Teams Score</option>
                                <option value="Correct Score">Correct Score</option>
                                <option value="Outright">Outright</option>
                                <option value="Props">Props</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Odds (Decimal)</label>
                            <input required type="number" step="0.01" value={formData.odds} onChange={e => setFormData({...formData, odds: parseFloat(e.target.value)})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white font-mono" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Stake ($)</label>
                            <input required type="number" step="1" value={formData.stake} onChange={e => setFormData({...formData, stake: parseFloat(e.target.value)})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white font-mono" />
                        </div>
                         <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Confidence</label>
                            <select value={formData.confidence} onChange={e => setFormData({...formData, confidence: e.target.value as ConfidenceLevel})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white">
                                <option value={ConfidenceLevel.HIGH}>High</option>
                                <option value={ConfidenceLevel.MEDIUM}>Medium</option>
                                <option value={ConfidenceLevel.LOW}>Low</option>
                            </select>
                        </div>
                    </div>
                     <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Result</label>
                            <select value={formData.result} onChange={e => setFormData({...formData, result: e.target.value as BetResult})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white">
                                <option value={BetResult.PENDING}>Pending</option>
                                <option value={BetResult.WIN}>Win</option>
                                <option value={BetResult.LOSS}>Loss</option>
                                <option value={BetResult.PUSH}>Push (Refund)</option>
                                <option value={BetResult.HALF_WIN}>Half Win</option>
                                <option value={BetResult.HALF_LOSS}>Half Loss</option>
                            </select>
                        </div>
                         <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Emotional State</label>
                            <select value={formData.emotionalState} onChange={e => setFormData({...formData, emotionalState: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white">
                                <option value="Calm">Calm (Standard)</option>
                                <option value="Confident">Confident</option>
                                <option value="Frustrated">Frustrated</option>
                                <option value="Chasing Losses">Chasing Losses</option>
                                <option value="Excited">Excited</option>
                                <option value="Tired">Tired</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-400 mb-1">Notes</label>
                        <input type="text" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-white" />
                    </div>
                    <div className="pt-4 flex justify-end gap-3">
                        <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded text-slate-300 hover:text-white">Cancel</button>
                        <button type="submit" className="px-6 py-2 bg-blue-600 hover:bg-blue-500 rounded text-white font-bold flex items-center gap-2">
                            <Save size={16} /> Save Record
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}

      {/* Main View Area */}
      {view === 'LIST' ? (
        <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-400">
                    <thead className="bg-slate-800 text-xs uppercase font-medium text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Sport/League</th>
                            <th className="px-4 py-3">Event</th>
                            <th className="px-4 py-3">Bet</th>
                            <th className="px-4 py-3 text-right">Odds</th>
                            <th className="px-4 py-3 text-right">Stake</th>
                            <th className="px-4 py-3 text-center">Result</th>
                            <th className="px-4 py-3 text-right">P/L</th>
                            <th className="px-4 py-3 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                        {bets.length === 0 ? (
                            <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-600">No bets recorded yet. Click "New Bet" to start.</td></tr>
                        ) : (
                            bets.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(bet => {
                                let pl = 0;
                                let plClass = 'text-slate-400';
                                if(bet.result === BetResult.WIN) { pl = (bet.stake * bet.odds) - bet.stake; plClass = 'text-emerald-400'; }
                                else if(bet.result === BetResult.LOSS) { pl = -bet.stake; plClass = 'text-rose-400'; }
                                else if(bet.result === BetResult.HALF_WIN) { pl = ((bet.stake * bet.odds) - bet.stake) / 2; plClass = 'text-emerald-400'; }
                                else if(bet.result === BetResult.HALF_LOSS) { pl = -bet.stake / 2; plClass = 'text-rose-400'; }

                                return (
                                    <tr key={bet.id} className="hover:bg-slate-800/50 transition-colors">
                                        <td className="px-4 py-3 whitespace-nowrap">{bet.date}</td>
                                        <td className="px-4 py-3">
                                            <div className="text-slate-200">{bet.sport}</div>
                                            <div className="text-xs text-slate-600">{bet.league}</div>
                                        </td>
                                        <td className="px-4 py-3 text-slate-300">{bet.match}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col">
                                                <span className="text-blue-300">{bet.selection}</span>
                                                <span className="text-[10px] text-slate-600">{bet.marketType}</span>
                                            </div>
                                            {bet.confidence === 'High' && <span className="ml-2 text-[10px] bg-blue-900/30 text-blue-400 px-1 rounded border border-blue-900/50">H</span>}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono">{bet.odds.toFixed(2)}</td>
                                        <td className="px-4 py-3 text-right font-mono text-slate-300">${bet.stake}</td>
                                        <td className="px-4 py-3 text-center">
                                            <span className={`text-xs px-2 py-1 rounded font-bold ${
                                                bet.result === 'WIN' ? 'bg-emerald-900/20 text-emerald-400' :
                                                bet.result === 'LOSS' ? 'bg-rose-900/20 text-rose-400' :
                                                bet.result === 'PENDING' ? 'bg-yellow-900/20 text-yellow-400' :
                                                'bg-slate-700 text-slate-300'
                                            }`}>{bet.result}</span>
                                        </td>
                                        <td className={`px-4 py-3 text-right font-mono font-bold ${plClass}`}>
                                            {bet.result === 'PENDING' ? '-' : `${pl >= 0 ? '+' : ''}${pl.toFixed(2)}`}
                                        </td>
                                        <td className="px-4 py-3 text-center flex justify-center gap-2">
                                            <button onClick={() => handleEdit(bet)} className="p-1 hover:text-blue-400 text-slate-500"><Save size={14}/></button>
                                            <button onClick={() => handleDelete(bet.id)} className="p-1 hover:text-rose-400 text-slate-500"><Trash2 size={14}/></button>
                                        </td>
                                    </tr>
                                )
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
      ) : (
        <div className="space-y-6">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
                <h3 className="text-lg font-bold text-slate-200 mb-4">Bankroll Growth</h3>
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData}>
                             <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                             <XAxis dataKey="name" stroke="#475569" hide />
                             <YAxis stroke="#475569" domain={['auto', 'auto']} />
                             <Tooltip 
                                contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b' }}
                                itemStyle={{ color: '#e2e8f0' }}
                             />
                             <Line type="stepAfter" dataKey="balance" stroke="#3b82f6" strokeWidth={2} dot={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
            
            {/* STRATEGY PERFORMANCE SEGMENTATION - PIVOT FRAMEWORK */}
            <div className="space-y-4">
                <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2 border-b border-slate-700 pb-2">
                    <Table className="text-blue-400" size={24}/>
                    STRATEGY PERFORMANCE SEGMENTATION - PIVOT FRAMEWORK
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Performance by Sport */}
                    {renderPivotTable("PERFORMANCE BY SPORT", getGroupedData('sport'), [
                        { label: 'Sport', key: 'label' },
                        { label: 'Bets', key: 'bets' },
                        { label: 'Wins', key: 'wins' },
                        { label: 'Win Rate', key: 'winRate', format: v => `${v.toFixed(2)}%` },
                        { label: 'Profit', key: 'profit', format: v => <span className={v >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{v >= 0 ? '+' : ''}{v.toFixed(0)}</span> }
                    ])}

                    {/* Performance by Market */}
                    {renderPivotTable("PERFORMANCE BY MARKET", getGroupedData('marketType'), [
                        { label: 'Market Type', key: 'label' },
                        { label: 'Bets', key: 'bets' },
                        { label: 'Win Rate', key: 'winRate', format: v => `${v.toFixed(2)}%` },
                        { label: 'Avg Odds', key: 'avgOdds', format: v => v.toFixed(2) },
                        { label: 'Profit', key: 'profit', format: v => <span className={v >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{v >= 0 ? '+' : ''}{v.toFixed(0)}</span> }
                    ])}

                     {/* Performance by Odds Range */}
                    {renderPivotTable("PERFORMANCE BY ODDS RANGE", getGroupedData('oddsRange'), [
                        { label: 'Odds Range', key: 'label' },
                        { label: 'Bets', key: 'bets' },
                        { label: 'Win Rate', key: 'winRate', format: v => `${v.toFixed(2)}%` },
                        { label: 'Profit', key: 'profit', format: v => <span className={v >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{v >= 0 ? '+' : ''}{v.toFixed(0)}</span> }
                    ])}

                    {/* Performance by Confidence */}
                    {renderPivotTable("PERFORMANCE BY CONFIDENCE", getGroupedData('confidence'), [
                        { label: 'Confidence', key: 'label' },
                        { label: 'Bets', key: 'bets' },
                        { label: 'Win Rate', key: 'winRate', format: v => `${v.toFixed(2)}%` },
                        { label: 'Profit', key: 'profit', format: v => <span className={v >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{v >= 0 ? '+' : ''}{v.toFixed(0)}</span> }
                    ])}

                    {/* Performance by Emotional State */}
                    {renderPivotTable("PERFORMANCE BY EMOTIONAL STATE", getGroupedData('emotionalState'), [
                        { label: 'Emotional State', key: 'label' },
                        { label: 'Bets', key: 'bets' },
                        { label: 'Win Rate', key: 'winRate', format: v => `${v.toFixed(2)}%` },
                        { label: 'Profit', key: 'profit', format: v => <span className={v >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{v >= 0 ? '+' : ''}{v.toFixed(0)}</span> }
                    ])}
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default BettingJournal;