import React from 'react';

interface QuestionTypeBadgeProps {
    isAdmin: boolean;
    isGeo: boolean;
    type: string;
}

export const QuestionTypeBadge: React.FC<QuestionTypeBadgeProps> = ({ isAdmin, isGeo, type }) => {
    if (!isAdmin || isGeo) return null;

    const typeLower = type.toLowerCase();
    let color = '';
    let text = '';

    if (typeLower.includes('single')) {
      color = 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300';
      text = 'Single';
    } else if (typeLower.includes('multi')) {
      color = 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300';
      text = 'Multi';
    } else if (typeLower.includes('info')) {
      color = 'bg-slate-100 text-slate-800 dark:bg-slate-800/50 dark:text-slate-300';
      text = 'Info';
    } else if (typeLower.includes('verbatim') || typeLower.includes('text')) {
      color = 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300';
      text = 'Verbatim';
    } else if (typeLower.includes('itemselectionlist')) {
      color = 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300';
      text = 'Item Selection';
    } else if (typeLower.includes('matrix')) {
      color = 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300';
      text = 'Matrix';
    } else if (typeLower.includes('numeric')) {
      color = 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/50 dark:text-cyan-300';
      text = 'Numeric';
    } else if (typeLower.includes('descriptive text')) {
        color = 'bg-gray-100 text-gray-800 dark:bg-gray-800/50 dark:text-gray-300';
        text = 'Descriptive';
    }

    if (text) {
      return (
        <div className={`absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${color}`}>
          {text}
        </div>
      );
    }

    return null;
};
