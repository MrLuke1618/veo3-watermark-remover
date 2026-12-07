import React, { useRef, useState } from 'react';
import { UploadCloud, Film, Image as ImageIcon, Sparkles, Video } from 'lucide-react';
import { SampleMediaGenerator } from '../utils/sampleMedia';

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
  isGeneratingSample: boolean;
  setIsGeneratingSample: (loading: boolean) => void;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onFilesSelected,
  isGeneratingSample,
  setIsGeneratingSample,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(Array.from(e.target.files));
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleLoadSample = async (type: 'video' | 'image', provider: 'Veo 3' | 'Gemini' | 'Flow AI') => {
    try {
      setIsGeneratingSample(true);
      let sampleFile: File;
      if (type === 'video') {
        sampleFile = await SampleMediaGenerator.createSampleVideo(provider);
      } else {
        sampleFile = await SampleMediaGenerator.createSampleImage(provider);
      }
      onFilesSelected([sampleFile]);
    } catch (err) {
      console.error('Error generating sample:', err);
    } finally {
      setIsGeneratingSample(false);
    }
  };

  return (
    <div className="w-full">
      {/* Main Upload Dropzone */}
      <div
        id="dropzone-area"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        data-guide="Click or drag a video or image file here to load it into the local watermark cleaner."
        className={`relative group cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-200 p-6 sm:p-8 text-center flex flex-col items-center justify-center overflow-hidden ${
          isDragOver
            ? 'border-[#2DD4BF] bg-[#2DD4BF]/10 shadow-2xl scale-[1.005]'
            : 'border-[#1E293B] hover:border-[#2DD4BF]/70 bg-[#090D16] hover:bg-[#131B2E]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          id="media-file-input"
          accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Ambient subtle glow */}
        <div className="absolute inset-0 bg-gradient-to-tr from-[#2DD4BF]/5 via-transparent to-[#2DD4BF]/5 pointer-events-none" />

        {/* Upload Icon */}
        <div className="relative mb-4 flex items-center justify-center w-16 h-16 rounded-2xl bg-[#131B2E] border border-[#2DD4BF]/40 group-hover:border-[#2DD4BF] group-hover:scale-105 transition-all shadow-lg shadow-[#2DD4BF]/10">
          <UploadCloud className="w-8 h-8 text-[#2DD4BF] animate-pulse" />
          <div className="absolute -bottom-1 -right-1 p-1 rounded-md bg-[#2DD4BF]/20 border border-[#2DD4BF]/50 text-[#2DD4BF]">
            <Sparkles className="w-3 h-3" />
          </div>
        </div>

        {/* Title and Description */}
        <h3 className="text-xl sm:text-2xl font-extrabold text-white mb-2 tracking-tight">
          Kéo thả Video hoặc Ảnh AI vào đây
        </h3>
        <p className="text-xs sm:text-sm text-[#94A3B8] max-w-lg mb-5 leading-relaxed">
          Hỗ trợ xóa watermark cho video/ảnh tạo bởi <span className="text-[#2DD4BF] font-semibold">Google Veo 3</span>,{' '}
          <span className="text-white font-semibold">Gemini</span>, <span className="text-[#2DD4BF] font-semibold">Flow AI</span>, Kling, Sora, Runway. Xử lý 100% trên trình duyệt.
        </p>

        {/* Badges of formats & resolution */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-5 text-xs text-[#CBD5E1]">
          <span className="px-3 py-1 rounded-lg bg-[#05070B] border border-[#1E293B] flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-[#2DD4BF]" />
            MP4, WebM, MOV (Max 50MB)
          </span>
          <span className="px-3 py-1 rounded-lg bg-[#05070B] border border-[#1E293B] flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[#CBD5E1]" />
            PNG, JPG, WebP
          </span>
          <span className="px-3 py-1 rounded-lg bg-[#05070B] border border-[#1E293B] text-[#2DD4BF] font-medium flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF] animate-pulse" />
            720p / 1080p / 4K
          </span>
        </div>

        {/* Choose File Button */}
        <button
          type="button"
          className="px-6 py-2.5 rounded-lg bg-[#2DD4BF] hover:bg-[#5EEAD4] text-[#05070B] text-sm font-extrabold shadow-lg transition-all active:scale-95"
        >
          Chọn tệp từ máy tính
        </button>
      </div>

      {/* Quick Test Demo Presets */}
      <div className="mt-3 p-3.5 rounded-xl bg-[#090D16] border border-[#1E293B] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <Sparkles className="w-4 h-4 text-[#2DD4BF]" />
          <span>Chưa có sẵn tệp? Thử ngay media mẫu có watermark:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="btn-sample-flow-video"
            disabled={isGeneratingSample}
            onClick={() => handleLoadSample('video', 'Flow AI')}
            data-guide="Generate and load a sample Flow AI video with a test watermark so you can try cleaning immediately."
            className="px-3 py-1.5 rounded-lg bg-[#131B2E] hover:border-[#2DD4BF] border border-[#1E293B] text-[#2DD4BF] text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-[#2DD4BF]" />
            ❖ Video Flow AI / Omni Mẫu
          </button>
          <button
            type="button"
            id="btn-sample-veo-video"
            disabled={isGeneratingSample}
            onClick={() => handleLoadSample('video', 'Veo 3')}
            data-guide="Generate and load a sample Veo 3 video with a corner watermark for testing."
            className="px-3 py-1.5 rounded-lg bg-[#131B2E] hover:border-[#2DD4BF] border border-[#1E293B] text-[#CBD5E1] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-[#2DD4BF]" />
            {isGeneratingSample ? 'Đang tạo...' : '⚡ Video Veo 3 Mẫu'}
          </button>
          <button
            type="button"
            id="btn-sample-gemini-image"
            disabled={isGeneratingSample}
            onClick={() => handleLoadSample('image', 'Gemini')}
            data-guide="Generate and load a sample Gemini image with a watermark to test instant canvas inpainting."
            className="px-3 py-1.5 rounded-lg bg-[#131B2E] hover:border-[#2DD4BF] border border-[#1E293B] text-[#CBD5E1] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#CBD5E1]" />
            ✦ Ảnh Gemini Mẫu
          </button>
        </div>
      </div>
    </div>
  );
};

