/**
 * VEO3 Local Watermark Remover Pro
 * 100% Client-Side AI Media Cleaner (Flow AI / Flow Omni, Veo 3, Gemini)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MediaItem, ROI, AlgorithmSettings, UndoHistoryEntry } from './types';
import { createDefaultROI } from './utils/presets';
import { ImageInpaintingEngine } from './services/imageInpainting';
import { FFmpegEngine } from './services/ffmpegEngine';
import { AIParameterTuner, AIAnalysisResult } from './services/aiParameterTuner';
import { DropZone } from './components/DropZone';
import { ROISelectorCanvas } from './components/ROISelectorCanvas';
import { SplitScreenPreview } from './components/SplitScreenPreview';
import { AlgorithmSettingsPanel } from './components/AlgorithmSettingsPanel';
import { QueueManager } from './components/QueueManager';
import { TechGuideModal } from './components/TechGuideModal';
import { ExportSourceModal } from './components/ExportSourceModal';
import { LogTerminalModal } from './components/LogTerminalModal';
import { ResetConfirmModal } from './components/ResetConfirmModal';
import { EcosystemHudShell } from './components/hud/EcosystemHudShell';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { Eraser } from 'lucide-react';
import JSZip from 'jszip';

export default function App() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<UndoHistoryEntry[]>([]);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [lastAnalysis, setLastAnalysis] = useState<AIAnalysisResult | null>(null);
  const [autoTuneEnabled, setAutoTuneEnabled] = useState(true);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);

  // Global Engine Logs
  const [engineLogs, setEngineLogs] = useState<string[]>([
    '[System Ready] VEO3 Local Watermark Remover Pro v3.2 đã sẵn sàng.',
    '[Privacy Guard] Tất cả tác vụ giải mã, inpainting và mã hóa video đều thực hiện 100% trên CPU/GPU máy khách.',
    '[AI Smart Engine] Bộ phân tích AI hỗ trợ tự động điều chỉnh độ mượt viền và tái tạo họa tiết vùng chọn đã kích hoạt.',
  ]);

  // Modals state
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const activeItem = items.find((i) => i.id === activeItemId) || items[0] || null;
  const isProcessingAny = items.some((i) => i.status === 'processing' || i.status === 'preparing');

  const addLog = (log: string) => {
    setEngineLogs((prev) => [...prev, log]);
  };

  // Start Over / Reset to Beginning with complete memory & cache purge
  const handleStartOver = () => {
    // Revoke all created object URLs to free up RAM
    items.forEach((item) => {
      if (item.originalUrl && item.originalUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.originalUrl);
        } catch (_) {}
      }
      if (item.processedUrl && item.processedUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.processedUrl);
        } catch (_) {}
      }
    });

    // Reset all application state to initial empty dropzone state
    setItems([]);
    setActiveItemId(null);
    setIsGeneratingSample(false);

    // Reset file input elements if any exist in DOM
    const fileInputs = document.querySelectorAll('input[type="file"]') as NodeListOf<HTMLInputElement>;
    fileInputs.forEach((input) => {
      input.value = '';
    });

    addLog('[Start Over] Đã giải phóng RAM, xóa sạch cache và chuyển về trạng thái ban đầu.');
  };

  const autoTuneTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // AI Smart Auto Parameter Tuning Method
  const runAIAutoTune = useCallback(
    async (targetItem?: MediaItem, targetROI?: ROI): Promise<AIAnalysisResult | null> => {
      const item = targetItem || activeItem;
      if (!item) return null;
      const roiToAnalyze = targetROI || item.roi;

      setIsAnalyzingAI(true);
      try {
        let sourceElement: HTMLImageElement | HTMLVideoElement;
        if (item.type === 'video') {
          sourceElement = document.createElement('video');
          sourceElement.src = item.originalUrl;
          sourceElement.crossOrigin = 'anonymous';
          sourceElement.preload = 'auto';
          await new Promise<void>((res) => {
            sourceElement.onloadeddata = () => res();
            sourceElement.onerror = () => res();
            setTimeout(res, 600);
          });
        } else {
          sourceElement = new Image();
          sourceElement.src = item.originalUrl;
          sourceElement.crossOrigin = 'anonymous';
          await new Promise<void>((res) => {
            sourceElement.onload = () => res();
            sourceElement.onerror = () => res();
            setTimeout(res, 600);
          });
        }

        const result = await AIParameterTuner.analyze(sourceElement, roiToAnalyze, item.settings);
        setLastAnalysis(result);

        // Apply recommended parameters to item
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, settings: result.recommendedSettings } : i))
        );

        addLog(`[AI Auto-Tune] Tối ưu cho "${item.name}": Viền ${result.recommendedSettings.edgeSmoothness}px, Bán kính ${result.recommendedSettings.blurRadius}px (${result.recommendedSettings.algorithm.toUpperCase()})`);
        return result;
      } catch (err) {
        console.error('Lỗi phân tích AI Auto-Tune:', err);
        return null;
      } finally {
        setIsAnalyzingAI(false);
      }
    },
    [activeItem]
  );

  // Add Files handler (Supports single or multi-file upload)
  const handleFilesSelected = async (files: File[]) => {
    const newItems: MediaItem[] = [];

    for (const file of files) {
      const isVideo = file.type.startsWith('video') || file.name.match(/\.(mp4|webm|mov|mkv)$/i) !== null;
      const objectUrl = URL.createObjectURL(file);

      // Probe native dimensions and duration
      let width = 1280;
      let height = 720;
      let duration: number | undefined = undefined;
      let sourceElement: HTMLVideoElement | HTMLImageElement;

      if (isVideo) {
        const video = document.createElement('video');
        video.src = objectUrl;
        video.preload = 'metadata';
        await new Promise<void>((resolve) => {
          video.onloadedmetadata = () => {
            width = video.videoWidth || 1280;
            height = video.videoHeight || 720;
            duration = video.duration;
            resolve();
          };
          video.onerror = () => resolve();
        });
        sourceElement = video;
      } else {
        const img = new Image();
        img.src = objectUrl;
        await new Promise<void>((resolve) => {
          img.onload = () => {
            width = img.naturalWidth || 1280;
            height = img.naturalHeight || 720;
            resolve();
          };
          img.onerror = () => resolve();
        });
        sourceElement = img;
      }

      const defaultROI = createDefaultROI(width, height);
      // Initial base settings
      let defaultSettings: AlgorithmSettings = {
        algorithm: 'content_aware',
        blurRadius: 7,
        edgeSmoothness: 7,
        alphaThreshold: 175,
        colorCorrection: true,
        quality: 'high',
        preserveAudio: true,
        temporalStability: true,
      };

      // Perform instant smart analysis on first frame/image
      try {
        const analysis = await AIParameterTuner.analyze(sourceElement, defaultROI, defaultSettings);
        defaultSettings = analysis.recommendedSettings;
        setLastAnalysis(analysis);
      } catch (_) {}

      const newItem: MediaItem = {
        id: `media_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        file,
        name: file.name,
        size: file.size,
        type: isVideo ? 'video' : 'image',
        mimeType: file.type || (isVideo ? 'video/mp4' : 'image/png'),
        originalUrl: objectUrl,
        processedUrl: null,
        processedBlob: null,
        width,
        height,
        duration,
        roi: defaultROI,
        status: 'idle',
        progress: 0,
        statusMessage: 'Chờ xử lý',
        logs: [],
        createdAt: Date.now(),
        settings: defaultSettings,
      };

      newItems.push(newItem);
      addLog(`[File Added] Đã nạp "${file.name}" (${width}x${height}px) - AI Tối ưu: Viền ${defaultSettings.edgeSmoothness}px, Bán kính ${defaultSettings.blurRadius}px, Thuật toán: ${defaultSettings.algorithm.toUpperCase()}`);
    }

    setItems((prev) => [...prev, ...newItems]);
    if (!activeItemId && newItems.length > 0) {
      setActiveItemId(newItems[0].id);
    }
  };

  // ROI change for active item with debounced AI auto-tuning
  const handleROIChange = (newROI: ROI) => {
    if (!activeItem) return;
    setItems((prev) =>
      prev.map((item) => (item.id === activeItem.id ? { ...item, roi: newROI } : item))
    );

    // If autoTune is enabled, debounce auto-parameter adjustment
    if (autoTuneEnabled) {
      if (autoTuneTimeoutRef.current) {
        clearTimeout(autoTuneTimeoutRef.current);
      }
      autoTuneTimeoutRef.current = setTimeout(() => {
        runAIAutoTune(activeItem, newROI);
      }, 350);
    }
  };

  // Settings change for active item
  const handleSettingsChange = (newSettings: AlgorithmSettings) => {
    if (!activeItem) return;
    setItems((prev) =>
      prev.map((item) => (item.id === activeItem.id ? { ...item, settings: newSettings } : item))
    );
  };

  // Process a single item
  const processSingleItem = async (targetItem: MediaItem) => {
    const id = targetItem.id;
    addLog(`[Process Start] Đang xóa watermark cho "${targetItem.name}" (Thuật toán: ${targetItem.settings.algorithm})...`);

    // Record undo state before processing item (clone complete snapshot)
    const undoEntry: UndoHistoryEntry = {
      id: `undo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      itemId: targetItem.id,
      itemName: targetItem.name,
      timestamp: Date.now(),
      previousItemState: {
        ...targetItem,
        settings: { ...targetItem.settings },
        roi: { ...targetItem.roi },
        logs: [...targetItem.logs],
      },
      reason: 'revert_removal',
    };

    setUndoStack((prev) => [...prev.slice(-19), undoEntry]); // Keep max 20 undo entries

    // Update status to preparing
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'processing',
              progress: 5,
              statusMessage: 'Đang khởi tạo thuật toán...',
            }
          : item
      )
    );

    try {
      let outputBlob: Blob;

      if (targetItem.type === 'image') {
        const img = new Image();
        img.src = targetItem.originalUrl;
        await new Promise<void>((r) => (img.onload = () => r()));

        outputBlob = await ImageInpaintingEngine.processImage(
          img,
          targetItem.roi,
          targetItem.settings,
          (progress, status) => {
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, progress, statusMessage: status } : item
              )
            );
          }
        );
      } else {
        // Video processing
        outputBlob = await FFmpegEngine.processVideo(
          targetItem.file,
          targetItem.originalUrl,
          targetItem.roi,
          targetItem.settings,
          (progress, status) => {
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, progress, statusMessage: status } : item
              )
            );
          },
          (logMsg) => {
            addLog(logMsg);
            setItems((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, logs: [...item.logs, logMsg] } : item
              )
            );
          }
        );
      }

      const processedUrl = URL.createObjectURL(outputBlob);

      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'completed',
                progress: 100,
                statusMessage: 'Đã hoàn tất!',
                processedUrl,
                processedBlob: outputBlob,
                completedAt: Date.now(),
              }
            : item
        )
      );

      addLog(`[Process Complete] Đã xử lý xong "${targetItem.name}" sạch 100%!`);
    } catch (err) {
      const errMsg = (err as Error).message || 'Lỗi không xác định khi xử lý';
      addLog(`[Error] Lỗi khi xử lý "${targetItem.name}": ${errMsg}`);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: 'error',
                statusMessage: `Lỗi: ${errMsg}`,
              }
            : item
        )
      );
    }
  };

  // Trigger process for active item
  const handleStartProcess = () => {
    if (!activeItem || activeItem.status === 'processing') return;
    processSingleItem(activeItem);
  };

  // Trigger process for all idle items
  const handleProcessAll = async () => {
    const pending = items.filter((i) => i.status === 'idle' || i.status === 'error');
    if (pending.length === 0) return;

    addLog(`[Batch Start] Bắt đầu xử lý hàng loạt ${pending.length} tệp...`);
    for (const item of pending) {
      setActiveItemId(item.id);
      await processSingleItem(item);
    }
    addLog('[Batch Complete] Đã hoàn thành tất cả tệp trong hàng đợi!');
  };

  // Download a single cleaned file
  const handleDownloadItem = (item: MediaItem) => {
    if (!item.processedUrl) return;
    const a = document.createElement('a');
    a.href = item.processedUrl;
    const ext = item.type === 'video' ? 'mp4' : 'png';
    const baseName = item.name.replace(/\.[^/.]+$/, '');
    a.download = `Cleaned_${baseName}.${ext}`;
    a.click();
  };

  // Download all as ZIP
  const handleDownloadAllZip = async () => {
    const completed = items.filter((i) => i.status === 'completed' && i.processedBlob);
    if (completed.length === 0) return;

    addLog(`[ZIP Export] Đang nén ${completed.length} tệp đã làm sạch vào file ZIP...`);
    const zip = new JSZip();

    for (let idx = 0; idx < completed.length; idx++) {
      const item = completed[idx];
      const ext = item.type === 'video' ? 'mp4' : 'png';
      const baseName = item.name.replace(/\.[^/.]+$/, '');
      zip.file(`Cleaned_${baseName}_${idx + 1}.${ext}`, item.processedBlob!);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VEO3_Cleaned_Media_Batch_${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    addLog('[ZIP Export] Đã xuất file ZIP thành công!');
  };

  // Remove Item
  const handleRemoveItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    if (target) {
      if (target.originalUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(target.originalUrl); } catch (_) {}
      }
      if (target.processedUrl && target.processedUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(target.processedUrl); } catch (_) {}
      }
    }

    setItems((prev) => prev.filter((i) => i.id !== id));
    if (activeItemId === id) {
      const remaining = items.filter((i) => i.id !== id);
      setActiveItemId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  // Clear all items in queue
  const handleClearAll = () => {
    items.forEach((item) => {
      if (item.originalUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(item.originalUrl); } catch (_) {}
      }
      if (item.processedUrl && item.processedUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(item.processedUrl); } catch (_) {}
      }
    });
    setItems([]);
    setActiveItemId(null);
    setUndoStack([]);
    addLog('[Queue Cleared] Đã xóa toàn bộ danh sách hàng đợi.');
  };

  // Undo removal process for the last processed item or specific undo entry
  const handleUndoLast = () => {
    if (undoStack.length === 0) return;
    const lastEntry = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    setItems((prev) => {
      const exists = prev.some((i) => i.id === lastEntry.itemId);
      if (!exists) {
        // Item might have been removed, restore it
        return [...prev, lastEntry.previousItemState];
      }
      return prev.map((item) => {
        if (item.id === lastEntry.itemId) {
          // Clean up old processedUrl if it changed
          if (item.processedUrl && item.processedUrl !== lastEntry.previousItemState.processedUrl && item.processedUrl.startsWith('blob:')) {
            try { URL.revokeObjectURL(item.processedUrl); } catch (_) {}
          }
          return {
            ...lastEntry.previousItemState,
            status: 'idle',
            progress: 0,
            statusMessage: 'Đã hoàn tác về trạng thái gốc',
            processedUrl: null,
            processedBlob: null,
            completedAt: undefined,
          };
        }
        return item;
      });
    });

    setActiveItemId(lastEntry.itemId);
    addLog(`[Undo] Đã hoàn tác kết quả xử lý của "${lastEntry.itemName}", khôi phục về trạng thái chờ.`);
  };

  const handleUndoSpecific = (undoEntryId: string) => {
    const entryIndex = undoStack.findIndex((e) => e.id === undoEntryId);
    if (entryIndex === -1) return;
    const entry = undoStack[entryIndex];
    setUndoStack((prev) => prev.filter((e) => e.id !== undoEntryId));

    setItems((prev) =>
      prev.map((item) => {
        if (item.id === entry.itemId) {
          if (item.processedUrl && item.processedUrl.startsWith('blob:')) {
            try { URL.revokeObjectURL(item.processedUrl); } catch (_) {}
          }
          return {
            ...entry.previousItemState,
            status: 'idle',
            progress: 0,
            statusMessage: 'Đã hoàn tác về trạng thái gốc',
            processedUrl: null,
            processedBlob: null,
            completedAt: undefined,
          };
        }
        return item;
      })
    );

    setActiveItemId(entry.itemId);
    addLog(`[Undo] Đã khôi phục tệp "${entry.itemName}" từ lịch sử hoàn tác.`);
  };

  // Revert a single completed item back to idle state for fine-tuning
  const handleRevertItem = (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    if (item.processedUrl && item.processedUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(item.processedUrl); } catch (_) {}
    }

    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? {
              ...i,
              status: 'idle',
              progress: 0,
              statusMessage: 'Chờ xử lý lại...',
              processedUrl: null,
              processedBlob: null,
              completedAt: undefined,
            }
          : i
      )
    );

    setActiveItemId(itemId);
    addLog(`[Revert] Đã hoàn tác tệp "${item.name}" về chế độ căn chỉnh ROI.`);
  };

  // Keyboard Shortcuts hook:
  // - Space: Toggle video preview play/pause
  // - R / r: Reset ROI for active media
  // - Enter: Start watermark removal process
  useKeyboardShortcuts({
    onTogglePlay: () => {
      window.dispatchEvent(new CustomEvent('veo3:toggle-play'));
    },
    onResetROI: () => {
      if (activeItem && activeItem.status !== 'completed') {
        const defaultROI = createDefaultROI(activeItem.width, activeItem.height);
        handleROIChange(defaultROI);
        addLog(`[Shortcut] Đã khôi phục vùng chọn ROI mặc định cho "${activeItem.name}" (phím tắt R).`);
      }
    },
    onStartProcess: () => {
      if (activeItem && activeItem.status !== 'processing' && activeItem.status !== 'preparing') {
        handleStartProcess();
      }
    },
    disabled: isGuideOpen || isExportOpen || isLogsOpen,
  });

  const currentYear = new Date().getFullYear();

  const headerCenter = (
    <div className="flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#05070B] p-1">
      <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold text-[#2DD4BF] bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 inline-flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF] animate-pulse" />
        Queue ({items.length})
      </span>
      <button
        type="button"
        onClick={() => setIsLogsOpen(true)}
        data-guide="Open the client-side FFmpeg and Inpainting Engine terminal log."
        className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#CBD5E1] hover:text-white hover:bg-[#131B2E] transition"
      >
        Logs
      </button>
      <button
        type="button"
        onClick={() => setIsExportOpen(true)}
        disabled={items.length === 0}
        data-guide="Open the batch export modal to process or package all queued media files."
        className="px-2.5 py-1 rounded-lg text-xs font-bold text-[#CBD5E1] hover:text-white hover:bg-[#131B2E] disabled:opacity-40 transition"
      >
        Batch Export
      </button>
      <button
        type="button"
        onClick={() => setIsResetConfirmOpen(true)}
        disabled={items.length === 0 || isProcessingAny}
        data-guide="Clear all loaded media and reset the workspace back to the dropzone."
        className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-300 hover:bg-rose-500/15 disabled:opacity-40 transition"
      >
        Start Over
      </button>
    </div>
  );

  const headerRight = (
    <button
      type="button"
      onClick={() => setIsGuideOpen(true)}
      data-guide="Open the technical guide explaining ROI selection, inpainting modes, and keyboard shortcuts."
      className="min-h-[34px] px-2.5 rounded-lg border border-[#1E293B] bg-[#05070B] hover:border-[#2DD4BF]/60 text-xs font-semibold text-[#CBD5E1] hover:text-white transition"
    >
      Guide
    </button>
  );

  return (
    <>
      <EcosystemHudShell
        title="Veo3 Watermark Remover"
        wing="creator-lab"
        watermarkText={`2025-${currentYear} Developed by MrLuke1618.`}
        badgeIcon={<Eraser className="w-3.5 h-3.5" />}
        headerCenter={headerCenter}
        headerRight={headerRight}
        defaultGuide="Drop a video or image (or load a built-in demo clip), drag the ROI box over the watermark, and clean frames 100% locally."
      >
        {items.length === 0 ? (
          <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
            <div className="w-full max-w-3xl">
              <DropZone
                onFilesSelected={handleFilesSelected}
                isGeneratingSample={isGeneratingSample}
                setIsGeneratingSample={setIsGeneratingSample}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
            <div className="lg:col-span-8 h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                {activeItem && (
                  <>
                    {activeItem.status === 'completed' && activeItem.processedUrl ? (
                      <SplitScreenPreview
                        item={activeItem}
                        onDownload={handleDownloadItem}
                        onStartOver={() => setIsResetConfirmOpen(true)}
                      />
                    ) : (
                      <ROISelectorCanvas
                        mediaType={activeItem.type}
                        mediaUrl={activeItem.originalUrl}
                        nativeWidth={activeItem.width}
                        nativeHeight={activeItem.height}
                        roi={activeItem.roi}
                        onROIChange={handleROIChange}
                        videoDuration={activeItem.duration}
                        onAutoTune={() => runAIAutoTune()}
                        isAnalyzing={isAnalyzingAI}
                      />
                    )}
                  </>
                )}
              </div>

              <div className="shrink-0">
                <QueueManager
                  items={items}
                  activeId={activeItemId}
                  undoStack={undoStack}
                  onSelectItem={(id) => setActiveItemId(id)}
                  onRemoveItem={handleRemoveItem}
                  onClearAll={handleClearAll}
                  onProcessItem={processSingleItem}
                  onProcessAll={handleProcessAll}
                  onDownloadItem={handleDownloadItem}
                  onDownloadAllZip={handleDownloadAllZip}
                  onFilesSelected={handleFilesSelected}
                  onUndoLast={handleUndoLast}
                  onUndoSpecific={handleUndoSpecific}
                  onRevertItem={handleRevertItem}
                  isProcessingAny={isProcessingAny}
                />
              </div>
            </div>

            <div className="lg:col-span-4 h-full min-h-0 overflow-hidden flex flex-col">
              {activeItem && (
                <AlgorithmSettingsPanel
                  settings={activeItem.settings}
                  onSettingsChange={handleSettingsChange}
                  status={activeItem.status}
                  progress={activeItem.progress}
                  statusMessage={activeItem.statusMessage}
                  onStartProcess={handleStartProcess}
                  mediaType={activeItem.type}
                  onAutoTune={() => runAIAutoTune()}
                  lastAnalysis={lastAnalysis}
                  autoTuneEnabled={autoTuneEnabled}
                  onToggleAutoTune={setAutoTuneEnabled}
                />
              )}
            </div>
          </div>
        )}
      </EcosystemHudShell>

      {/* Modals */}
      <TechGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
      <ExportSourceModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        items={items}
        onStartProcessAll={handleProcessAll}
        isProcessing={isProcessingAny}
        onAddLog={addLog}
      />
      <LogTerminalModal
        isOpen={isLogsOpen}
        onClose={() => setIsLogsOpen(false)}
        logs={engineLogs}
        onClearLogs={() => setEngineLogs([])}
        isProcessing={isProcessingAny}
      />
      <ResetConfirmModal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleStartOver}
        itemCount={items.length}
        isProcessing={isProcessingAny}
      />
    </>
  );
}
