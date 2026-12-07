// ============================================================
//  1) Paste your Supabase details below (Supabase > Project Settings > API).
//     SUPABASE_URL is the Project URL only: https://xxxx.supabase.co  (nothing after .co)
//     The "anon" key is meant to be public. Your data is protected by
//     the row-level-security rules in supabase/schema.sql.
// ============================================================
window.APP_CONFIG = {
  SUPABASE_URL: "https://nkyhkokfkdpemjuaosgv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_PdXnp37aVyHgQzsGdOu0-A_oGgwtDOl",

  // Name of the optional Edge Function that writes AI questions.
  AI_FUNCTION: "generate-questions",

  // Criminologist Licensure Examination subjects and weights
  // (from the PRC program of examination, August 2026). Edit if PRC changes them.
  SUBJECTS: [
    { name: "Criminal Law and Jurisprudence",    short: "CLJ",  weight: 20 },
    { name: "Law Enforcement Administration",    short: "LEA",  weight: 15 },
    { name: "Crime Detection and Investigation", short: "CDI",  weight: 20 },
    { name: "Forensic Science",                  short: "FS",   weight: 15 },
    { name: "Criminology",                       short: "CRIM", weight: 20 },
    { name: "Correctional Administration",       short: "CA",   weight: 10 }
  ],

  // PRC rule used for the mock exam result:
  // weighted average of at least 75 and no subject below 60.
  PASS_AVERAGE: 75,
  PASS_MIN_SUBJECT: 60,

  APP_VERSION: "1.0.0"
};
