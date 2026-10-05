/**
 * Metro bawaan Expo, plus satu jalan pintas buat PREVIEW di browser.
 *
 * Beberapa modul native (galeri) nggak punya versi web dan langsung crash
 * waktu di-import, jadi seluruh app putih di browser. Preview web dipakai buat
 * ngecek tampilan layar (screenshot otomatis), bukan buat dipakai beneran.
 *
 * Cuma aktif kalau AFFILI_WEB_PREVIEW=1. Build iOS/Android nggak kesentuh sama
 * sekali — tanpa variabel itu, file ini sama persis kayak config bawaan.
 *
 *   AFFILI_WEB_PREVIEW=1 npx expo export --platform web
 */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (process.env.AFFILI_WEB_PREVIEW === '1') {
  const TANPA_WEB = new Set(['expo-media-library']);
  const asli = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (platform === 'web' && TANPA_WEB.has(moduleName)) return { type: 'empty' };
    return asli ? asli(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
