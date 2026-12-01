import { loadFont } from '@remotion/fonts';
import { Composition, staticFile } from 'remotion';

import { AffiliVideo, DURASI_TOTAL, FPS } from './AffiliVideo';

// Font yang sama dengan app & web. Remotion nunggu font kebaca sebelum render frame.
for (const w of ['400', '500', '600', '700', '800']) {
  loadFont({ family: 'Plus Jakarta Sans', url: staticFile(`plus-jakarta-sans-${w}.woff2`), weight: w });
}

export const Root = () => (
  <>
    {/* Web desktop: 16:9 */}
    <Composition id="AffiliDesktop" component={AffiliVideo} durationInFrames={DURASI_TOTAL} fps={FPS} width={1920} height={1080} />
    {/* Web HP + TikTok/Reels: 9:16 */}
    <Composition id="AffiliHP" component={AffiliVideo} durationInFrames={DURASI_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
