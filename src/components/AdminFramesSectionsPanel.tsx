import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Frame,
  Layers,
  Loader2,
  MessageCircle,
  Plus,
  Power,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppFrame,
  CustomSection,
  CustomSectionItem,
  CustomSectionTargetType,
  StoreApp,
  StoreSettings,
} from '../types/store';
import { readAndOptimizeImageFile } from '../utils/imageUpload';
import { AppArtwork } from './AppArtwork';

interface AdminFramesSectionsPanelProps {
  appFrames: AppFrame[];
  apps: StoreApp[];
  customSections: CustomSection[];
  settings: StoreSettings | null;
  getToken: () => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const DEFAULT_SAMPLE_IMAGE = '/assets/apps/tiktok.png';

export function AdminFramesSectionsPanel({
  appFrames,
  apps,
  customSections,
  settings,
  getToken,
  onRefresh,
  onNotify,
  onError,
}: AdminFramesSectionsPanelProps) {
  const sampleApp = apps[0];
  const sampleAppImage = sampleApp?.imageUrl || DEFAULT_SAMPLE_IMAGE;
  const sampleAppName = sampleApp?.name || 'FOR YOU VIP';

  // 1. App Icon Frames state
  const activeFrameId = settings?.activeAppFrameId ?? null;
  const [selectedEditFrameId, setSelectedEditFrameId] = useState<number | null>(
    () => activeFrameId ?? appFrames[0]?.id ?? null
  );
  const [frameDraft, setFrameDraft] = useState<{
    name: string;
    insetShape: 'rounded' | 'circle';
    insetTopPct: string;
    insetLeftPct: string;
    insetSizePct: string;
    isTransparentCenter: boolean;
  } | null>(null);
  const [busyFrameAction, setBusyFrameAction] = useState(false);

  const [showAddFrame, setShowAddFrame] = useState(false);
  const [newFrameName, setNewFrameName] = useState('');
  const [newFrameImageUrl, setNewFrameImageUrl] = useState('');
  const [newFrameTransparent, setNewFrameTransparent] = useState(false);
  const [newFrameShape, setNewFrameShape] = useState<'rounded' | 'circle'>('rounded');
  const [newFrameTopPct, setNewFrameTopPct] = useState('21');
  const [newFrameLeftPct, setNewFrameLeftPct] = useState('24');
  const [newFrameSizePct, setNewFrameSizePct] = useState('52');

  // 2. Outer Card Frames & Deposit Card Settings + 3. WhatsApp Hub Settings
  const [outerDraft, setOuterDraft] = useState({
    appsCardFrameUrl: '',
    depositCardTitle: 'إيداع رصيد',
    depositCardSubtitle: 'فودافون كاش • إنستا باي • تحويل',
    depositCardImageUrl: '',
    depositCardFrameUrl: '',
    whatsappEnabled: false,
    whatsappNumber1: '',
    whatsappNumber2: '',
    whatsappChannelUrl: '',
    whatsappChannelLabel: 'انضم لقناة الواتساب لمتابعة العروض والجديد أولاً بأول',
  });
  const [savingOuterSettings, setSavingOuterSettings] = useState(false);
  const [savingWhatsapp, setSavingWhatsapp] = useState(false);

  // 4. Custom Homepage Sections & Internal Items CRUD
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionSubtitle, setNewSectionSubtitle] = useState('');
  const [newSectionImageUrl, setNewSectionImageUrl] = useState('');
  const [newSectionFrameUrl, setNewSectionFrameUrl] = useState('');
  const [savingSection, setSavingSection] = useState(false);

  const [expandedSectionId, setExpandedSectionId] = useState<number | null>(null);
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [sectionDraft, setSectionDraft] = useState<{
    titleAr: string;
    subtitleAr: string;
    imageUrl: string;
    frameImageUrl: string;
  } | null>(null);

