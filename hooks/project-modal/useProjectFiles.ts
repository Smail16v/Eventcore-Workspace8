import { useState } from 'react';
import { Project } from '../../types';

export const useProjectFiles = (project: Project | null, onSchemaSelect?: (file: File) => void) => {
    const [selectedFiles, setSelectedFiles] = useState<{ schema: File | null; responses: File | null }>({ schema: null, responses: null });
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [filesToDelete, setFilesToDelete] = useState({ schema: false, responses: false });

    const uploadedFiles = {
        schema: !!project?.schemaUrl && !filesToDelete.schema,
        responses: !!project?.responsesUrl && !filesToDelete.responses
    };

    const handleFileSelect = (type: 'schema' | 'responses', file: File, onClearGeo?: () => void) => {
        setSelectedFiles(prev => ({ ...prev, [type]: file }));
        setFilesToDelete(prev => ({ ...prev, [type]: false }));
        
        if (type === 'responses' && onClearGeo) {
            onClearGeo();
        }

        if (type === 'schema' && onSchemaSelect) {
             onSchemaSelect(file);
        }
    };

    const handleFileRemove = (type: 'schema' | 'responses', onClearGeo?: () => void) => {
        setSelectedFiles((p) => ({ ...p, [type]: null }));
        setFilesToDelete((p) => ({ ...p, [type]: true }));
        if (type === 'responses' && onClearGeo) {
            onClearGeo();
        }
    };

    return {
        selectedFiles,
        logoFile,
        setLogoFile,
        filesToDelete,
        uploadedFiles,
        handleFileSelect,
        handleFileRemove
    };
};
