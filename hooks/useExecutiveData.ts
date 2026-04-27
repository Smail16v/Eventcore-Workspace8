import { useState, useEffect } from 'react';
import { Project, QuestionDef, SurveyResponse, ExecutiveSlide, ExecutiveSlideTitle } from '../types';
import { generateVoiceOfAttendees } from '../services/ai';
import { db, doc, updateDoc, storage, ref, uploadBytesResumable, getDownloadURL } from '../services/firebase';

interface UseExecutiveDataProps {
    project: Project;
    questions?: QuestionDef[];
    data?: SurveyResponse[];
}

export const useExecutiveData = ({ project, questions, data }: UseExecutiveDataProps) => {
    const [slides, setSlides] = useState<ExecutiveSlide[]>(project.executiveSlides || []);
    const [isProcessing, setIsProcessing] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);

    useEffect(() => {
        setSlides(project.executiveSlides || []);
    }, [project.executiveSlides]);

    const addSlide = async (title: ExecutiveSlideTitle, file: File) => {
        if (!project.id || !questions || !data) return false;
        setIsProcessing(true);
        setUploadProgress(0);
        try {
            // 1. Upload Image
            const storageRef = ref(storage, `project_assets/${project.id}/exec_slide_${Date.now()}.png`);
            const uploadTask = uploadBytesResumable(storageRef, file);

            await new Promise<void>((resolve, reject) => {
                uploadTask.on('state_changed', 
                    (snapshot) => {
                        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                        setUploadProgress(progress);
                    },
                    (error) => reject(error),
                    () => resolve()
                );
            });

            const imageUrl = await getDownloadURL(uploadTask.snapshot.ref);

            // 2. Generate Insights
            const insights = await generateVoiceOfAttendees(questions, data);

            // 3. Save to Firestore
            const newSlide: ExecutiveSlide = {
                id: crypto.randomUUID(),
                title,
                date: Date.now(),
                imageUrl,
                insights
            };

            const updatedSlides = [...slides, newSlide];
            setSlides(updatedSlides);

            await updateDoc(doc(db, 'projects', project.id), {
                executiveSlides: updatedSlides
            });

            return true;
        } catch (e) {
            console.error("Failed to add slide", e);
            return false;
        } finally {
            setIsProcessing(false);
            setUploadProgress(0);
        }
    };

    const deleteSlide = async (slideId: string) => {
        if (!project.id) return;
        try {
            const updatedSlides = slides.filter(s => s.id !== slideId);
            setSlides(updatedSlides);
            await updateDoc(doc(db, 'projects', project.id), {
                executiveSlides: updatedSlides
            });
        } catch (e) {
            console.error("Failed to delete slide", e);
        }
    };

    return {
        slides,
        isProcessing,
        uploadProgress,
        addSlide,
        deleteSlide
    };
};
