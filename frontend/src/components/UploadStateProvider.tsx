'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';

export type UploadTab = 'PDF File' | 'Markdown File' | 'Web Page';
export type UploadResult = { success: boolean; message: string };

type UploadState = {
  activeTab: UploadTab;
  setActiveTab: (tab: UploadTab) => void;
  url: string;
  setUrl: (url: string) => void;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
  customTitle: string;
  setCustomTitle: (title: string) => void;
  isUploading: boolean;
  setIsUploading: (uploading: boolean) => void;
  uploadResult: UploadResult | null;
  setUploadResult: (result: UploadResult | null) => void;
};

const UploadStateContext = createContext<UploadState | null>(null);

export function UploadStateProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<UploadTab>('PDF File');
  const [url, setUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);

  const value = useMemo(
    () => ({
      activeTab,
      setActiveTab,
      url,
      setUrl,
      selectedFile,
      setSelectedFile,
      customTitle,
      setCustomTitle,
      isUploading,
      setIsUploading,
      uploadResult,
      setUploadResult,
    }),
    [activeTab, url, selectedFile, customTitle, isUploading, uploadResult]
  );

  return <UploadStateContext.Provider value={value}>{children}</UploadStateContext.Provider>;
}

export function useUploadState() {
  const state = useContext(UploadStateContext);
  if (!state) {
    throw new Error('useUploadState must be used inside UploadStateProvider');
  }
  return state;
}
