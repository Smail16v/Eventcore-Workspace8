import React from 'react';
import { Project, CanonicalKey, QuestionDef } from '../../types';
import { Edit2, Trash2, AlertCircle, CheckCircle2, HelpCircle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, Cell } from 'recharts';

interface SchemaCardProps {
    question: QuestionDef;
    tags?: string[];
    onRemap: () => void;
    isDuplicate?: boolean;
}

export const getTagStyle = (tag: string) => {
    const hash = tag.split('').reduce((acc, char) => char.charCodeAt(0) + ((acc << 5) - acc), 0);
    const h = Math.abs(hash) % 360;
    return {
        backgroundColor: `hsla(${h}, 70%, 95%, 1)`,
        color: `hsla(${h}, 70%, 30%, 1)`,
        borderColor: `hsla(${h}, 70%, 85%, 1)`
    };
};

export const SchemaCard: React.FC<SchemaCardProps> = ({
    question,
    tags = [],
    onRemap,
    isDuplicate = false
}) => {
    const [isHovered, setIsHovered] = React.useState(false);

    const borderClass = isDuplicate
        ? 'border-red-400 dark:border-red-500 hover:border-red-500 dark:hover:border-red-400'
        : 'border-slate-200 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-700';

    return (
        <div
            className={`relative p-3 rounded-xl border bg-white dark:bg-slate-900 shadow-sm transition-all duration-200 group ${borderClass}`}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className="flex items-start justify-between mb-2 gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                        {question.id}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400 uppercase">
                        {question.type}
                    </span>
                </div>
            </div>
            <div className="text-xs text-slate-700 dark:text-slate-300 font-medium line-clamp-2 mb-2">
                {question.text}
            </div>
            
            {tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                    {tags.map(tag => {
                        const style = getTagStyle(tag);
                        return (
                            <span 
                                key={tag} 
                                className="text-[9px] font-bold px-1.5 py-0.5 rounded border"
                                style={style}
                            >
                                {tag}
                            </span>
                        );
                    })}
                </div>
            )}

            {/* Hover Actions */}
            <div className={`absolute top-2 right-2 flex items-center gap-1 transition-opacity duration-200 ${isHovered ? 'opacity-100' : 'opacity-0'}`}>
                <button 
                    onClick={(e) => { e.stopPropagation(); onRemap(); }}
                    className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-500 hover:text-brand-600 hover:border-brand-300 shadow-sm transition-colors"
                    title="Remap Question"
                >
                    <Edit2 className="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
    );
};
