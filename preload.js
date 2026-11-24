const { contextBridge } = require('electron');

/** Publishes only the explicitly approved public Supabase credentials. */
contextBridge.exposeInMainWorld('appConfig', Object.freeze({
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || ''
}));
