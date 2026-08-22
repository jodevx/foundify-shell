import { createClient } from '@supabase/supabase-js';

/**
 * Cliente Supabase singleton para toda la aplicación.
 * La publishable key es pública por diseño — nunca usar la secret key aquí.
 */
export const supabase = createClient(
  'https://urlqxuirckmubeacxyul.supabase.co',
  'sb_publishable_cFENq1h6PYoJEgNGhwZijA_vB3c53nK'
);
