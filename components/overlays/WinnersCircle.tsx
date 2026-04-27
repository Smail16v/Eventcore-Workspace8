
import React from 'react';
import { Trophy, RefreshCw, MapPin } from 'lucide-react';
import { SurveyResponse, Project } from '../../types';
import Loader from '../Loader';

interface WinnersCircleProps {
    winners: SurveyResponse[];
    isDrawing: boolean;
    onDraw: () => void;
    onReset: () => void;
    prizeMapping?: Project['prizeMapping'];
    resolvedLocations: Record<string, string>;
    questionId: string;
    allQuestions: any[];
}

export const WinnersCircle: React.FC<WinnersCircleProps> = ({ 
    winners, isDrawing, onDraw, onReset, prizeMapping, resolvedLocations, questionId, allQuestions 
}) => {
    if (winners.length === 0) return null;

    const getWinnerName = (resp: SurveyResponse) => prizeMapping?.nameQuestionId && resp[prizeMapping.nameQuestionId] ? resp[prizeMapping.nameQuestionId] : 'Anonymous Attendee';
    const getWinnerLocation = (resp: SurveyResponse) => { const code = prizeMapping?.locationQuestionId ? resp[prizeMapping.locationQuestionId] : null; if (code && resolvedLocations[code]) return resolvedLocations[code]; return code || 'Location not provided'; };
    const getWinnerPhone = (resp: SurveyResponse) => { const raw = String(resp[prizeMapping?.phoneQuestionId || questionId] || ''); const cleaned = raw.replace(/\D/g, ''); if (cleaned.length === 10) return cleaned.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3'); return raw || '-'; };
    const getWinnerEmail = (resp: SurveyResponse) => { if (prizeMapping?.emailQuestionId && resp[prizeMapping.emailQuestionId]) return resp[prizeMapping.emailQuestionId]; return '-'; };
    const getWinnerAge = (resp: SurveyResponse) => { if (prizeMapping?.ageQuestionId && resp[prizeMapping.ageQuestionId]) return resp[prizeMapping.ageQuestionId]; return getDemoValue(resp, 'age'); };
    const getWinnerGender = (resp: SurveyResponse) => { if (prizeMapping?.genderQuestionId && resp[prizeMapping.genderQuestionId]) return resp[prizeMapping.genderQuestionId]; return getDemoValue(resp, 'gender'); };
    const getDemoValue = (resp: SurveyResponse, keyword: string) => { const q = allQuestions.find(q => q.text.toLowerCase().includes(keyword.toLowerCase())); return q ? resp[q.id] : '-'; };

    return (
      <div className="mb-8 border-2 border-amber-100 dark:border-amber-900/30 rounded-[28px] bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/10 dark:to-orange-900/10 overflow-hidden shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
        <div className="p-6 border-b border-amber-100 dark:border-amber-900/30 flex items-center justify-between bg-white dark:bg-slate-900/50">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm"> <Trophy className="w-6 h-6" /> </div>
            <div>
              <h3 className="text-base font-black text-amber-700 dark:text-amber-400 uppercase tracking-widest leading-none mb-1">Winners Circle</h3>
              <p className="text-[10px] text-amber-600/60 dark:text-amber-500/50 font-bold uppercase tracking-tighter">Randomly selected from valid entries</p>
            </div>
          </div>
          <div className="flex gap-2"> <button onClick={onDraw} disabled={isDrawing} className="p-2 hover:bg-amber-100 dark:hover:bg-amber-900/40 rounded-xl text-amber-600 transition-colors disabled:opacity-50">{isDrawing ? <Loader minimal className="w-5 h-5" /> : <RefreshCw className="w-5 h-5" />}</button> </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-amber-50/30 dark:bg-amber-900/10 text-[10px] uppercase text-amber-700/50 dark:text-amber-500/50 font-black tracking-widest border-b border-amber-50 dark:border-amber-900/20">
              <tr><th className="py-4 px-6">Winner</th><th className="py-4 px-4">Age</th><th className="py-4 px-4">Gender</th><th className="py-4 px-4">Phone</th><th className="py-4 px-6 text-right">Email</th></tr>
            </thead>
            <tbody className="divide-y divide-amber-50/50 dark:divide-amber-900/20">
              {winners.map((winner, idx) => (
                <tr key={idx} className="bg-white/50 dark:bg-slate-900/50 hover:bg-amber-50/30 transition-colors">
                  <td className="py-4 px-6"><div><span className="font-bold text-slate-900 dark:text-white block leading-none mb-1">{getWinnerName(winner)}</span><span className="flex items-center gap-1 text-[10px] text-blue-500 font-medium uppercase italic"><MapPin className="w-2.5 h-2.5" /> {getWinnerLocation(winner)}</span></div></td>
                  <td className="py-4 px-4 text-slate-600 dark:text-slate-400 font-bold">{getWinnerAge(winner)}</td><td className="py-4 px-4 text-slate-600 dark:text-slate-400 font-bold">{getWinnerGender(winner)}</td><td className="py-4 px-4 font-mono text-xs text-amber-600 dark:text-amber-400 font-black">{getWinnerPhone(winner)}</td><td className="py-4 px-6 text-right text-slate-500 dark:text-slate-500 font-medium text-xs truncate max-w-[150px]">{getWinnerEmail(winner)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 bg-white/30 dark:bg-slate-900/30 text-right border-t border-amber-50 dark:border-amber-900/20"> <button onClick={onReset} className="text-[10px] font-black uppercase tracking-widest text-amber-700/60 dark:text-amber-500/60 hover:text-amber-600 transition-colors">Clear Winners</button> </div>
      </div>
    );
};
