-- E-Visa initial schema (Supabase / PostgreSQL)
-- Run in order in the Supabase SQL editor or via CLI migrations.

-- 1. Users (extends Supabase auth.users)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT,
  passport_number TEXT,
  date_of_birth DATE,
  nationality TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_admin BOOLEAN DEFAULT FALSE
);

-- 2. Visa Categories
CREATE TABLE public.visa_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_ru TEXT NOT NULL,
  description TEXT,
  description_ru TEXT,
  price_usd DECIMAL(10,2) NOT NULL,
  price_kgs DECIMAL(10,2) NOT NULL,
  processing_days_min INT NOT NULL,
  processing_days_max INT NOT NULL,
  validity_days INT,
  required_documents JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Applications
CREATE TABLE public.applications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  visa_category_id INT REFERENCES public.visa_categories(id) NOT NULL,
  status TEXT DEFAULT 'submitted' CHECK (status IN (
    'submitted',
    'documents_review',
    'sent_to_bishkek',
    'visa_processing',
    'visa_ready'
  )),
  full_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  passport_number TEXT NOT NULL,
  passport_expiry DATE NOT NULL,
  nationality TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  purpose_of_visit TEXT,
  entry_date DATE,
  exit_date DATE,
  additional_info TEXT,
  visa_pdf_url TEXT,
  telegram_message_id BIGINT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Documents
CREATE TABLE public.documents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN (
    'passport_photo',
    'passport_scan',
    'portrait_photo',
    'invitation_letter',
    'other'
  )),
  file_url TEXT NOT NULL,
  file_name TEXT,
  file_size INT,
  validation_status TEXT DEFAULT 'pending' CHECK (validation_status IN (
    'pending', 'passed', 'failed'
  )),
  validation_errors JSONB,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Status History
CREATE TABLE public.status_history (
  id SERIAL PRIMARY KEY,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id),
  note TEXT,
  changed_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Admin Notifications
CREATE TABLE public.notifications (
  id SERIAL PRIMARY KEY,
  application_id UUID REFERENCES public.applications(id),
  type TEXT NOT NULL,
  message TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view own applications" ON public.applications
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own applications" ON public.applications
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view own documents" ON public.documents
  FOR SELECT USING (
    application_id IN (
      SELECT id FROM public.applications WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own documents" ON public.documents
  FOR INSERT WITH CHECK (
    application_id IN (
      SELECT id FROM public.applications WHERE user_id = auth.uid()
    )
  );

-- Admin bypass policies
CREATE POLICY "Admins have full access to applications" ON public.applications
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE)
  );

CREATE POLICY "Admins have full access to documents" ON public.documents
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = TRUE)
  );

-- Trigger: auto-log status changes
CREATE OR REPLACE FUNCTION public.log_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.status_history (application_id, old_status, new_status)
    VALUES (NEW.id, OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_status_change
  AFTER UPDATE ON public.applications
  FOR EACH ROW
  EXECUTE FUNCTION public.log_status_change();

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Seed: default visa categories (8 records)
INSERT INTO public.visa_categories (
  name,
  name_ru,
  description,
  description_ru,
  price_usd,
  price_kgs,
  processing_days_min,
  processing_days_max,
  validity_days,
  required_documents
) VALUES
(
  'tourist_30d',
  'Туристическая 30 дней',
  'Tourism purpose visa for short stay.',
  'Туристическая виза для краткосрочного пребывания.',
  60.00,
  5200.00,
  5,
  7,
  30,
  '["Загранпаспорт","Фото","Анкета"]'::jsonb
),
(
  'tourist_60d',
  'Туристическая 60 дней',
  'Tourism purpose visa for medium stay.',
  'Туристическая виза для пребывания до 60 дней.',
  80.00,
  6900.00,
  5,
  7,
  60,
  '["Загранпаспорт","Фото","Анкета"]'::jsonb
),
(
  'tourist_90d',
  'Туристическая 90 дней',
  'Tourism purpose visa for extended short stay.',
  'Туристическая виза для пребывания до 90 дней.',
  100.00,
  8600.00,
  7,
  10,
  90,
  '["Загранпаспорт","Фото","Анкета"]'::jsonb
),
(
  'business_single',
  'Деловая однократная',
  'Single-entry business visa.',
  'Однократная деловая виза для переговоров и встреч.',
  90.00,
  7800.00,
  5,
  7,
  NULL,
  '["Загранпаспорт","Фото","Анкета","Приглашение"]'::jsonb
),
(
  'business_multi',
  'Деловая многократная',
  'Multiple-entry business visa.',
  'Многократная деловая виза.',
  150.00,
  12900.00,
  7,
  10,
  NULL,
  '["Загранпаспорт","Фото","Анкета","Приглашение"]'::jsonb
),
(
  'transit',
  'Транзитная',
  'Transit visa for crossing Kyrgyzstan.',
  'Транзитная виза для пересечения территории КР.',
  40.00,
  3500.00,
  1,
  3,
  3,
  '["Загранпаспорт","Фото","Билет в страну назначения"]'::jsonb
),
(
  'student',
  'Студенческая',
  'Visa for education in Kyrgyzstan.',
  'Виза для обучения в Кыргызстане.',
  70.00,
  6000.00,
  10,
  14,
  NULL,
  '["Загранпаспорт","Фото","Анкета","Приглашение от учебного заведения"]'::jsonb
),
(
  'work',
  'Рабочая',
  'Visa for legal employment in Kyrgyzstan.',
  'Виза для трудовой деятельности.',
  120.00,
  10300.00,
  14,
  21,
  NULL,
  '["Загранпаспорт","Фото","Анкета","Разрешение на работу"]'::jsonb
);
