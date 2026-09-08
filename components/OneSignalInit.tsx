"use client";

import { useEffect } from 'react';
import OneSignal from 'react-onesignal';

export default function OneSignalInit({ userId }: { userId?: string }) {
  useEffect(() => {
    const runOneSignal = async () => {
      // التأكد من أننا في بيئة المتصفح وليس السيرفر
      if (typeof window !== "undefined") {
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
        
        // ربط الإشعارات بحساب المشرف/المدير الحالي
        if (userId) {
          OneSignal.login(userId);
        }
      }
    };
    
    runOneSignal();
  }, [userId]);

  return null; // هذا المكون لا يعرض شيئاً، فقط يعمل في الخلفية
}
