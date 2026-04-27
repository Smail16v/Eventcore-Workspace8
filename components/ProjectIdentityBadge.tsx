import React from 'react';

interface ProjectIdentityBadgeProps {
    mode: 'logo' | 'year' | 'both';
    logoUrl?: string;
    projectName?: string;
    year?: string;
    className?: string; // Optional wrapper class for sizing
    imageClassName?: string;
}

export const ProjectIdentityBadge: React.FC<ProjectIdentityBadgeProps> = ({
    mode = 'logo',
    logoUrl,
    projectName,
    year,
    className = "",
    imageClassName = "h-7 w-auto max-w-[120px] object-contain" // default logo sizing
}) => {
    // If there is no logo, we fall back to just the text name regardless of mode
    if (!logoUrl) {
        return (
            <div className={`flex flex-col items-center justify-center text-center font-bold text-sm text-slate-700 dark:text-slate-300 ${className}`}>
                <div>{projectName || 'Unnamed Project'}</div>
                {(mode === 'year' || mode === 'both') && year && (
                    <div className="text-[10px] font-bold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-900/30 px-1.5 py-0.5 rounded mt-0.5 whitespace-nowrap">
                        {year}
                    </div>
                )}
            </div>
        );
    }

    if (mode === 'year' && year) {
        return (
            <div className={`flex items-center justify-center ${className}`}>
                <div className="text-xs font-black text-white bg-slate-800 dark:bg-white dark:text-slate-900 px-3 py-1 rounded-md shadow-sm whitespace-nowrap">
                    {year}
                </div>
            </div>
        );
    }

    if (mode === 'both' && year) {
        return (
            <div className={`flex flex-col items-center justify-center gap-1.5 ${className}`}>
                <img src={logoUrl} alt={projectName} className={imageClassName} referrerPolicy="no-referrer" />
                <div className="text-[10px] font-black text-brand-600 dark:text-brand-400 bg-brand-50 border border-brand-100 dark:bg-brand-900/30 dark:border-brand-800/50 px-2 py-0.5 rounded-full whitespace-nowrap shadow-sm">
                    {year}
                </div>
            </div>
        );
    }

    // Default: logo only
    return (
        <div className={`flex items-center justify-center ${className}`}>
            <img src={logoUrl} alt={projectName} className={imageClassName} referrerPolicy="no-referrer" />
        </div>
    );
};
