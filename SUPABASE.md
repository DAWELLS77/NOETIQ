# NOETIQ — Activer le compte Google (Supabase)

Guide pour Dawells, faisable depuis le téléphone. Compte environ
30-45 minutes la première fois. Tu n'as que **3 choses à faire** :
créer le projet Supabase, créer les identifiants Google, puis coller
un bloc SQL. Ensuite tu donnes **2 informations** à Spark (étape 6)
et il branche l'application.

> Astuce téléphone : les consoles Google et Supabase sont pensées pour
> ordinateur. Si un écran est trop serré, mets le navigateur en mode
> « Version pour ordinateur » (menu ⋮ de Chrome) ou tourne le
> téléphone à l'horizontale. Copie-colle toujours les clés et URL,
> ne les recopie jamais à la main.

> ⚠️ **Ne donne JAMAIS à Spark (ni à personne)** : le mot de passe de
> la base de données, le *Client Secret* Google, ni la clé
> `service_role` / `secret` de Supabase. Seules l'URL du projet et la
> clé publique `anon` / `publishable` sont à transmettre (étape 6).

---

## Étape 1 — Créer le projet Supabase (gratuit)

1. Va sur **supabase.com** et connecte-toi (avec ton compte GitHub ou
   Google, au choix).
2. Clique **New project**.
3. **Name** : `noetiq` (par exemple).
4. **Database Password** : clique **Generate a password**, puis
   **copie ce mot de passe et conserve-le en lieu sûr** (gestionnaire
   de mots de passe ou note privée). Il sert à administrer la base ;
   NOETIQ n'en a pas besoin, et il ne faut le donner à personne.
5. **Region** : choisis **East US (North Virginia)** (`us-east-1`),
   la plus proche d'Haïti parmi les régions gratuites habituelles.
6. **Plan** : **Free** (0 $).
7. Clique **Create new project** et attends 1-2 minutes que le projet
   soit prêt.

Note l'**identifiant du projet** : c'est le morceau dans l'URL de ton
projet, du type `https://abcdefghijklm.supabase.co`. Dans la suite du
guide, on l'appelle `<ref>` : remplace-le partout par le tien.
Exemple : si ton URL est `https://abcdefghijklm.supabase.co`, alors
`<ref>` = `abcdefghijklm`.

## Étape 2 — Créer les identifiants Google (Google Cloud Console)

1. Va sur **console.cloud.google.com** et connecte-toi avec le compte
   Google qui servira d'administrateur.
2. En haut, clique le sélecteur de projet → **Nouveau projet**.
   Nom : `NOETIQ`. Crée-le, puis vérifie qu'il est bien sélectionné.
3. Menu ☰ → **API et services** → **Écran de consentement OAuth**
   (sur les comptes récents, cela peut s'appeler **Google Auth
   Platform** → **Branding / Audience / Clients** ; les étapes sont
   les mêmes).
4. Type d'utilisateur : **Externe** → **Créer**.
5. Remplis le minimum :
   - **Nom de l'application** : `NOETIQ`
   - **E-mail d'assistance utilisateur** : ton adresse e-mail
   - **Coordonnées du développeur** : ton adresse e-mail
   - Le reste peut rester vide. Enregistre et continue jusqu'au bout
     (aucun *scope* spécial à ajouter : e-mail et profil de base
     suffisent).
6. **Mode test — important** : l'application reste en statut
   **« Test »**. Dans la section **Utilisateurs testeurs**
   (*Test users* / onglet **Audience**), clique **Ajouter des
   utilisateurs** et ajoute **ton adresse e-mail Google**. Sans cela,
   Google refusera ta propre connexion. Tu pourras ajouter d'autres
   testeurs plus tard (voir « Pièges »).
7. Menu ☰ → **API et services** → **Identifiants** (ou **Clients**)
   → **Créer des identifiants** → **ID client OAuth**.