  const [addingItemForSectionId, setAddingItemForSectionId] = useState<number | null>(null);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemSubtitle, setNewItemSubtitle] = useState('');
  const [newItemBadge, setNewItemBadge] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemImageUrl, setNewItemImageUrl] = useState('');
  const [newItemTargetType, setNewItemTargetType] = useState<CustomSectionTargetType>('apps');
  const [newItemTargetValue, setNewItemTargetValue] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setOuterDraft({
      appsCardFrameUrl: settings.appsCardFrameUrl ?? '',
      depositCardTitle: settings.depositCardTitle || 'إيداع رصيد',
      depositCardSubtitle:
        settings.depositCardSubtitle || 'فودافون كاش • إنستا باي • تحويل',
      depositCardImageUrl: settings.depositCardImageUrl ?? '',
      depositCardFrameUrl: settings.depositCardFrameUrl ?? '',
      whatsappEnabled: Boolean(settings.whatsappEnabled),
      whatsappNumber1: settings.whatsappNumber1 ?? '',
      whatsappNumber2: settings.whatsappNumber2 ?? '',
      whatsappChannelUrl: settings.whatsappChannelUrl ?? '',
      whatsappChannelLabel:
        settings.whatsappChannelLabel ||
        'انضم لقناة الواتساب لمتابعة العروض والجديد أولاً بأول',
    });
  }, [settings]);

  const selectedEditFrame = useMemo(
    () => appFrames.find((f) => f.id === selectedEditFrameId) ?? null,
    [appFrames, selectedEditFrameId]
  );

  useEffect(() => {
    if (selectedEditFrameId === null && appFrames.length > 0) {
      setSelectedEditFrameId(activeFrameId ?? appFrames[0].id);
    }
  }, [appFrames, activeFrameId, selectedEditFrameId]);

  useEffect(() => {
    if (!selectedEditFrame) {
      setFrameDraft(null);
      return;
    }
    setFrameDraft({
      name: selectedEditFrame.name,
      insetShape: selectedEditFrame.insetShape === 'circle' ? 'circle' : 'rounded',
      insetTopPct: String(selectedEditFrame.insetTopPct),
      insetLeftPct: String(selectedEditFrame.insetLeftPct),
      insetSizePct: String(selectedEditFrame.insetSizePct),
      isTransparentCenter: Boolean(selectedEditFrame.isTransparentCenter),
    });
  }, [selectedEditFrame]);

  const previewFrameObj = useMemo<AppFrame | null>(() => {
    if (!selectedEditFrame || !frameDraft) return null;
    const clampPct = (val: string, fallback: number, min: number, max: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };
    return {
      ...selectedEditFrame,
      name: frameDraft.name || selectedEditFrame.name,
      insetShape: frameDraft.insetShape,
      insetTopPct: clampPct(frameDraft.insetTopPct, selectedEditFrame.insetTopPct, 0, 60),
      insetLeftPct: clampPct(frameDraft.insetLeftPct, selectedEditFrame.insetLeftPct, 0, 60),
      insetSizePct: clampPct(frameDraft.insetSizePct, selectedEditFrame.insetSizePct, 25, 95),
      isTransparentCenter: frameDraft.isTransparentCenter,
    };
  }, [selectedEditFrame, frameDraft]);

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (url: string) => void
  ) => {
    onError(null);
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const optimized = await readAndOptimizeImageFile(file);
      onResult(optimized);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'تعذر قراءة ملف الصورة.');
    } finally {
      inputEl.value = '';
    }
  };

  const handleSetActiveAppFrame = async (frameId: number | null) => {
    setBusyFrameAction(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ activeAppFrameId: frameId }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر تفعيل الإطار.');
        return;
      }
      if (frameId !== null) {
        setSelectedEditFrameId(frameId);
      }
      await onRefresh();
      onNotify(
        frameId === null
          ? 'تم إيقاف الإطار والعودة للعرض الافتراضي.'
          : 'تم تطبيق الإطار المختار على جميع التطبيقات بنجاح.'
      );
    } finally {
      setBusyFrameAction(false);
    }
  };

  const handleSaveFrameCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEditFrame || !frameDraft) return;
    setBusyFrameAction(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/frames/${selectedEditFrame.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: frameDraft.name.trim() || selectedEditFrame.name,
          insetShape: frameDraft.insetShape,
          insetTopPct: Number(frameDraft.insetTopPct) || 18,
          insetLeftPct: Number(frameDraft.insetLeftPct) || 20,
          insetSizePct: Number(frameDraft.insetSizePct) || 60,
          isTransparentCenter: frameDraft.isTransparentCenter,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ ضبط أبعاد الإطار.');
        return;
      }
      await onRefresh();
      onNotify('تم حفظ أبعاد الإطار وتناسقه مع صور التطبيقات.');
    } finally {
      setBusyFrameAction(false);
    }
  };

  const handleCreateFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFrameName.trim() || !newFrameImageUrl) {
      onError('يرجى إدخال اسم الإطار ورفع صورته أولاً.');
      return;
    }
    setBusyFrameAction(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/frames', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newFrameName.trim(),
          imageUrl: newFrameImageUrl,
          isTransparentCenter: newFrameTransparent,
          insetShape: newFrameShape,
          insetTopPct: Number(newFrameTopPct) || 20,
          insetLeftPct: Number(newFrameLeftPct) || 22,
          insetSizePct: Number(newFrameSizePct) || 56,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر رفع الإطار الجديد.');
        return;
      }
      setShowAddFrame(false);
      setNewFrameName('');
      setNewFrameImageUrl('');
      await onRefresh();
      if (data.frame?.id) {
        setSelectedEditFrameId(data.frame.id);
      }
      onNotify('تمت إضافة الإطار الجديد لقائمة الإطارات.');
    } finally {
      setBusyFrameAction(false);
    }
  };

  const handleDeleteFrame = async (frameId: number) => {
    setBusyFrameAction(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/frames/${frameId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حذف الإطار.');
        return;
      }
      if (selectedEditFrameId === frameId) {
        setSelectedEditFrameId(null);
      }
      await onRefresh();
      onNotify('تم حذف الإطار بنجاح.');
    } finally {
      setBusyFrameAction(false);
    }
  };

  const handleSaveOuterCards = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOuterSettings(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appsCardFrameUrl: outerDraft.appsCardFrameUrl || null,
          depositCardTitle: outerDraft.depositCardTitle.trim() || 'إيداع رصيد',
          depositCardSubtitle:
            outerDraft.depositCardSubtitle.trim() || 'فودافون كاش • إنستا باي • تحويل',
          depositCardImageUrl: outerDraft.depositCardImageUrl || null,
          depositCardFrameUrl: outerDraft.depositCardFrameUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ إطارات وبطاقات الواجهة.');
        return;
      }
      await onRefresh();
      onNotify('تم حفظ إطارات وصور قسمي التطبيقات والإيداع بنجاح.');
    } finally {
      setSavingOuterSettings(false);
    }
  };

  const handleSaveWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWhatsapp(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          whatsappEnabled: outerDraft.whatsappEnabled,
          whatsappNumber1: outerDraft.whatsappNumber1.trim(),
          whatsappNumber2: outerDraft.whatsappNumber2.trim(),
          whatsappChannelUrl: outerDraft.whatsappChannelUrl.trim(),
          whatsappChannelLabel:
            outerDraft.whatsappChannelLabel.trim() ||
            'انضم لقناة الواتساب لمتابعة العروض والجديد أولاً بأول',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ إعدادات الواتساب.');
        return;
      }
      await onRefresh();
      onNotify('تم تحديث منطقة أرقام وقناة الواتساب بنجاح.');
    } finally {
      setSavingWhatsapp(false);
    }
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionTitle.trim()) {
      onError('يرجى إدخال اسم القسم.');
      return;
    }
    setSavingSection(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/sections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          titleAr: newSectionTitle.trim(),
          subtitleAr: newSectionSubtitle.trim(),
          imageUrl: newSectionImageUrl || undefined,
          frameImageUrl: newSectionFrameUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر إضافة القسم.');
        return;
      }
      setShowAddSection(false);
      setNewSectionTitle('');
      setNewSectionSubtitle('');
      setNewSectionImageUrl('');
      setNewSectionFrameUrl('');
      await onRefresh();
      if (data.section?.id) {
        setExpandedSectionId(data.section.id);
      }
      onNotify('تم إنشاء القسم الإضافي بنجاح. يمكنك الآن إضافة عناصره بالداخل.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleSaveSectionEdit = async (e: React.FormEvent, sectionId: number) => {
    e.preventDefault();
    if (!sectionDraft) return;
    setSavingSection(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/sections/${sectionId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          titleAr: sectionDraft.titleAr.trim(),
          subtitleAr: sectionDraft.subtitleAr.trim(),
          imageUrl: sectionDraft.imageUrl || undefined,
          frameImageUrl: sectionDraft.frameImageUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر تحديث القسم.');
        return;
      }
      setEditingSectionId(null);
      setSectionDraft(null);
      await onRefresh();
      onNotify('تم تحديث القسم بنجاح.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleToggleSection = async (sec: CustomSection) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/sections/${sec.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !sec.isActive }),
    });
    if (res.ok) {
      await onRefresh();
      onNotify(sec.isActive ? 'تم إخفاء القسم من الواجهة.' : 'تم إظهار القسم في الواجهة.');
    }
  };

  const handleDeleteSection = async (sectionId: number) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/sections/${sectionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onRefresh();
      onNotify('تم حذف القسم وجميع عناصره.');
    }
  };

  const handleCreateSectionItem = async (e: React.FormEvent, sectionId: number) => {
    e.preventDefault();
    if (!newItemTitle.trim()) {
      onError('يرجى إدخال عنوان العنصر.');
      return;
    }
    setSavingItem(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/section-items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sectionId,
          titleAr: newItemTitle.trim(),
          subtitleAr: newItemSubtitle.trim(),
          badgeText: newItemBadge.trim(),
          priceText: newItemPrice.trim(),
          imageUrl: newItemImageUrl || undefined,
          targetType: newItemTargetType,
          targetValue: newItemTargetValue.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر إضافة العنصر.');
        return;
      }
      setAddingItemForSectionId(null);
      setNewItemTitle('');
      setNewItemSubtitle('');
      setNewItemBadge('');
      setNewItemPrice('');
      setNewItemImageUrl('');
      setNewItemTargetType('apps');
      setNewItemTargetValue('');
      await onRefresh();
      onNotify('تمت إضافة العنصر داخل القسم بنجاح.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleSectionItem = async (item: CustomSectionItem) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/section-items/${item.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    if (res.ok) {
      await onRefresh();
    }
  };

  const handleDeleteSectionItem = async (itemId: number) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/section-items/${itemId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await onRefresh();
      onNotify('تم حذف العنصر من القسم.');
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. GLOBAL APP ICON FRAMES MANAGER */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-[#FACC15]/30 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Frame className="w-5 h-5 text-[#FACC15]" />
              <span>إطارات أيقونات جميع التطبيقات بالمنصة</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              اختر إطاراً ليظهر حول صور كل التطبيقات تلقائياً أو ألغِ الإطار، واضبط أبعاد الصورة داخل الإطار بدقة.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyFrameAction}
              onClick={() => {
                void handleSetActiveAppFrame(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                activeFrameId === null
                  ? 'bg-[#FACC15] text-[#07070D] border-[#FACC15]'
                  : 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/15'
              }`}
            >
              بدون إطار (افتراضي)
            </button>
            <button
              type="button"
              onClick={() => setShowAddFrame((v) => !v)}
              className="shimmer-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>رفع إطار جديد</span>
            </button>
          </div>
        </div>

        {showAddFrame && (
          <form
            onSubmit={handleCreateFrame}
            className="rounded-xl bg-[#07070D]/90 border border-purple-400/35 p-4 space-y-4"
          >
            <h3 className="font-display font-bold text-sm text-white">إضافة إطار جديد من جهازك</h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-3 flex flex-col items-center gap-2">
                <div className="w-28 h-28 rounded-2xl bg-[#12121F] border border-dashed border-white/20 overflow-hidden flex items-center justify-center">
                  {newFrameImageUrl ? (
                    <img
                      src={newFrameImageUrl}
                      alt="معاينة الإطار"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Frame className="w-7 h-7 text-slate-500" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>اختيار صورة الإطار</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void handleUploadImage(e, setNewFrameImageUrl);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-300 mb-1">اسم الإطار</label>
                  <input
                    type="text"
                    required
                    value={newFrameName}
                    onChange={(e) => setNewFrameName(e.target.value)}
                    placeholder="مثال: الإطار الذهبي الملكي"
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">شكل الفتحة</label>
                  <select
                    value={newFrameShape}
                    onChange={(e) =>
                      setNewFrameShape(e.target.value === 'circle' ? 'circle' : 'rounded')
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  >
                    <option value="rounded">مربع بحواف ناعمة</option>
                    <option value="circle">دائري</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">المسافة من الأعلى (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={newFrameTopPct}
                    onChange={(e) => setNewFrameTopPct(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">المسافة من اليسار (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={newFrameLeftPct}
                    onChange={(e) => setNewFrameLeftPct(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">حجم أيقونة التطبيق (%)</label>
                  <input
                    type="number"
                    min={25}
                    max={95}
                    value={newFrameSizePct}
                    onChange={(e) => setNewFrameSizePct(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                  />
                </div>
                <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={newFrameTransparent}
                    onChange={(e) => setNewFrameTransparent(e.target.checked)}
                  />
                  <span>صورة الإطار مفرغة من المنتصف (PNG شفاف يظهر فوق صورة التطبيق)</span>
                </label>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busyFrameAction}
                className="px-4 py-2 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
              >
                حفظ الإطار وإضافته
              </button>
              <button
                type="button"
                onClick={() => setShowAddFrame(false)}
                className="px-3.5 py-2 rounded-lg border border-white/15 text-slate-300 text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}

        {/* Frames Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {appFrames.map((frame) => {
            const isActive = activeFrameId === frame.id;
            const isSelectedForEdit = selectedEditFrameId === frame.id;
            return (
              <div
                key={frame.id}
                className={`rounded-2xl p-2.5 border transition-all flex flex-col gap-2.5 ${
                  isActive
                    ? 'bg-[#20163B] border-[#FACC15] shadow-[0_0_24px_-8px_rgba(250,204,21,0.55)]'
                    : isSelectedForEdit
                      ? 'bg-[#17142C] border-purple-400/70'
                      : 'bg-[#07070D]/85 border-white/10 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedEditFrameId(frame.id)}
                  className="w-full flex flex-col items-center gap-2 cursor-pointer"
                >
                  <AppArtwork
                    imageUrl={sampleAppImage}
                    name={sampleAppName}
                    variant="tile"
                    frameOverride={frame}
                    className="w-24 h-24 sm:w-28 sm:h-28"
                  />
                  <span className="text-xs font-bold text-white line-clamp-1">{frame.name}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyFrameAction}
                    onClick={() => {
                      void handleSetActiveAppFrame(isActive ? null : frame.id);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center justify-center gap-1 ${
                      isActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-[#FACC15] text-[#07070D] hover:bg-amber-300'
                    }`}
                  >
                    {isActive ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>مفعّل</span>
                      </>
                    ) : (
                      <span>تفعيل</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyFrameAction}
                    onClick={() => {
                      void handleDeleteFrame(frame.id);
                    }}
                    aria-label={`حذف ${frame.name}`}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Frame Calibration Bar */}
        {selectedEditFrame && frameDraft && previewFrameObj && (
          <form
            onSubmit={handleSaveFrameCalibration}
            className="rounded-xl bg-[#07070D]/90 border border-white/12 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
          >
            <div className="md:col-span-3 flex flex-col items-center gap-2">
              <span className="text-[11px] font-bold text-[#FACC15]">معاينة التناسق المباشرة</span>
              <AppArtwork
                imageUrl={sampleAppImage}
                name={sampleAppName}
                variant="tile"
                frameOverride={previewFrameObj}
                className="w-32 h-32"
              />
            </div>

            <div className="md:col-span-9 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="col-span-2 sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">اسم الإطار</label>
                <input
                  type="text"
                  value={frameDraft.name}
                  onChange={(e) => setFrameDraft({ ...frameDraft, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">الشكل الداخلي</label>
                <select
                  value={frameDraft.insetShape}
                  onChange={(e) =>
                    setFrameDraft({
                      ...frameDraft,
                      insetShape: e.target.value === 'circle' ? 'circle' : 'rounded',
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                >
                  <option value="rounded">مربع بحواف دائرية</option>
                  <option value="circle">دائري</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">من الأعلى (%)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={frameDraft.insetTopPct}
                  onChange={(e) =>
                    setFrameDraft({ ...frameDraft, insetTopPct: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">من اليسار (%)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={frameDraft.insetLeftPct}
                  onChange={(e) =>
                    setFrameDraft({ ...frameDraft, insetLeftPct: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">حجم الصورة (%)</label>
                <input
                  type="number"
                  min={25}
                  max={95}
                  value={frameDraft.insetSizePct}
                  onChange={(e) =>
                    setFrameDraft({ ...frameDraft, insetSizePct: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                />
              </div>

              <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={frameDraft.isTransparentCenter}
                    onChange={(e) =>
                      setFrameDraft({
                        ...frameDraft,
                        isTransparentCenter: e.target.checked,
                      })
                    }
                  />
                  <span>المنتصف شفاف (يركب الإطار فوق صورة التطبيق)</span>
                </label>

                <button
                  type="submit"
                  disabled={busyFrameAction}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ ضبط أبعاد الإطار</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* 2. LUXURY OUTER FRAMES & IMAGES FOR APPS & DEPOSIT HOMEPAGE CARDS */}
      <form
        onSubmit={handleSaveOuterCards}
        className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FACC15]" />
            <span>الإطارات الفخمة وصور قسمي «شحن التطبيقات» و«إيداع الرصيد» بالواجهة</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            أضف إطاراً خارجياً فخماً لقسم التطبيقات وقسم الإيداع مع التحكم في صورة الإيداع وعنوانه ووصفه.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Apps Card Outer Frame */}
          <div className="rounded-xl bg-[#07070D]/85 border border-white/10 p-4 space-y-3">
            <p className="text-xs font-bold text-[#FACC15]">الإطار الخارجي لبطاقة «شحن تطبيقات»</p>
            <div className="relative h-32 rounded-xl bg-[#12121F] border border-white/10 overflow-hidden flex items-center justify-center">
              {outerDraft.appsCardFrameUrl ? (
                <img
                  src={outerDraft.appsCardFrameUrl}
                  alt="إطار قسم التطبيقات"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-500">لم يتم تعيين إطار خارجي بعد</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>رفع إطار للتطبيقات</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleUploadImage(e, (url) =>
                      setOuterDraft((prev) => ({ ...prev, appsCardFrameUrl: url }))
                    );
                  }}
                  className="sr-only"
                />
              </label>
              {outerDraft.appsCardFrameUrl && (
                <button
                  type="button"
                  onClick={() => setOuterDraft((prev) => ({ ...prev, appsCardFrameUrl: '' }))}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 text-xs cursor-pointer"
                >
                  إزالة الإطار
                </button>
              )}
            </div>
          </div>

          {/* Deposit Card Image, Outer Frame, Title & Subtitle */}
          <div className="rounded-xl bg-[#07070D]/85 border border-white/10 p-4 space-y-3">
            <p className="text-xs font-bold text-emerald-300">بطاقة وإطار قسم «إيداع رصيد»</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-slate-400">صورة بطاقة الإيداع</span>
                <div className="h-24 rounded-xl bg-[#12121F] border border-white/10 overflow-hidden flex items-center justify-center">
                  {outerDraft.depositCardImageUrl ? (
                    <img
                      src={outerDraft.depositCardImageUrl}
                      alt="صورة الإيداع"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-500">الصورة الافتراضية</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8B5CF6]/25 border border-[#8B5CF6]/50 text-[11px] text-white cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>تغيير الصورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleUploadImage(e, (url) =>
                          setOuterDraft((prev) => ({ ...prev, depositCardImageUrl: url }))
                        );
                      }}
                      className="sr-only"
                    />
                  </label>
                  {outerDraft.depositCardImageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setOuterDraft((prev) => ({ ...prev, depositCardImageUrl: '' }))
                      }
                      className="text-[11px] text-rose-300 cursor-pointer"
                    >
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-slate-400">الإطار الخارجي للإيداع</span>
                <div className="h-24 rounded-xl bg-[#12121F] border border-white/10 overflow-hidden flex items-center justify-center">
                  {outerDraft.depositCardFrameUrl ? (
                    <img
                      src={outerDraft.depositCardFrameUrl}
                      alt="إطار الإيداع"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-500">بدون إطار خارجي</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-[11px] text-emerald-200 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>رفع إطار</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleUploadImage(e, (url) =>
                          setOuterDraft((prev) => ({ ...prev, depositCardFrameUrl: url }))
                        );
                      }}
                      className="sr-only"
                    />
                  </label>
                  {outerDraft.depositCardFrameUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setOuterDraft((prev) => ({ ...prev, depositCardFrameUrl: '' }))
                      }
                      className="text-[11px] text-rose-300 cursor-pointer"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <input
                type="text"
                value={outerDraft.depositCardTitle}
                onChange={(e) =>
                  setOuterDraft((prev) => ({ ...prev, depositCardTitle: e.target.value }))
                }
                placeholder="عنوان بطاقة الإيداع"
                className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
              />
              <input
                type="text"
                value={outerDraft.depositCardSubtitle}
                onChange={(e) =>
                  setOuterDraft((prev) => ({ ...prev, depositCardSubtitle: e.target.value }))
                }
                placeholder="النص الفرعي لبطاقة الإيداع"
                className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingOuterSettings}
          className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          {savingOuterSettings && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>حفظ إطارات وصور القسمين</span>
        </button>
      </form>

      {/* 3. WHATSAPP SUPPORT NUMBERS & CHANNEL MANAGER */}
      <form
        onSubmit={handleSaveWhatsapp}
        className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-emerald-400/25 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <span>منطقة تواصل الواتساب وقناة المتابعة</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              أضف رقمي واتساب للتواصل السريع ورابط قناة الواتساب مع إمكانية إظهار أو إخفاء المنطقة كاملة بالمنصة.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#07070D] border border-emerald-400/35 text-xs font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={outerDraft.whatsappEnabled}
              onChange={(e) =>
                setOuterDraft((prev) => ({ ...prev, whatsappEnabled: e.target.checked }))
              }
            />
            <span>{outerDraft.whatsappEnabled ? 'ظاهر بالمنصة ✓' : 'مخفي من المنصة'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              رقم الواتساب الأول (مع رمز الدولة، مثال: +201012345678)
            </label>
            <input
              type="text"
              dir="ltr"
              value={outerDraft.whatsappNumber1}
              onChange={(e) =>
                setOuterDraft((prev) => ({ ...prev, whatsappNumber1: e.target.value }))
              }
              placeholder="+2010..."
              className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              رقم الواتساب الثاني (اختياري)
            </label>
            <input
              type="text"
              dir="ltr"
              value={outerDraft.whatsappNumber2}
              onChange={(e) =>
                setOuterDraft((prev) => ({ ...prev, whatsappNumber2: e.target.value }))
              }
              placeholder="+2011..."
              className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              عنوان زر قناة الواتساب
            </label>
            <input
              type="text"
              value={outerDraft.whatsappChannelLabel}
              onChange={(e) =>
                setOuterDraft((prev) => ({ ...prev, whatsappChannelLabel: e.target.value }))
              }
              placeholder="انضم لقناة الواتساب لمتابعة العروض والجديد أولاً بأول"
              className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">
              رابط قناة الواتساب (https://whatsapp.com/channel/...)
            </label>
            <input
              type="url"
              dir="ltr"
              value={outerDraft.whatsappChannelUrl}
              onChange={(e) =>
                setOuterDraft((prev) => ({ ...prev, whatsappChannelUrl: e.target.value }))
              }
              placeholder="https://whatsapp.com/channel/..."
              className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingWhatsapp}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07070D] text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          {savingWhatsapp && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>حفظ إعدادات الواتساب</span>
        </button>
      </form>

      {/* 4. CUSTOM HOMEPAGE SECTIONS & INTERNAL ITEMS */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#FACC15]" />
              <span>أقسام إضافية بالواجهة الرئيسية ({customSections.length})</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              أضف أقساماً جديدة أسفل بطاقتي التطبيقات والإيداع بالرئيسية مع صورة وإطار مخصص وعناصر داخلية تتحكم بها بالكامل.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddSection((v) => !v)}
            className="shimmer-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة قسم جديد</span>
          </button>
        </div>

        {showAddSection && (
          <form
            onSubmit={handleCreateSection}
            className="rounded-xl bg-[#07070D]/90 border border-[#FACC15]/35 p-4 space-y-4"
          >
            <h3 className="font-display font-bold text-sm text-white">إنشاء قسم جديد في الرئيسية</h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-4 flex flex-col gap-2">
                <div className="h-28 rounded-xl bg-[#12121F] border border-dashed border-white/20 overflow-hidden flex items-center justify-center">
                  {newSectionImageUrl ? (
                    <img
                      src={newSectionImageUrl}
                      alt="معاينة القسم"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs text-slate-500">صورة الغلاف (اختياري)</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B5CF6]/25 border border-[#8B5CF6]/45 text-xs text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>صورة القسم</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleUploadImage(e, setNewSectionImageUrl);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/45 text-xs text-amber-200 cursor-pointer">
                    <Frame className="w-3.5 h-3.5" />
                    <span>{newSectionFrameUrl ? 'تم إرفاق إطار ✓' : 'إطار خارجي'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleUploadImage(e, setNewSectionFrameUrl);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="md:col-span-8 space-y-3">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">اسم القسم</label>
                  <input
                    type="text"
                    required
                    value={newSectionTitle}
                    onChange={(e) => setNewSectionTitle(e.target.value)}
                    placeholder="مثال: عروض الوكلاء والهدايا المميزة"
                    className="w-full h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">الوصف المختصر</label>
                  <input
                    type="text"
                    value={newSectionSubtitle}
                    onChange={(e) => setNewSectionSubtitle(e.target.value)}
                    placeholder="باقات حصرية بخصومات خاصة"
                    className="w-full h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingSection}
                className="px-4 py-2 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
              >
                {savingSection ? 'جاري الإنشاء...' : 'نشر القسم بالواجهة'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddSection(false)}
                className="px-3.5 py-2 rounded-lg border border-white/15 text-slate-300 text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}

        {customSections.length === 0 ? (
          <p className="text-xs text-slate-400">
            لا توجد أقسام إضافية حالياً. اضغط «إضافة قسم جديد» لإنشاء قسم يظهر بالواجهة الرئيسية.
          </p>
        ) : (
          <div className="space-y-4">
            {customSections.map((sec) => {
              const isExpanded = expandedSectionId === sec.id;
              const isEditing = editingSectionId === sec.id && sectionDraft !== null;
              const isAddingItem = addingItemForSectionId === sec.id;

              return (
                <div
                  key={sec.id}
                  className="rounded-xl bg-[#07070D]/85 border border-white/12 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={sec.imageUrl}
                        alt={sec.titleAr}
                        className="w-16 h-12 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display font-bold text-sm text-white truncate">
                            {sec.titleAr}
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              sec.isActive
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {sec.isActive ? 'ظاهر' : 'مخفي'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {sec.subtitleAr || 'بدون وصف'} · {sec.items.length} عناصر داخلية
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSectionId(isExpanded ? null : sec.id)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-white cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>العناصر ({sec.items.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingSectionId(null);
                            setSectionDraft(null);
                          } else {
                            setEditingSectionId(sec.id);
                            setSectionDraft({
                              titleAr: sec.titleAr,
                              subtitleAr: sec.subtitleAr,
                              imageUrl: sec.imageUrl,
                              frameImageUrl: sec.frameImageUrl || '',
                            });
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white/8 text-slate-200 cursor-pointer"
                      >
                        {isEditing ? 'إغلاق' : 'تعديل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleToggleSection(sec);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/12 text-slate-300 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{sec.isActive ? 'إخفاء' : 'إظهار'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteSection(sec.id);
                        }}
                        className="p-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        aria-label="حذف القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && sectionDraft && (
                    <form
                      onSubmit={(e) => {
                        void handleSaveSectionEdit(e, sec.id);
                      }}
                      className="rounded-xl bg-[#12121F] border border-white/10 p-3.5 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={sectionDraft.titleAr}
                          onChange={(e) =>
                            setSectionDraft({ ...sectionDraft, titleAr: e.target.value })
                          }
                          placeholder="اسم القسم"
                          className="h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
                        />
                        <input
                          type="text"
                          value={sectionDraft.subtitleAr}
                          onChange={(e) =>
                            setSectionDraft({ ...sectionDraft, subtitleAr: e.target.value })
                          }
                          placeholder="الوصف"
                          className="h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 text-xs text-white cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>تغيير الصورة</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                void handleUploadImage(e, (url) =>
                                  setSectionDraft((prev) =>
                                    prev ? { ...prev, imageUrl: url } : null
                                  )
                                );
                              }}
                              className="sr-only"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-xs text-amber-200 cursor-pointer">
                            <Frame className="w-3.5 h-3.5" />
                            <span>تغيير الإطار</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                void handleUploadImage(e, (url) =>
                                  setSectionDraft((prev) =>
                                    prev ? { ...prev, frameImageUrl: url } : null
                                  )
                                );
                              }}
                              className="sr-only"
                            />
                          </label>
                        </div>
                        <button
                          type="submit"
                          disabled={savingSection}
                          className="px-4 py-1.5 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                        >
                          حفظ التعديل
                        </button>
                      </div>
                    </form>
                  )}

                  {isExpanded && (
                    <div className="rounded-xl bg-[#10101D] border border-white/10 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#FACC15]">
                          عناصر داخل قسم «{sec.titleAr}»
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAddingItemForSectionId(isAddingItem ? null : sec.id)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#8B5CF6] text-white text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إضافة عنصر</span>
                        </button>
                      </div>

                      {isAddingItem && (
                        <form
                          onSubmit={(e) => {
                            void handleCreateSectionItem(e, sec.id);
                          }}
                          className="rounded-xl bg-[#07070D] border border-purple-400/30 p-3 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              required
                              value={newItemTitle}
                              onChange={(e) => setNewItemTitle(e.target.value)}
                              placeholder="اسم العنصر (مثال: عرض 10,000 كوينز)"
                              className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                            <input
                              type="text"
                              value={newItemSubtitle}
                              onChange={(e) => setNewItemSubtitle(e.target.value)}
                              placeholder="وصف مختصر (اختياري)"
                              className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                            <input
                              type="text"
                              value={newItemBadge}
                              onChange={(e) => setNewItemBadge(e.target.value)}
                              placeholder="شارة أعلى البطاقة (مثال: خصم 15%)"
                              className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                            <input
                              type="text"
                              value={newItemPrice}
                              onChange={(e) => setNewItemPrice(e.target.value)}
                              placeholder="السعر / البونص (مثال: $9.50)"
                              className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                            <select
                              value={newItemTargetType}
                              onChange={(e) =>
                                setNewItemTargetType(
                                  e.target.value as CustomSectionTargetType
                                )
                              }
                              className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            >
                              <option value="apps">فتح صفحة التطبيقات</option>
                              <option value="app">فتح تطبيق محدد</option>
                              <option value="wallet">فتح صفحة المحفظة والإيداع</option>
                              <option value="contact">فتح صفحة الشكاوى والتواصل</option>
                              <option value="url">فتح رابط خارجي (https)</option>
                            </select>
                            {newItemTargetType === 'app' ? (
                              <select
                                value={newItemTargetValue}
                                onChange={(e) => setNewItemTargetValue(e.target.value)}
                                className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                              >
                                <option value="">اختر التطبيق...</option>
                                {apps.map((a) => (
                                  <option key={a.id} value={a.slug}>
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                            ) : newItemTargetType === 'url' ? (
                              <input
                                type="url"
                                dir="ltr"
                                value={newItemTargetValue}
                                onChange={(e) => setNewItemTargetValue(e.target.value)}
                                placeholder="https://..."
                                className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                              />
                            ) : (
                              <div className="flex items-center">
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 text-xs text-white cursor-pointer">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{newItemImageUrl ? 'تم اختيار صورة ✓' : 'صورة العنصر'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                      void handleUploadImage(e, setNewItemImageUrl);
                                    }}
                                    className="sr-only"
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          {(newItemTargetType === 'app' || newItemTargetType === 'url') && (
                            <div>
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 text-xs text-white cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{newItemImageUrl ? 'تم اختيار صورة ✓' : 'صورة العنصر (اختياري)'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => {
                                    void handleUploadImage(e, setNewItemImageUrl);
                                  }}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={savingItem}
                              className="px-4 py-1.5 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                            >
                              {savingItem ? 'جاري الإضافة...' : 'إضافة العنصر'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAddingItemForSectionId(null)}
                              className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-300 text-xs cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </form>
                      )}

                      {sec.items.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          لا توجد عناصر داخل هذا القسم بعد.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {sec.items.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-lg bg-[#07070D] border border-white/10 p-2.5 flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={item.imageUrl}
                                  alt={item.titleAr}
                                  className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">
                                    {item.titleAr}
                                  </p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {item.priceText || item.subtitleAr || item.targetType}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void handleToggleSectionItem(item);
                                  }}
                                  className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                                    item.isActive
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-300'
                                  }`}
                                >
                                  {item.isActive ? 'ظاهر' : 'مخفي'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void handleDeleteSectionItem(item.id);
                                  }}
                                  className="p-1 rounded text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                                  aria-label="حذف العنصر"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
