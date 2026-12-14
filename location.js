
// ========================================
// GPS & GEOLOCATION SERVICE
// ========================================

'use strict';

function getCurrentLocation() {

    return new Promise((resolve, reject) => {

        if (!navigator.geolocation) {

            reject(new Error(
                'Tarayıcınız konum özelliğini desteklemiyor.'
            ));

            return;
        }

        navigator.geolocation.getCurrentPosition(

            (position) => {

                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude,
                    accuracy: position.coords.accuracy
                });

            },

            (error) => {

                const messages = {
                    1: 'Konum izni verilmedi.',
                    2: 'Konum bilgisi alınamadı.',
                    3: 'Konum alma süresi aşıldı.'
                };

                reject(new Error(
                    messages[error.code] ||
                    'Konum hatası oluştu.'
                ));

            },

            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 0
            }

        );

    });

}

// ========================================
// LIVE REVERSE GEOCODING SERVICE
// ========================================

async function getAddressFromCoordinates(
    latitude,
    longitude
) {

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
    ) {
        throw new Error('Geçersiz GPS koordinatları.');
    }

    const { data, error } =
        await supabaseClient.functions.invoke(
            'reverse-geocode',
            {
                body: {
                    latitude,
                    longitude
                }
            }
        );

    if (error) {
        throw new Error(
            'Adres bilgisi alınamadı.'
        );
    }

    if (!data || data.error || data.isTest !== false) {
        throw new Error(
            'Geçerli adres bilgisi bulunamadı.'
        );
    }

    return data;
}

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
// ========================================
// ATTENDANCE ADDRESS SERVICE
// ========================================

// Enable only after data protection approval
const LIVE_EMPLOYEE_GEOCODING = false;

async function getAttendanceAddress(location) {

    if (!LIVE_EMPLOYEE_GEOCODING) {
        return null;
    }

    try {

        return await getAddressFromCoordinates(
            location.latitude,
            location.longitude
        );

    } catch (error) {

        console.warn(
            'Address Error:',
            error.message
        );

        return null;
    }
}