import React from 'react';

export interface InsightCardProps {
    title: string;
    items: string[];
    borderColor: string;
    textColor: string;
    icon: React.ReactNode;
}

export const InsightCard: React.FC<InsightCardProps> = ({ title, items, borderColor, textColor, icon }) => {
    if (!items || items.length === 0) return null;
    
    return (
        <div className={`relative border-2 ${borderColor} rounded-3xl p-6 pt-10 bg-white dark:bg-slate-900 flex-1 min-w-[280px] shadow-sm hover:shadow-md transition-shadow`}>
            <div className={`absolute -top-5 left-6 bg-white dark:bg-slate-900 border-2 ${borderColor} ${textColor} font-black px-4 py-2 rounded-2xl uppercase tracking-widest text-xs shadow-sm whitespace-nowrap z-10 flex items-center gap-2`}>
                {icon}
                {title}
            </div>
            <ul className="space-y-4">
                {items.map((item, i) => {
                    // Clean up the item text
                    const cleanItem = item.replace(/^[*•-]\s*/, '');
                    
                    // Split by bold markdown if present (e.g., **Title:** Description)
                    const parts = item.split('**');
                    
                    if (parts.length >= 3) {
                        // Format: "Title: Description" (where Title was bolded)
                        const boldText = parts[1].replace(/:$/, ''); // Remove trailing colon from bold part
                        const restText = parts[2].trim().replace(/^:\s*/, ''); // Remove leading colon from description
                        
                        return (
                            <li key={i} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed flex gap-3 text-left group">
                                <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${borderColor.replace('border-', 'bg-')} group-hover:scale-125 transition-transform`} />
                                <span>
                                    <span className="font-bold text-slate-900 dark:text-white">{boldText}:</span> {restText}
                                </span>
                            </li>
                        );
                    } else {
                        // Fallback for non-bolded items
                        return (
                            <li key={i} className="text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed flex gap-3 text-left group">
                                <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${borderColor.replace('border-', 'bg-')} group-hover:scale-125 transition-transform`} />
                                <span>{cleanItem}</span>
                            </li>
                        );
                    }
                })}
            </ul>
        </div>
    );
};
