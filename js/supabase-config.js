// Configuration Supabase de NOETIQ (synchronisation optionnelle).
//
// À REMPLIR PAR LE PROPRIÉTAIRE DU PROJET, une seule fois :
//   1. Ouvre ton projet sur https://supabase.com/dashboard
//   2. Va dans « Project Settings » > « API »
//   3. Copie « Project URL » dans SUPABASE_URL ci-dessous
//      (exemple de forme : 'https://abcdefghijklm.supabase.co')
//   4. Copie la clé « anon public » (ou « publishable ») dans
//      SUPABASE_ANON_KEY ci-dessous.
//
// ⚠️ NE JAMAIS coller ici la clé « service_role » (ni une clé
// « sb_secret_… ») : elle contourne toutes les règles de sécurité
// (RLS) et ce fichier est public (GitHub Pages). Seule la clé
// « anon public » / « publishable » est prévue pour le navigateur ;
// la protection des données repose alors sur les politiques RLS
// de la table `noetiq_data` (chaque utilisateur ne voit que sa ligne).
//
// Tant que ces deux valeurs sont vides, NOETIQ fonctionne exactement
// comme avant : 100 % local, aucune connexion, aucun envoi de données.

export const SUPABASE_URL = 'https://xwhwxzeixsspevfgtqhs.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_H33yxq8CVZy0_sMl5MJjdQ_DNzRNUkb';

/**
 * Vrai si l'URL du projet et la clé publique ont été renseignées.
 * Une clé secrète collée par erreur est refusée (jamais utilisée).
 */
export function isSupabaseConfigured() {
  const url = typeof SUPABASE_URL === 'string' ? SUPABASE_URL.trim() : '';
  const key = typeof SUPABASE_ANON_KEY === 'string' ? SUPABASE_ANON_KEY.trim() : '';
  if (!url || !key) return false;
  if (key.startsWith('sb_secret_')) return false; // clé secrète : interdite côté navigateur
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
