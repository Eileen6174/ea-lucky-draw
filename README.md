# EA Lucky Draw Online

This is the separate Render-hosted edition. It stores one shared state row in `public.lucky_draw_public_state` and does not require login.

The browser contains only the Supabase publishable key. Row Level Security restricts access to the single row whose ID is `global`. The existing desktop and root web editions are not used by this deployment.

Open the same Render URL on another computer to load the same events, players, prizes, results, language and settings. Anyone who knows the URL can read or change this shared data.
