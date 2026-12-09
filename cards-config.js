/* ============================================================
   Supabase connection for the card system.

   Fill in the two values below from your Supabase dashboard:
   Project Settings -> API -> Project URL  and  anon public key.

   The anon key is designed to be public (it is shipped in every
   Supabase web app). Never put the "service_role" key here.
   ============================================================ */
window.CARDS_CONFIG = {
  supabaseUrl: "https://fxsmarcbcwcyqmmihvgy.supabase.co",
  supabaseAnonKey: "sb_publishable_v_wkgddsw1xftsZlrVxwQQ_E9dRqAZo",
  table: "cards",
  bucket: "card-images"
};
