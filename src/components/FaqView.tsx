import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQ_ITEMS = [
  {
    q: 'كم يستغرق وصول الكوينز أو الجواهر بعد الدفع؟',
    a: 'طلبات الشحن من رصيد محفظتك بالمنصة تُعالج بشكل فوري وتصل غالباً خلال ثوانٍ إلى دقيقتين. أما طلبات إيداع الرصيد في المحفظة عبر فودافون كاش أو إنستا باي فتُراجع وتُضاف خلال 5 إلى 15 دقيقة بعد مطابقة الإيصال.',
  },
  {
    q: 'هل الشحن آمن؟ وهل أحتاج إلى إدخال كلمة مرور حسابي؟',
    a: 'الشحن يتم عبر رقم المعرف (User ID) الخاص بك فقط ولا نطلب مطلقاً كلمة المرور أو أي صلاحيات دخول لحسابك في أي تطبيق.',
  },
  {
    q: 'كيف أجد رقم المعرف (ID) الخاص بي داخل التطبيق؟',
    a: 'عند اختيار أي تطبيق من القائمة، ستظهر لك إرشادات واضحة ومخصصة في الخطوة الأولى توضح مكان رقم المعرف داخل ملفك الشخصي مع إمكانية التحقق الفوري قبل الدفع.',
  },
  {
    q: 'كيف يمكنني متابعة حالة طلبي بعد إتمام الدفع؟',
    a: 'فور إتمام الطلب يظهر لك رقم طلب فريد. يمكنك إدخاله في صفحة "تتبع الطلب" لمعرفة الحالة اللحظية (قيد المراجعة، جاري الشحن، مكتمل، أو مرفوض).',
  },
  {
    q: 'ماذا لو قمت بالطلب وأخطأت في رقم المعرف؟',
    a: 'إذا كان الطلب لا يزال قيد المراجعة ولم يُشحن بعد، تواصل فوراً مع فريق الدعم عبر صفحة تواصل معنا مع إرفاق رقم الطلب لتعديل المعرف قبل التنفيذ.',
  },
];

export function FaqView() {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <main className="w-full min-w-0 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          الأسئلة الشائعة
        </h1>
        <p className="text-sm text-slate-400">
          إجابات واضحة حول آلية الشحن برقم المعرف ووسائل الدفع المتاحة في FOR YOU STORE
        </p>
      </div>

      <div className="shimmer-surface divide-y divide-white/8 rounded-2xl bg-[#12121F]/90 border border-purple-400/20">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openFaqIndex === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="w-full px-6 py-5 text-right flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors cursor-pointer"
              >
                <span className="font-semibold text-base text-white">{item.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-[#FACC15]' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-sm text-slate-300 leading-relaxed max-w-3xl">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