8. **Type d'application** : **Application Web**. Nom : `NOETIQ Web`.
9. **URI de redirection autorisés** → **Ajouter un URI**, et colle
   exactement (avec ton `<ref>` de l'étape 1) :

   ```
   https://<ref>.supabase.co/auth/v1/callback
   ```

10. Clique **Créer**. Google affiche un **ID client** et un
    **Code secret du client** (*Client Secret*) : garde cette fenêtre
    ouverte, tu vas les coller dans Supabase à l'étape suivante.
    Le *Client Secret* ne doit être collé **que** dans Supabase.

## Étape 3 — Activer Google dans Supabase

1. Retourne sur **supabase.com**, ouvre ton projet `noetiq`.
2. Menu de gauche → **Authentication** → **Providers** (ou
   **Sign In / Providers**).
3. Clique **Google**, active l'interrupteur **Enable Sign in with
   Google**.
4. Colle le **Client ID** et le **Client Secret** de l'étape 2.
5. Clique **Save**.

## Étape 4 — Dire à Supabase où renvoyer l'utilisateur

1. Toujours dans **Authentication** → **URL Configuration**.
2. **Site URL** : colle exactement

   ```
   https://dawells77.github.io/NOETIQ/
   ```

3. **Redirect URLs** → **Add URL**, ajoute la même adresse :

   ```
   https://dawells77.github.io/NOETIQ/
   ```

4. (Optionnel, pour les tests en local) Ajoute aussi l'adresse de
   développement utilisée, par exemple :

   ```
   http://localhost:8000/
   ```

   Adapte le port (`8000`) à celui du serveur local réellement
   utilisé ; sans serveur local, cette ligne est inutile.
5. Clique **Save**.

> Sans cette étape, la connexion Google réussit mais Supabase refuse
> de renvoyer l'utilisateur vers NOETIQ : c'est l'erreur la plus
> fréquente.

## Étape 5 — Créer la table des données (SQL)

1. Menu de gauche → **SQL Editor** → **New query**.
2. Colle **tout** le bloc ci-dessous, sans le modifier :

   ```sql
   create table if not exists public.noetiq_data (
     user_id uuid primary key references auth.users (id) on delete cascade,
     data jsonb not null,
     updated_at timestamptz not null default now()
   );

   alter table public.noetiq_data enable row level security;

   drop policy if exists "noetiq_data_select_own" on public.noetiq_data;
   create policy "noetiq_data_select_own"
     on public.noetiq_data
     for select
     using (auth.uid() = user_id);

   drop policy if exists "noetiq_data_insert_own" on public.noetiq_data;
   create policy "noetiq_data_insert_own"
     on public.noetiq_data
     for insert
     with check (auth.uid() = user_id);

   drop policy if exists "noetiq_data_update_own" on public.noetiq_data;
   create policy "noetiq_data_update_own"
     on public.noetiq_data
     for update
     using (auth.uid() = user_id)
     with check (auth.uid() = user_id);

   drop policy if exists "noetiq_data_delete_own" on public.noetiq_data;
   create policy "noetiq_data_delete_own"
     on public.noetiq_data
     for delete
     using (auth.uid() = user_id);
   ```

3. Clique **Run**. Résultat attendu : « Success. No rows returned ».
   (Le bloc peut être relancé sans danger : il ne détruit aucune
   donnée.)

Ce que fait ce SQL, en clair : une table `noetiq_data` avec **une
ligne par utilisateur** (ses données NOETIQ en JSON), et la
**sécurité au niveau des lignes** (RLS) activée avec 4 règles :
chacun ne peut lire, créer, modifier et effacer **que sa propre
ligne**. C'est ce qui protège les données des utilisateurs les uns
des autres.

## Étape 6 — Donner les 2 informations à Spark

1. Menu de gauche → **Settings** (engrenage) → **API** (ou
   **API Keys**).
2. Copie ces **deux** informations et envoie-les à Spark :
   - **Project URL** : `https://<ref>.supabase.co`
   - **Clé publique** : celle libellée **`anon` / `public`**, ou
     **`publishable`** (elle commence par `sb_publishable_` sur les
     projets récents).
3. **N'envoie jamais** la clé **`service_role`** ni la clé
   **`secret`** (`sb_secret_…`) : elle contourne toutes les règles de
   sécurité et donne accès à toutes les données de tous les
   utilisateurs. NOETIQ n'en a pas besoin.

Spark mettra l'URL et la clé publique dans `js/supabase-config.js`,
publiera, puis la page **Compte** de NOETIQ proposera « Se connecter
avec Google ».

> La clé `anon` / `publishable` sera visible dans le code du site :
> c'est normal et prévu. Elle ne donne accès à rien toute seule ;
> ce sont les règles RLS de l'étape 5 qui protègent chaque ligne.
> Ne désactive jamais la RLS sur la table `noetiq_data`.

## Étape 7 — Tester (après la publication par Spark)

1. Ouvre NOETIQ dans **Chrome** (pas seulement l'APK, voir
   « Pièges »), va dans **Profil → Compte & synchronisation**
   (ou lien **Compte** en bas de page).
2. Coche le consentement, clique **Se connecter avec Google**,
   choisis le compte ajouté comme testeur à l'étape 2.
3. De retour dans NOETIQ, clique **Synchroniser maintenant**.
4. Vérification côté Supabase : **Table Editor** → `noetiq_data` →
   une ligne avec ton identifiant doit exister.
5. Test de récupération : sur un autre navigateur/appareil, connecte
   le même compte, puis **Récupérer depuis le serveur** en gardant
   **Fusionner (recommandé)**.
6. Teste aussi **Effacer mes données serveur** : la ligne disparaît
   de la table, les données de l'appareil restent.

---

## Pièges à connaître

- **Pause du plan gratuit.** Après **environ 1 semaine sans aucune
  activité**, Supabase met le projet gratuit en pause : la connexion
  et la synchronisation cessent de répondre (NOETIQ continue de
  fonctionner en local, rien n'est perdu sur l'appareil). Pour
  réactiver : va sur supabase.com, ouvre le projet et clique
  **Restore project**, puis attends quelques minutes. Une
  synchronisation de temps en temps suffit à éviter la pause.
- **Mode test Google.** Tant que l'écran de consentement est en mode
  **Test**, **seuls les e-mails ajoutés comme testeurs** (100 max)
  peuvent se connecter ; les autres verront un refus de Google.
  C'est parfait pour tes essais. Pour ouvrir le compte au public, il
  faudra publier l'application (**Publier l'application** dans la
  console Google) — à décider plus tard, pas nécessaire pour tester.
- **« redirect_uri_mismatch »** : l'URI de l'étape 2.9 ne correspond
  pas exactement. Vérifie le `<ref>`, l'absence d'espace et de barre
  oblique finale en trop : `https://<ref>.supabase.co/auth/v1/callback`.
- **Retour vers la mauvaise adresse** après connexion : revoir
  l'étape 4 (Site URL + Redirect URLs, avec la barre oblique finale
  `…/NOETIQ/`).
- **APK Android.** Google bloque souvent la connexion OAuth dans les
  WebView intégrées aux applications. Si « Se connecter avec Google »
  échoue dans l'APK NOETIQ, fais la connexion dans **Chrome** sur le
  même téléphone ; l'application web et l'APK ne partagent pas la
  session, donc la synchronisation se fera depuis Chrome tant que
  l'APK n'a pas de connexion native.
- **Clés à ne jamais partager** : mot de passe de la base,
  *Client Secret* Google, clé `service_role` / `secret`. Si l'une
  d'elles a été exposée (capture d'écran, message…), régénère-la
  dans la console concernée.
- **Données des enfants** : le compte est réservé aux adultes. Le
  parcours Enfant reste local et ne doit pas être synchronisé.
