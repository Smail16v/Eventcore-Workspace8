
import React from 'react';
import { Trophy } from 'lucide-react';

interface Props {
    data: any[];
    activeFilters: string[];
    onToggleFilter?: (val: string) => void;
}

const MEDALS = {
    1: {
        img: "https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/gold-medal-svgrepo-com.svg?alt=media&token=4663c22e-96e4-45a0-a027-396cf1c1035b",
        color: "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-700",
        text: "text-yellow-700 dark:text-yellow-400",
        label: "Gold"
    },
    2: {
        img: "https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/silver-medal-svgrepo-com.svg?alt=media&token=c91508e4-7553-4c0f-a6a9-ef4fcbbc9ef3",
        color: "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
        text: "text-slate-600 dark:text-slate-400",
        label: "Silver"
    },
    3: {
        img: "https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/bronze-medal-svgrepo-com.svg?alt=media&token=3c882ffa-4448-4344-a9c1-0c01a5b05122",
        color: "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800",
        text: "text-orange-700 dark:text-orange-400",
        label: "Bronze"
    }
};

export const RankingChart: React.FC<Props> = ({ data, activeFilters, onToggleFilter }) => {
    // Helper to find the item at a specific rank position
    const getRankItem = (position: number) => data.find(d => d.rankPosition === position);

    const renderRankCard = (position: 1 | 2 | 3) => {
        const item = getRankItem(position);
        const config = MEDALS[position];
        const filterVal = item ? (item.filterArg || item.name) : '';
        const isSelected = item ? activeFilters.includes(filterVal) : false;
        const hasActiveFilters = activeFilters.length > 0;
        const shouldDim = hasActiveFilters && !isSelected;

        if (!item) {
            return (
                <div className="flex-1 flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 opacity-60 min-h-[320px]">
                    <img src={config.img} alt={config.label} className="w-20 h-20 mb-3 opacity-50 grayscale" />
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">No Data</span>
                </div>
            );
        }

        return (
            <div 
                onClick={() => onToggleFilter && onToggleFilter(filterVal)}
                className={`flex-1 flex flex-col items-center rounded-2xl border-2 transition-all duration-300 cursor-pointer group relative overflow-hidden ${
                    isSelected 
                    ? 'bg-brand-50 dark:bg-brand-900/20 border-brand-500 shadow-lg scale-[1.02]' 
                    : `${config.color} hover:shadow-md hover:scale-[1.01]`
                } ${shouldDim ? 'opacity-30 grayscale' : 'opacity-100'}`}
            >
                {isSelected && (
                    <div className="absolute top-3 right-3 w-3 h-3 bg-brand-500 rounded-full animate-pulse z-10"></div>
                )}

                {/* Icon Section - Increased size */}
                <div className="flex-1 flex items-center justify-center w-full py-10">
                    <div className="relative transform transition-transform group-hover:scale-110 duration-500">
                        <img 
                            src={config.img} 
                            alt={`${config.label} Medal`} 
                            className="w-32 h-32 drop-shadow-sm" 
                        />
                        <div className="absolute -bottom-2 -right-2 bg-white dark:bg-slate-900 shadow-sm border border-slate-100 dark:border-slate-800 rounded-full w-10 h-10 flex items-center justify-center font-black text-sm text-slate-700 dark:text-slate-300">
                            #{position}
                        </div>
                    </div>
                </div>

                {/* Text Section - Full Width, Bigger Text */}
                <div className="w-full bg-white/40 dark:bg-black/20 backdrop-blur-sm border-t border-black/5 dark:border-white/5 py-5 px-3 text-center min-h-[110px] flex flex-col justify-center">
                    <h4 className={`text-xl md:text-2xl font-black leading-tight mb-2 line-clamp-2 ${isSelected ? 'text-brand-700 dark:text-brand-300' : 'text-slate-800 dark:text-white'}`}>
                        {item.name}
                    </h4>
                    
                    <div className="flex items-center justify-center gap-2">
                        <div className={`px-3 py-1 rounded-lg text-xs font-bold bg-white/60 dark:bg-black/20 ${isSelected ? 'text-brand-600' : config.text}`}>
                            Score: {item.score}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="w-full flex flex-col md:flex-row gap-4 md:gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 py-4">
            {renderRankCard(1)}
            {renderRankCard(2)}
            {renderRankCard(3)}
        </div>
    );
};
