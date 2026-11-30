/* Aqrab configuration.
 *
 * Leave both empty and the app counts usage on the device only — nothing is
 * sent anywhere, and no device id is even created.
 *
 * To send for real, see SETUP.md:
 *   AQRAB_ENDPOINT = your Supabase table endpoint
 *   AQRAB_KEY      = your Supabase publishable key (sb_publishable_...) or
 *                    legacy anon key. Public by design: the table is
 *                    insert-only, so this key cannot read anything back.
 */
window.AQRAB_ENDPOINT = '';
window.AQRAB_KEY = '';
