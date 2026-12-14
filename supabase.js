// ========================================
// SUPABASE DATABASE CONFIGURATION
// ========================================

const SUPABASE_URL =
    'https://smemlxqucefmklzsdsvx.supabase.co';

const SUPABASE_KEY =
    'sb_publishable_Lq7xJ_m1nhRy4qdvnHcHJg_mzVWne90';

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


// ========================================
// MAP LOCATION LINK
// ========================================

function getMapLink(latitude, longitude) {

    if (
        latitude == null ||
        longitude == null ||
        !Number.isFinite(Number(latitude)) ||
        !Number.isFinite(Number(longitude)) ||
        Math.abs(Number(latitude)) > 90 ||
        Math.abs(Number(longitude)) > 180
    ) {

        return '';

    }

    return 'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(`${latitude},${longitude}`);

}