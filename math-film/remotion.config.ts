import {Config} from '@remotion/cli/config';
import {existsSync} from 'node:fs';

// High-quality defaults for `npm run render`
Config.setVideoImageFormat('png');
Config.setCodec('h264');
Config.setCrf(16);
Config.setPixelFormat('yuv420p');
Config.setColorSpace('bt709');
Config.setX264Preset('slow');
Config.setAudioCodec('aac');
Config.setAudioBitrate('320k');

// Use a pre-installed headless Chrome if one is given (cloud boxes / CI), otherwise Remotion downloads its own.
const preinstalled = process.env.REMOTION_BROWSER_EXECUTABLE;
if (preinstalled && existsSync(preinstalled)) Config.setBrowserExecutable(preinstalled);
