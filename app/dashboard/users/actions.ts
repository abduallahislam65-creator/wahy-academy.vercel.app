"use server";

import { createClient } from '@supabase/supabase-js';

// دالة إنشاء مستخدم جديد
export async function createSystemUser(email: string, password: string, fullName: string, role: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    return { success: false, error: 'المفتاح السري الفائق مفقود في Vercel' };
  }

  // 👈 إضافة دور admin ليتوافق مع الخزينة والمحاسبة
  const validRoles = ['master', 'admin', 'supervisor', 'teacher'];
  if (!validRoles.includes(role)) {
    return { success: false, error: 'تم رفض الطلب: الصلاحية غير معتمدة في النظام.' };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // 1. إنشاء حساب الدخول
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError) return { success: false, error: authError.message };

  // 2. تسجيل المستخدم في جدول الصلاحيات
  if (authData.user) {
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert([{ id: authData.user.id, full_name: fullName, role: role }]);

    if (profileError) return { success: false, error: profileError.message };
  }

  return { success: true };
}

// 👈 دالة حذف مستخدم نهائياً من النظام (Auth + Profile)
export async function deleteSystemUser(userId: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    return { success: false, error: 'المفتاح السري مفقود' };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // 1. حذف المستخدم من المصادقة (Auth)
  const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (authError) return { success: false, error: authError.message };

  // 2. حذف المستخدم من جدول البروفايل
  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .delete()
    .eq('id', userId);

  if (profileError) return { success: false, error: profileError.message };

  return { success: true };
}
