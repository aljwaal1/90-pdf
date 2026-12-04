/**
 * useRecentFiles Hook
 * Requirements: 10.4
 * 
 * React hook for managing recent files history
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  type RecentFile,
  getRecentFiles,
  addRecentFile,
  removeRecentFile,
  clearRecentFiles,
  RECENT_FILES_EVENT, RECENT_FILES_KEY,
} from '@/lib/storage/recent-files';

export interface UseRecentFilesReturn {
  recentFiles: RecentFile[];
  addFile: (name: string, size: number, toolUsed: string, toolName?: string) => void;
  removeFile: (id: string) => void;
  clearAll: () => void;
  isLoading: boolean;
}

export function useRecentFiles(): UseRecentFilesReturn {
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load recent files on mount
  useEffect(() => {
    const refresh = () => setRecentFiles(getRecentFiles());
    const fromAnotherTab = (event: StorageEvent) => {
      if (event.key === RECENT_FILES_KEY || event.key === null) refresh();
    };
    refresh();
    setIsLoading(false);
    window.addEventListener(RECENT_FILES_EVENT, refresh);
    window.addEventListener('storage', fromAnotherTab);
    return () => {
      window.removeEventListener(RECENT_FILES_EVENT, refresh);
      window.removeEventListener('storage', fromAnotherTab);
    };
  }, []);

  const addFile = useCallback(
    (name: string, size: number, toolUsed: string, toolName?: string) => {
      addRecentFile(name, size, toolUsed, toolName);
      setRecentFiles(getRecentFiles());
    },
    []
  );

  const removeFile = useCallback((id: string) => {
    removeRecentFile(id);
    setRecentFiles(getRecentFiles());
  }, []);

  const clearAll = useCallback(() => {
    clearRecentFiles();
    setRecentFiles([]);
  }, []);

  return {
    recentFiles,
    addFile,
    removeFile,
    clearAll,
    isLoading,
  };
}
