"use client";

import { useEffect, useRef } from 'react';
import OneSignal from 'react-onesignal';

export default function OneSignalInit({ userId }: { userId?: string }) {
  // استخدام useRef لضمان عدم تهيئة OneSignal أكثر من مرة واحدة
  const isInitialized = useRef(false);

  useEffect(() => {
    const runOneSignal = async () => {
      // التأكد من أننا في بيئة المتصفح
      if (typeof window === "undefined") return;

      try {
        // تهيئة OneSignal فقط إذا لم يتم تهيئته مسبقاً
        if (!isInitialized.current) {
          await OneSignal.init({
            appId: "2d454a55-6abc-4123-b8e8-8f312a41cbdf", // المفتاح الخاص بك
            allowLocalhostAsSecureOrigin: true, // مهم جداً أثناء التطوير
            notifyButton: {
              enable: true, // إظهار أيقونة الجرس للمستخدم للاشتراك
              colors: {
                'circle.background': '#C5A059', // لون الجرس ليتناسب مع هويتك
                'circle.foreground': '#12151c',
              }
            },
          });
          isInitialized.current = true;
        }

        // ربط الإشعارات بحساب المشرف/المدير الحالي (بعد التأكد من التهيئة)
        if (userId && isInitialized.current) {
          await OneSignal.login(userId);
        }
      } catch (error) {
        // التقاط أي أخطاء (مثل قيام مانع الإعلانات بحظر OneSignal) حتى لا تتعطل الصفحة
        console.error("OneSignal Initialization Error:", error);
      }
    };

    runOneSignal();
  }, [userId]);

  return null; // هذا المكون لا يعرض شيئاً، فقط يعمل في الخلفية
}
