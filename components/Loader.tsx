import React from 'react';

interface LoaderProps {
  minimal?: boolean;
  className?: string;
  label?: string;
}

/**
 * Eventcore Branding Loader
 * Implements the requested animation: rotating icon + wordmark + sliding progress bar.
 */
const Loader: React.FC<LoaderProps> = ({ minimal = false, className = "", label = "Intelligence Hub Loading" }) => {
  if (minimal) {
    return (
      <div className={`inline-flex items-center justify-center ${className}`}>
        <img 
          src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-Logo-Icon-Blue.svg?alt=media&token=d50ae22e-d0cc-4208-8022-7e9567e8e3a4" 
          alt="Loading..." 
          className="w-full h-full animate-spin-slow"
        />
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center gap-3 ${className}`}>
      {/* Branding Row */}
      <div className="flex flex-row items-center gap-2">
        <div className="w-[50px] h-[50px] flex items-center justify-center shrink-0">
          <img 
            src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-Logo-Icon-Blue.svg?alt=media&token=d50ae22e-d0cc-4208-8022-7e9567e8e3a4" 
            alt="Icon" 
            className="w-full h-full animate-spin-slow"
          />
        </div>
        
        <img 
          src="https://firebasestorage.googleapis.com/v0/b/eventcore-intelligence-hub.firebasestorage.app/o/Eventcore-Wordmark-Black.svg?alt=media&token=981a1a39-845c-4e1e-9cd4-a0f6fcf4d2fb" 
          alt="eventcore" 
          className="w-[160px] h-auto mt-[1px] opacity-1 dark:invert" 
        />
      </div>

      {/* Progress Section */}
      <div className="w-full min-w-[210px] flex flex-col items-center gap-1.5">
        <div className="w-full h-[3px] bg-black/5 dark:bg-white/10 rounded-full overflow-hidden relative">
          <div className="absolute h-full w-[35%] bg-blue-500 rounded-full animate-progress-slide"></div>
        </div>
        <span className="text-slate-400 dark:text-slate-500 text-[9px] tracking-[0.25em] uppercase font-bold">
          {label}
        </span>
      </div>
    </div>
  );
};

export default Loader;