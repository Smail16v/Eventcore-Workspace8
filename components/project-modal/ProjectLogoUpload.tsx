import React from 'react';
import { Upload, Image as ImageIcon } from 'lucide-react';

interface ProjectLogoUploadProps {
  logoFile: File | null;
  projectLogoUrl?: string;
  onLogoChange: (file: File | null) => void;
}

export const ProjectLogoUpload: React.FC<ProjectLogoUploadProps> = ({
  logoFile,
  projectLogoUrl,
  onLogoChange,
}) => {
  return (
    <div className="flex flex-col items-center gap-3 shrink-0 mx-auto md:mx-0">
      <div className="w-32 h-32 bg-slate-50 dark:bg-slate-950 rounded-[24px] border-2 border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden relative group cursor-pointer">
        <input
          type="file"
          accept="image/*"
          className="absolute inset-0 opacity-0 cursor-pointer z-10"
          onChange={(e) => e.target.files?.[0] && onLogoChange(e.target.files[0])}
        />
        {logoFile ? (
          <img
            src={URL.createObjectURL(logoFile)}
            className="w-full h-full object-cover"
            alt="Preview"
          />
        ) : projectLogoUrl ? (
          <img
            src={projectLogoUrl}
            className="w-full h-full object-contain p-4"
            alt="Current"
          />
        ) : (
          <ImageIcon className="w-8 h-8 text-slate-300" />
        )}
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <Upload className="w-6 h-6 text-white" />
        </div>
      </div>
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
        Branding Logo
      </span>
    </div>
  );
};
